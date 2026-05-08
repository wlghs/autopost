import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DateTime } from 'luxon';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { ContentGitService } from './content-git.service';
import {
  ContentConfig,
  ContentStatus,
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
    const safeFilename = sanitizeFilename(input.filename);
    const resolvedAssetPath = await this.resolveAvailableAssetPath(
      path.join(config.repoPath, assetRelativeDirectory, safeFilename),
      path.join(assetRelativeDirectory, safeFilename),
    );

    await fs.mkdir(path.dirname(articleAbsolutePath), { recursive: true });
    await fs.mkdir(path.dirname(resolvedAssetPath.absolutePath), {
      recursive: true,
    });
    await fs.writeFile(resolvedAssetPath.absolutePath, input.buffer);

    const assetMarkdownPath = toPosixPath(
      path.relative(
        path.dirname(articleAbsolutePath),
        resolvedAssetPath.absolutePath,
      ),
    );
    const sectionHeading = this.buildSectionHeading(publishedAt, input.title);
    const sectionBody = this.renderSection(
      sectionHeading,
      input,
      assetMarkdownPath,
      path.basename(resolvedAssetPath.absolutePath),
    );

    if (!articleExists) {
      const frontmatter = this.renderFrontmatter(config, publishedAt, input);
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
      assetPath: resolvedAssetPath.relativePath,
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
    input: PublishContentInput,
  ): string {
    const tags = input.tags ?? config.defaultTags;
    const categories = input.categories ?? config.defaultCategories;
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
    input: PublishContentInput,
    assetMarkdownPath: string,
    assetFilename: string,
  ): string {
    const parts = [sectionHeading];
    const text = input.text ? escapeMarkdownText(input.text) : '';

    if (text) {
      parts.push('', text);
    }

    parts.push(
      '',
      this.renderAssetReference(
        input.mimeType,
        assetMarkdownPath,
        assetFilename,
      ),
    );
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
