import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { DateTime } from 'luxon';
import chokidar, { FSWatcher } from 'chokidar';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { lookup as lookupMimeType } from 'mime-types';
import { ContentService } from './content.service';
import { ContentStorageService } from './content-storage.service';
import { ContentWatcherStatus } from './content.types';

type FileFingerprint = {
  size: number;
  mtimeMs: number;
};

type PendingFile = {
  absolutePath: string;
  relativeName: string;
  fingerprint: FileFingerprint;
  mimeType: string;
};

@Injectable()
export class ContentWatchService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ContentWatchService.name);
  private watcher?: FSWatcher;
  private debounceTimer?: NodeJS.Timeout;
  private dayRolloverTimer?: NodeJS.Timeout;
  private processing = false;
  private readonly publishedFingerprints = new Map<string, FileFingerprint>();
  private status: ContentWatcherStatus = {
    enabled: false,
    ready: false,
    sourceRoot: null,
    activeDateDir: null,
    pendingChanges: 0,
    lastPublishedAt: null,
    lastError: null,
  };

  constructor(
    private readonly contentStorageService: ContentStorageService,
    private readonly contentService: ContentService,
  ) {}

  async onModuleInit(): Promise<void> {
    const config = this.contentStorageService.getWatcherConfig();
    this.status.enabled = config.enabled;
    this.status.sourceRoot = config.sourceRoot || null;

    if (!config.enabled) {
      return;
    }

    await fs.mkdir(config.sourceRoot, { recursive: true });
    await this.activateCurrentDateWatcher();
    this.scheduleDayRollover();
  }

  async onModuleDestroy(): Promise<void> {
    this.clearTimers();
    await this.closeWatcher();
  }

  getStatus(): ContentWatcherStatus {
    return { ...this.status };
  }

  async flushNowForTesting(): Promise<void> {
    await this.flushPendingChanges();
  }

  private async activateCurrentDateWatcher(): Promise<void> {
    const config = this.contentStorageService.getConfig();
    const watcherConfig = this.contentStorageService.getWatcherConfig();
    const activeDate = this.getNow(config.timezone).toFormat('yyyy-MM-dd');
    const activeDir = path.join(watcherConfig.sourceRoot, activeDate);

    this.clearDebounce();
    await this.closeWatcher();
    await fs.mkdir(activeDir, { recursive: true });
    this.publishedFingerprints.clear();
    this.status.activeDateDir = activeDir;
    this.status.pendingChanges = 0;
    this.status.lastError = null;

    this.watcher = chokidar.watch(activeDir, {
      ignoreInitial: true,
      awaitWriteFinish: {
        stabilityThreshold: watcherConfig.stabilityMs,
        pollInterval: watcherConfig.pollIntervalMs,
      },
      depth: 0,
      persistent: true,
    });

    this.watcher.on('add', () => this.schedulePublish());
    this.watcher.on('change', () => this.schedulePublish());
    this.watcher.on('error', (error) => {
      const message = error instanceof Error ? error.message : String(error);
      this.status.lastError = message;
      this.logger.error(message);
    });

    await this.primePublishedFingerprints(activeDir);
    this.status.ready = true;
    this.logger.log(`Watching content source directory: ${activeDir}`);
  }

  private async primePublishedFingerprints(directory: string): Promise<void> {
    const files = await this.scanCurrentDateFiles(directory);
    for (const file of files) {
      this.publishedFingerprints.set(file.absolutePath, file.fingerprint);
    }
  }

  private scheduleDayRollover(): void {
    const config = this.contentStorageService.getConfig();
    const now = this.getNow(config.timezone);
    const next = now.plus({ days: 1 }).startOf('day').plus({ seconds: 1 });
    const delay = Math.max(next.toMillis() - now.toMillis(), 1000);

    this.dayRolloverTimer = setTimeout(() => {
      void this.activateCurrentDateWatcher()
        .catch((error: unknown) => {
          const message =
            error instanceof Error ? error.message : String(error);
          this.status.lastError = message;
          this.logger.error(message);
        })
        .finally(() => {
          this.scheduleDayRollover();
        });
    }, delay);
  }

  private schedulePublish(): void {
    const watcherConfig = this.contentStorageService.getWatcherConfig();
    this.status.pendingChanges += 1;
    this.clearDebounce();
    this.debounceTimer = setTimeout(() => {
      void this.flushPendingChanges();
    }, watcherConfig.debounceMs);
  }

  private async flushPendingChanges(): Promise<void> {
    if (this.processing) {
      this.schedulePublish();
      return;
    }

    this.processing = true;
    this.clearDebounce();

    try {
      const activeDir = this.status.activeDateDir;
      if (!activeDir) {
        return;
      }

      const pendingFiles = await this.collectPendingFiles(activeDir);
      this.status.pendingChanges = pendingFiles.length;

      if (pendingFiles.length === 0) {
        return;
      }

      const publishedAt = this.getNow(
        this.contentStorageService.getConfig().timezone,
      ).toISO();

      await this.contentService.publishBatchContent({
        files: await Promise.all(
          pendingFiles.map(async (file) => ({
            filename: file.relativeName,
            mimeType: file.mimeType,
            buffer: await fs.readFile(file.absolutePath),
          })),
        ),
        title: 'Auto Publish',
        publishedAt: publishedAt ?? undefined,
        source: 'watch',
      });

      for (const file of pendingFiles) {
        this.publishedFingerprints.set(file.absolutePath, file.fingerprint);
      }

      this.status.lastPublishedAt = publishedAt;
      this.status.lastError = null;
      this.status.pendingChanges = 0;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.status.lastError = message;
      this.logger.error(message);
    } finally {
      this.processing = false;
    }
  }

  private async collectPendingFiles(activeDir: string): Promise<PendingFile[]> {
    const currentFiles = await this.scanCurrentDateFiles(activeDir);

    return currentFiles.filter((file) => {
      const previous = this.publishedFingerprints.get(file.absolutePath);
      if (!previous) {
        return true;
      }

      return (
        previous.size !== file.fingerprint.size ||
        previous.mtimeMs !== file.fingerprint.mtimeMs
      );
    });
  }

  private async scanCurrentDateFiles(activeDir: string): Promise<PendingFile[]> {
    const entries = await fs.readdir(activeDir, { withFileTypes: true });
    const files: PendingFile[] = [];

    for (const entry of entries) {
      if (!entry.isFile()) {
        continue;
      }

      if (this.shouldIgnoreFile(entry.name)) {
        continue;
      }

      const absolutePath = path.join(activeDir, entry.name);
      const stats = await fs.stat(absolutePath);
      files.push({
        absolutePath,
        relativeName: entry.name,
        fingerprint: {
          size: stats.size,
          mtimeMs: stats.mtimeMs,
        },
        mimeType: this.resolveMimeType(entry.name),
      });
    }

    return files.sort((left, right) =>
      left.relativeName.localeCompare(right.relativeName),
    );
  }

  private resolveMimeType(filename: string): string {
    const mimeType = lookupMimeType(filename);
    return typeof mimeType === 'string' && mimeType ? mimeType : 'application/octet-stream';
  }

  private getNow(timezone: string): DateTime {
    return DateTime.fromMillis(Date.now(), { zone: timezone });
  }

  private shouldIgnoreFile(filename: string): boolean {
    return (
      filename.startsWith('~') ||
      filename.endsWith('~') ||
      filename.endsWith('.tmp') ||
      filename.startsWith('.~') ||
      filename.startsWith('~$')
    );
  }

  private clearDebounce(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = undefined;
    }
  }

  private clearTimers(): void {
    this.clearDebounce();
    if (this.dayRolloverTimer) {
      clearTimeout(this.dayRolloverTimer);
      this.dayRolloverTimer = undefined;
    }
  }

  private async closeWatcher(): Promise<void> {
    if (!this.watcher) {
      return;
    }

    await this.watcher.close();
    this.watcher = undefined;
  }
}
