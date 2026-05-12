import { BadRequestException, Injectable } from '@nestjs/common';
import { DateTime } from 'luxon';
import { ContentGitService } from './content-git.service';
import { ContentStorageService } from './content-storage.service';
import {
  BatchContentPublicationResult,
  ContentPublicationResult,
  PublishBatchContentInput,
  PublishContentInput,
} from './content.types';

@Injectable()
export class ContentService {
  private queue = Promise.resolve();

  constructor(
    private readonly contentStorageService: ContentStorageService,
    private readonly contentGitService: ContentGitService,
  ) {}

  getStatus() {
    return this.contentStorageService.getStatus();
  }

  async publishContent(
    input: PublishContentInput,
  ): Promise<ContentPublicationResult> {
    if (!input.filename.trim()) {
      throw new BadRequestException('filename is required.');
    }

    if (!input.mimeType.trim()) {
      throw new BadRequestException('mimeType is required.');
    }

    if (input.buffer.length === 0) {
      throw new BadRequestException('Uploaded file is empty.');
    }

    return this.runSerialized(async () => {
      const config = this.contentStorageService.getConfig();
      const publishedAt = this.resolvePublishedAt(
        input.publishedAt,
        config.timezone,
      );

      const writeResult = await this.contentStorageService.writeContent(
        input,
        publishedAt,
      );
      const gitResult = await this.commitPublishedPaths(
        config,
        publishedAt,
        [writeResult.articlePath, writeResult.assetPath],
      );

      return {
        articlePath: writeResult.articlePath,
        assetPath: writeResult.assetPath,
        articleCreated: writeResult.articleCreated,
        sectionHeading: writeResult.sectionHeading,
        publishedAt: publishedAt.toISO() ?? '',
        source: input.source,
        git: gitResult,
      };
    });
  }

  async publishBatchContent(
    input: PublishBatchContentInput,
  ): Promise<BatchContentPublicationResult> {
    if (input.files.length === 0) {
      throw new BadRequestException('files must not be empty.');
    }

    for (const file of input.files) {
      if (!file.filename.trim()) {
        throw new BadRequestException('filename is required.');
      }

      if (!file.mimeType.trim()) {
        throw new BadRequestException('mimeType is required.');
      }

      if (file.buffer.length === 0) {
        throw new BadRequestException('Uploaded file is empty.');
      }
    }

    return this.runSerialized(async () => {
      const config = this.contentStorageService.getConfig();
      const publishedAt = this.resolvePublishedAt(
        input.publishedAt,
        config.timezone,
      );

      const sortedFiles = [...input.files].sort((left, right) =>
        left.filename.localeCompare(right.filename),
      );
      const writeResult = await this.contentStorageService.writeContentBatch(
        sortedFiles,
        publishedAt,
        {
          title: input.title,
          text: input.text,
          tags: input.tags,
          categories: input.categories,
        },
      );
      const gitResult = await this.commitPublishedPaths(
        config,
        publishedAt,
        [writeResult.articlePath, ...writeResult.assetPaths],
      );

      return {
        articlePath: writeResult.articlePath,
        assetPaths: writeResult.assetPaths,
        articleCreated: writeResult.articleCreated,
        sectionHeading: writeResult.sectionHeading,
        publishedAt: publishedAt.toISO() ?? '',
        source: input.source,
        git: gitResult,
      };
    });
  }

  private resolvePublishedAt(
    value: string | undefined,
    timezone: string,
  ): DateTime {
    if (!value) {
      return DateTime.now().setZone(timezone);
    }

    const parsed = DateTime.fromISO(value, { setZone: true }).setZone(timezone);
    if (!parsed.isValid) {
      throw new BadRequestException(
        'publishedAt must be a valid ISO date string.',
      );
    }

    return parsed;
  }

  private runSerialized<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.queue.then(operation, operation);
    this.queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  private commitPublishedPaths(
    config: ReturnType<ContentStorageService['getConfig']>,
    publishedAt: DateTime,
    paths: string[],
  ) {
    return this.contentGitService.commitAndPush(
      config,
      paths,
      `content: update daily post for ${publishedAt.toFormat('yyyy-MM-dd')}`,
    );
  }
}
