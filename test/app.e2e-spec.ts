import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { execFile } from 'node:child_process';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { promisify } from 'node:util';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from './../src/app.bootstrap';

const execFileAsync = promisify(execFile);
jest.setTimeout(30000);

type HealthResponse = {
  status: string;
  websocket: {
    ready: boolean;
  };
  content: {
    ready: boolean;
  };
  watcher: {
    enabled: boolean;
  };
};

type GitFixture = {
  repoPath: string;
  remotePath: string;
  cleanup: () => Promise<void>;
};

type UploadResponse = {
  articlePath: string;
  git: {
    commitHash: string;
    pushed: boolean;
  };
};

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;
  let fixture: GitFixture;
  let watchRoot: string;
  let AppModuleClass: typeof import('./../src/app.module').AppModule;
  const originalEnv = { ...process.env };

  beforeAll(async () => {
    fixture = await createGitFixture();
    watchRoot = path.join(fixture.repoPath, '..', 'watch-root');
    await fs.mkdir(watchRoot, { recursive: true });
    process.env.CONTENT_REPO_PATH = fixture.repoPath;
    process.env.CONTENT_POSTS_DIR = 'content/posts';
    process.env.CONTENT_ASSETS_DIR = 'public/uploads';
    process.env.CONTENT_DAILY_NAME = 'daily';
    process.env.CONTENT_TIMEZONE = 'Asia/Shanghai';
    process.env.CONTENT_GIT_BRANCH = 'main';
    process.env.CONTENT_GIT_AUTHOR_NAME = 'autopost';
    process.env.CONTENT_GIT_AUTHOR_EMAIL = 'autopost@example.com';
    process.env.CONTENT_DEFAULT_TAGS = 'default-tag';
    process.env.CONTENT_DEFAULT_CATEGORIES = 'default-category';
    process.env.CONTENT_DEFAULT_DRAFT = 'false';
    process.env.CONTENT_WATCH_ENABLED = 'false';
    process.env.CONTENT_WATCH_SOURCE_ROOT = watchRoot;
    ({ AppModule: AppModuleClass } = jest.requireActual<
      typeof import('./../src/app.module')
    >('./../src/app.module'));
  });

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModuleClass],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  it('/api/health (GET)', () => {
    return request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect(({ body }) => {
        const responseBody = body as HealthResponse;

        expect(responseBody.status).toBe('ok');
        expect(responseBody.websocket.ready).toBe(true);
        expect(responseBody.content.ready).toBe(true);
        expect(responseBody.watcher.enabled).toBe(false);
      });
  });

  it('/api/content/upload (POST)', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/content/upload')
      .field('title', 'Evening Note')
      .field('text', 'Uploaded from HTTP e2e')
      .field('tags', 'alpha,beta')
      .field('categories', 'alpha,beta')
      .field('publishedAt', '2026-05-08T20:30:00+08:00')
      .attach('file', Buffer.from('fake-image-content'), {
        filename: 'cover.png',
        contentType: 'image/png',
      })
      .expect(201);

    const responseBody = response.body as UploadResponse;
    const articlePath = path.join(fixture.repoPath, responseBody.articlePath);
    const article = await fs.readFile(articlePath, 'utf8');
    const remoteHead = await runGitCommand(path.dirname(fixture.remotePath), [
      '--git-dir',
      fixture.remotePath,
      'rev-parse',
      'refs/heads/main',
    ]);

    expect(responseBody.git.pushed).toBe(true);
    expect(responseBody.git.commitHash).toBe(remoteHead);
    expect(article).toContain('title: "2026-05-08 daily"');
    expect(article).toContain('categories:');
    expect(article).toContain('  - "alpha"');
    expect(article).toContain('## 20:30:00 Evening Note');
    expect(article).toContain('Uploaded from HTTP e2e');
    expect(article).toContain('![cover.png]');
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  afterAll(async () => {
    process.env = { ...originalEnv };
    await fixture.cleanup();
  });
});

async function createGitFixture(): Promise<GitFixture> {
  const rootPath = await fs.mkdtemp(path.join(os.tmpdir(), 'autopost-e2e-'));
  const repoPath = path.join(rootPath, 'site');
  const remotePath = path.join(rootPath, 'remote.git');

  await fs.mkdir(repoPath, { recursive: true });
  await runGitCommand(rootPath, ['init', '--bare', remotePath]);
  await runGitCommand(repoPath, ['init', '-b', 'main']);
  await runGitCommand(repoPath, ['config', 'user.name', 'fixture']);
  await runGitCommand(repoPath, [
    'config',
    'user.email',
    'fixture@example.com',
  ]);
  await fs.mkdir(path.join(repoPath, 'content/posts'), { recursive: true });
  await fs.mkdir(path.join(repoPath, 'public/uploads'), { recursive: true });
  await fs.writeFile(path.join(repoPath, 'README.md'), '# fixture\n', 'utf8');
  await runGitCommand(repoPath, ['add', '.']);
  await runGitCommand(repoPath, ['commit', '-m', 'init']);
  await runGitCommand(repoPath, ['remote', 'add', 'origin', remotePath]);
  await runGitCommand(repoPath, ['push', '-u', 'origin', 'main']);

  return {
    repoPath,
    remotePath,
    cleanup: async () => {
      await fs.rm(rootPath, { recursive: true, force: true });
    },
  };
}

async function runGitCommand(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd,
    windowsHide: true,
  });

  return `${stdout}`.trim();
}
