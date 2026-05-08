import { BadRequestException, Injectable } from '@nestjs/common';
import { DateTime } from 'luxon';
import { ContentGitService } from './content-git.service';
import { ContentStorageService } from './content-storage.service';
import { ContentPublicationResult, PublishContentInput } from './content.types';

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

      const gitResult = await this.contentGitService.commitAndPush(
        config,
        [writeResult.articlePath, writeResult.assetPath],
        `content: update daily post for ${publishedAt.toFormat('yyyy-MM-dd')}`,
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
}
