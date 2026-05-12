import { registerAs } from '@nestjs/config';

function parseCsv(value?: string): string[] {
  if (!value) {
    return [];
  }

  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export default registerAs('content', () => ({
  repoPath: process.env.CONTENT_REPO_PATH ?? '',
  postsDir: process.env.CONTENT_POSTS_DIR ?? '',
  assetsDir: process.env.CONTENT_ASSETS_DIR ?? '',
  dailyName: process.env.CONTENT_DAILY_NAME ?? 'daily',
  timezone: process.env.CONTENT_TIMEZONE ?? 'Asia/Shanghai',
  gitBranch: process.env.CONTENT_GIT_BRANCH ?? 'main',
  gitAuthorName: process.env.CONTENT_GIT_AUTHOR_NAME ?? 'autopost',
  gitAuthorEmail:
    process.env.CONTENT_GIT_AUTHOR_EMAIL ?? 'autopost@example.com',
  defaultTags: parseCsv(process.env.CONTENT_DEFAULT_TAGS),
  defaultCategories: parseCsv(process.env.CONTENT_DEFAULT_CATEGORIES),
  defaultDraft: (process.env.CONTENT_DEFAULT_DRAFT ?? 'false') === 'true',
  watchEnabled: (process.env.CONTENT_WATCH_ENABLED ?? 'false') === 'true',
  watchSourceRoot: process.env.CONTENT_WATCH_SOURCE_ROOT ?? '',
  watchDebounceMs: parseInt(process.env.CONTENT_WATCH_DEBOUNCE_MS ?? '3000', 10),
  watchStabilityMs: parseInt(
    process.env.CONTENT_WATCH_STABILITY_MS ?? '1000',
    10,
  ),
  watchPollIntervalMs: parseInt(
    process.env.CONTENT_WATCH_POLL_INTERVAL_MS ?? '1000',
    10,
  ),
}));
