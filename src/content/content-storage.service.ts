import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DateTime } from 'luxon';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { ContentGitService } from './content-git.service';
import {
  ContentConfig,
  ContentStatus,
  ContentWatcherConfig,
  PublishContentInput,
} from './content.types';
import {
  escapeMarkdownText,
  sanitizeFilename,
  sanitizeSlug,
  toPosixPath,
} from './content.utils';

@Injectable()
export class ContentStorageService implements OnModuleInit {
  constructor(
    private readonly configService: ConfigService,
    private readonly contentGitService: ContentGitService,
  ) {}

  async onModuleInit(): Promise<void> {
    const config = this.getConfig();
    await this.ensureDirectories(config);
    await this.contentGitService.validateRepository(config);
  }

  getStatus(): ContentStatus {
    const config = this.getConfig();

    return {
      ready: true,
      repoPath: config.repoPath,
      postsDir: config.postsDir,
      assetsDir: config.assetsDir,
      branch: config.gitBranch,
      timezone: config.timezone,
    };
  }

  getWatcherConfig(): ContentWatcherConfig {
    return {
      enabled: this.getBoolean('content.watchEnabled'),
      sourceRoot: this.getOptionalString('content.watchSourceRoot'),
      debounceMs: this.getNumber('content.watchDebounceMs'),
      stabilityMs: this.getNumber('content.watchStabilityMs'),
      pollIntervalMs: this.getNumber('content.watchPollIntervalMs'),
    };
  }

  getConfig(): ContentConfig {
    return {
      repoPath: this.getRequiredString('content.repoPath'),
      postsDir: this.getRequiredString('content.postsDir'),
      assetsDir: this.getRequiredString('content.assetsDir'),
      dailyName: this.getRequiredString('content.dailyName'),
      timezone: this.getRequiredString('content.timezone'),
      gitBranch: this.getRequiredString('content.gitBranch'),
      gitAuthorName: this.getRequiredString('content.gitAuthorName'),
      gitAuthorEmail: this.getRequiredString('content.gitAuthorEmail'),
      defaultTags: this.getStringArray('content.defaultTags'),
      defaultCategories: this.getStringArray('content.defaultCategories'),
      defaultDraft: this.getBoolean('content.defaultDraft'),
    };
  }

  async writeContent(
    input: PublishContentInput,
    publishedAt: DateTime,
  ): Promise<{
    articlePath: string;
    assetPath: string;
    articleCreated: boolean;
    sectionHeading: string;
  }> {
    const result = await this.writeContentBatch(
      [
        {
          filename: input.filename,
          mimeType: input.mimeType,
          buffer: input.buffer,
        },
      ],
      publishedAt,
      {
        title: input.title,
        text: input.text,
        tags: input.tags,
        categories: input.categories,
      },
    );

    return {
      articlePath: result.articlePath,
      assetPath: result.assetPaths[0] ?? '',
      articleCreated: result.articleCreated,
      sectionHeading: result.sectionHeading,
    };
  }

  async writeContentBatch(
    files: Array<{
      filename: string;
      mimeType: string;
      buffer: Buffer;
    }>,
    publishedAt: DateTime,
    metadata?: {
      title?: string;
      text?: string;
      tags?: string[];
      categories?: string[];
    },
  ): Promise<{
    articlePath: string;
    assetPaths: string[];
    articleCreated: boolean;
    sectionHeading: string;
  }> {
    if (files.length === 0) {
      throw new Error('files must not be empty.');
    }

    const config = this.getConfig();
    const articleDate = publishedAt.toFormat('yyyy-MM-dd');
    const articleFileName = `${articleDate}-${sanitizeSlug(config.dailyName)}.md`;
    const articleRelativePath = toPosixPath(
      path.join(config.postsDir, articleFileName),
    );
    const articleAbsolutePath = path.join(config.repoPath, articleRelativePath);
    const articleExists = await this.pathExists(articleAbsolutePath);
    const assetRelativeDirectory = toPosixPath(
      path.join(config.assetsDir, publishedAt.toFormat('yyyy/MM/dd')),
    );

    await fs.mkdir(path.dirname(articleAbsolutePath), { recursive: true });

    const assetEntries: Array<{
      relativePath: string;
      markdownPath: string;
      filename: string;
      mimeType: string;
    }> = [];

    for (const file of files) {
      const safeFilename = sanitizeFilename(file.filename);
      const resolvedAssetPath = await this.resolveAvailableAssetPath(
        path.join(config.repoPath, assetRelativeDirectory, safeFilename),
        path.join(assetRelativeDirectory, safeFilename),
      );

      await fs.mkdir(path.dirname(resolvedAssetPath.absolutePath), {
        recursive: true,
      });
      await fs.writeFile(resolvedAssetPath.absolutePath, file.buffer);

      const assetMarkdownPath = toPosixPath(
        path.relative(
          path.dirname(articleAbsolutePath),
          resolvedAssetPath.absolutePath,
        ),
      );

      assetEntries.push({
        relativePath: resolvedAssetPath.relativePath,
        markdownPath: assetMarkdownPath,
        filename: path.basename(resolvedAssetPath.absolutePath),
        mimeType: file.mimeType,
      });
    }

    const sectionHeading = this.buildSectionHeading(
      publishedAt,
      metadata?.title,
    );
    const sectionBody = this.renderSection(
      sectionHeading,
      metadata?.text,
      assetEntries.map((entry) =>
        this.renderAssetReference(
          entry.mimeType,
          entry.markdownPath,
          entry.filename,
        ),
      ),
    );

    if (!articleExists) {
      const frontmatter = this.renderFrontmatter(config, publishedAt, metadata);
      await fs.writeFile(
        articleAbsolutePath,
        `${frontmatter}\n\n${sectionBody}\n`,
        'utf8',
      );
    } else {
      const existing = await fs.readFile(articleAbsolutePath, 'utf8');
      const separator = existing.endsWith('\n\n')
        ? ''
        : existing.endsWith('\n')
          ? '\n'
          : '\n\n';
      await fs.writeFile(
        articleAbsolutePath,
        `${existing}${separator}${sectionBody}\n`,
        'utf8',
      );
    }

    return {
      articlePath: articleRelativePath,
      assetPaths: assetEntries.map((entry) => entry.relativePath),
      articleCreated: !articleExists,
      sectionHeading,
    };
  }

  private getRequiredString(key: string): string {
    const value: unknown = this.configService.get(key, { infer: true });
    if (typeof value !== 'string' || !value) {
      throw new Error(`${key} is required.`);
    }

    return value;
  }

  private getOptionalString(key: string): string {
    const value: unknown = this.configService.get(key, { infer: true });
    return typeof value === 'string' ? value : '';
  }

  private getStringArray(key: string): string[] {
    const value: unknown = this.configService.get(key, { infer: true });
    return Array.isArray(value)
      ? value
          .filter((item: unknown): item is string => typeof item === 'string')
          .map((item) => item)
      : typeof value === 'string'
        ? [value]
        : [];
  }

  private getBoolean(key: string): boolean {
    const value: unknown = this.configService.get(key, { infer: true });
    return typeof value === 'boolean' ? value : value === 'true';
  }

  private getNumber(key: string): number {
    const value: unknown = this.configService.get(key, { infer: true });
    return typeof value === 'number' ? value : Number(value);
  }

  private async ensureDirectories(config: ContentConfig): Promise<void> {
    await fs.mkdir(path.join(config.repoPath, config.postsDir), {
      recursive: true,
    });
    await fs.mkdir(path.join(config.repoPath, config.assetsDir), {
      recursive: true,
    });
  }

  private renderFrontmatter(
    config: ContentConfig,
    publishedAt: DateTime,
    input?: {
      tags?: string[];
      categories?: string[];
    },
  ): string {
    const tags = input?.tags ?? config.defaultTags;
    const categories = input?.categories ?? config.defaultCategories;
    const title = `${publishedAt.toFormat('yyyy-MM-dd')} ${sanitizeSlug(config.dailyName)}`;

    return [
      '---',
      `title: "${title}"`,
      `date: "${publishedAt.toISO()}"`,
      `draft: ${config.defaultDraft ? 'true' : 'false'}`,
      ...this.renderStringArray('tags', tags),
      ...this.renderStringArray('categories', categories),
      '---',
    ].join('\n');
  }

  private renderStringArray(key: string, values: string[]): string[] {
    if (values.length === 0) {
      return [`${key}: []`];
    }

    return [`${key}:`, ...values.map((value) => `  - "${value}"`)];
  }

  private buildSectionHeading(publishedAt: DateTime, title?: string): string {
    const time = publishedAt.toFormat('HH:mm:ss');
    return title?.trim() ? `## ${time} ${title.trim()}` : `## ${time}`;
  }

  private renderSection(
    sectionHeading: string,
    text: string | undefined,
    assetReferences: string[],
  ): string {
    const parts = [sectionHeading];
    const normalizedText = text ? escapeMarkdownText(text) : '';

    if (normalizedText) {
      parts.push('', normalizedText);
    }

    if (assetReferences.length > 0) {
      parts.push('', ...assetReferences);
    }

    return parts.join('\n');
  }

  private renderAssetReference(
    mimeType: string,
    assetMarkdownPath: string,
    assetFilename: string,
  ): string {
    if (mimeType.startsWith('image/')) {
      return `![${assetFilename}](${assetMarkdownPath})`;
    }

    if (mimeType.startsWith('audio/')) {
      return `[audio: ${assetFilename}](${assetMarkdownPath})`;
    }

    if (mimeType.startsWith('video/')) {
      return `[video: ${assetFilename}](${assetMarkdownPath})`;
    }

    return `[${assetFilename}](${assetMarkdownPath})`;
  }

  private async resolveAvailableAssetPath(
    absolutePath: string,
    relativePath: string,
  ): Promise<{ absolutePath: string; relativePath: string }> {
    if (!(await this.pathExists(absolutePath))) {
      return {
        absolutePath,
        relativePath: toPosixPath(relativePath),
      };
    }

    const extension = path.extname(absolutePath);
    const baseName = path.basename(absolutePath, extension);
    const suffix = Date.now().toString(36).slice(-6);
    const nextAbsolutePath = path.join(
      path.dirname(absolutePath),
      `${baseName}-${suffix}${extension}`,
    );
    const nextRelativePath = toPosixPath(
      path.join(path.dirname(relativePath), path.basename(nextAbsolutePath)),
    );

    return {
      absolutePath: nextAbsolutePath,
      relativePath: nextRelativePath,
    };
  }

  private async pathExists(targetPath: string): Promise<boolean> {
    return fs
      .access(targetPath)
      .then(() => true)
      .catch(() => false);
  }
}
