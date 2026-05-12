import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { ConfigService } from '@nestjs/config';
import { ContentService } from './content.service';
import { ContentGitService } from './content-git.service';
import { ContentStorageService } from './content-storage.service';
import { ContentWatchService } from './content-watch.service';

type TestConfig = Record<string, unknown>;

describe('ContentWatchService', () => {
  let rootDir: string;
  let sourceRoot: string;
  let repoPath: string;

  beforeEach(async () => {
    rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'autopost-watch-'));
    sourceRoot = path.join(rootDir, 'watch-source');
    repoPath = path.join(rootDir, 'repo');
    await fs.mkdir(sourceRoot, { recursive: true });
    await fs.mkdir(path.join(repoPath, 'content/posts'), { recursive: true });
    await fs.mkdir(path.join(repoPath, 'public/uploads'), { recursive: true });
  });

  afterEach(async () => {
    await fs.rm(rootDir, { recursive: true, force: true });
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('publishes only files changed since watcher activation', async () => {
    const timezone = 'Asia/Shanghai';
    const todayDir = path.join(sourceRoot, '2026-05-12');
    await fs.mkdir(todayDir, { recursive: true });
    await fs.writeFile(path.join(todayDir, 'old.txt'), 'old');

    const config = new ConfigService<TestConfig>({
      'content.repoPath': repoPath,
      'content.postsDir': 'content/posts',
      'content.assetsDir': 'public/uploads',
      'content.dailyName': 'daily',
      'content.timezone': timezone,
      'content.gitBranch': 'main',
      'content.gitAuthorName': 'autopost',
      'content.gitAuthorEmail': 'autopost@example.com',
      'content.defaultTags': [],
      'content.defaultCategories': [],
      'content.defaultDraft': false,
      'content.watchEnabled': true,
      'content.watchSourceRoot': sourceRoot,
      'content.watchDebounceMs': 10,
      'content.watchStabilityMs': 0,
      'content.watchPollIntervalMs': 10,
    });

    const gitService = {
      validateRepository: jest.fn().mockResolvedValue(undefined),
    } as unknown as ContentGitService;
    const storageService = new ContentStorageService(config, gitService);
    const publishBatchContent = jest.fn().mockResolvedValue({ ok: true });
    const contentService = {
      publishBatchContent,
    } as unknown as ContentService;
    const watchService = new ContentWatchService(storageService, contentService);

    jest.spyOn(Date, 'now').mockReturnValue(new Date('2026-05-12T01:00:00.000Z').getTime());

    await storageService.onModuleInit();
    await watchService.onModuleInit();
    await fs.writeFile(path.join(todayDir, 'new.txt'), 'new');
    await watchService.flushNowForTesting();

    expect(publishBatchContent).toHaveBeenCalledTimes(1);
    expect(publishBatchContent).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Auto Publish',
        source: 'watch',
        files: [
          expect.objectContaining({
            filename: 'new.txt',
          }),
        ],
      }),
    );

    await watchService.onModuleDestroy();
  });
});
