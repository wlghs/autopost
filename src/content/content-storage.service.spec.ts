import { ConfigService } from '@nestjs/config';
import { DateTime } from 'luxon';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { ContentGitService } from './content-git.service';
import { ContentStorageService } from './content-storage.service';

type TestConfig = Record<string, unknown>;

describe('ContentStorageService', () => {
  let tempDir: string;
  let service: ContentStorageService;
  const gitService = {
    validateRepository: jest.fn(),
  } as unknown as ContentGitService;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'autopost-storage-'));

    const config = new ConfigService<TestConfig>({
      'content.repoPath': tempDir,
      'content.postsDir': 'content/posts',
      'content.assetsDir': 'public/uploads',
      'content.dailyName': 'daily',
      'content.timezone': 'Asia/Shanghai',
      'content.gitBranch': 'main',
      'content.gitAuthorName': 'autopost',
      'content.gitAuthorEmail': 'autopost@example.com',
      'content.defaultTags': ['default-tag'],
      'content.defaultCategories': ['default-category'],
      'content.defaultDraft': false,
    });

    service = new ContentStorageService(config, gitService);
    await service.onModuleInit();
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
    jest.clearAllMocks();
  });

  it('creates a new daily article with frontmatter and asset reference', async () => {
    const publishedAt = DateTime.fromISO('2026-05-08T10:11:12+08:00');
    const result = await service.writeContent(
      {
        filename: 'Cover Image.PNG',
        mimeType: 'image/png',
        buffer: Buffer.from('image-content'),
        title: 'Morning Update',
        text: 'First body paragraph',
        tags: ['alpha', 'beta'],
        categories: ['alpha', 'beta'],
        source: 'http',
      },
      publishedAt,
    );

    const articlePath = path.join(tempDir, result.articlePath);
    const article = await fs.readFile(articlePath, 'utf8');

    expect(result.articleCreated).toBe(true);
    expect(article).toContain('title: "2026-05-08 daily"');
    expect(article).toContain('tags:');
    expect(article).toContain('  - "alpha"');
    expect(article).toContain('categories:');
    expect(article).toContain('## 10:11:12 Morning Update');
    expect(article).toContain('First body paragraph');
    expect(article).toContain('![cover-image.png]');
  });

  it('appends to the same daily article and renames duplicate assets', async () => {
    const publishedAt = DateTime.fromISO('2026-05-08T10:11:12+08:00');

    const first = await service.writeContent(
      {
        filename: 'clip.mp4',
        mimeType: 'video/mp4',
        buffer: Buffer.from('video-one'),
        title: 'First Clip',
        text: 'clip one',
        source: 'http',
      },
      publishedAt,
    );

    const second = await service.writeContent(
      {
        filename: 'clip.mp4',
        mimeType: 'video/mp4',
        buffer: Buffer.from('video-two'),
        title: 'Second Clip',
        text: 'clip two',
        source: 'http',
      },
      publishedAt.plus({ minutes: 5 }),
    );

    const article = await fs.readFile(
      path.join(tempDir, first.articlePath),
      'utf8',
    );

    expect(first.articlePath).toBe(second.articlePath);
    expect(second.assetPath).not.toBe(first.assetPath);
    expect(article).toContain('## 10:11:12 First Clip');
    expect(article).toContain('## 10:16:12 Second Clip');
    expect(article).toContain('[video: clip.mp4]');
  });

  it('writes multiple files into a single section for batch publishing', async () => {
    const publishedAt = DateTime.fromISO('2026-05-08T20:30:00+08:00');

    const result = await service.writeContentBatch(
      [
        {
          filename: 'cover.png',
          mimeType: 'image/png',
          buffer: Buffer.from('image-content'),
        },
        {
          filename: 'note.mp3',
          mimeType: 'audio/mpeg',
          buffer: Buffer.from('audio-content'),
        },
      ],
      publishedAt,
      {
        title: 'Auto Publish',
      },
    );

    const article = await fs.readFile(
      path.join(tempDir, result.articlePath),
      'utf8',
    );

    expect(result.assetPaths).toHaveLength(2);
    expect(article).toContain('## 20:30:00 Auto Publish');
    expect(article).toContain('![cover.png]');
    expect(article).toContain('[audio: note.mp3]');
  });
});
