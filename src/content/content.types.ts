export type PublishContentInput = {
  filename: string;
  mimeType: string;
  buffer: Buffer;
  title?: string;
  text?: string;
  tags?: string[];
  categories?: string[];
  publishedAt?: string;
  source: 'http' | 'ws' | 'watch';
};

export type PublishBatchContentInput = {
  files: Array<{
    filename: string;
    mimeType: string;
    buffer: Buffer;
  }>;
  title?: string;
  text?: string;
  tags?: string[];
  categories?: string[];
  publishedAt?: string;
  source: 'watch';
};

export type ContentConfig = {
  repoPath: string;
  postsDir: string;
  assetsDir: string;
  dailyName: string;
  timezone: string;
  gitBranch: string;
  gitAuthorName: string;
  gitAuthorEmail: string;
  defaultTags: string[];
  defaultCategories: string[];
  defaultDraft: boolean;
};

export type ContentPublicationResult = {
  articlePath: string;
  assetPath: string;
  articleCreated: boolean;
  sectionHeading: string;
  publishedAt: string;
  source: 'http' | 'ws' | 'watch';
  git: {
    branch: string;
    commitHash: string;
    pushed: boolean;
  };
};

export type BatchContentPublicationResult = {
  articlePath: string;
  assetPaths: string[];
  articleCreated: boolean;
  sectionHeading: string;
  publishedAt: string;
  source: 'watch';
  git: {
    branch: string;
    commitHash: string;
    pushed: boolean;
  };
};

export type ContentStatus = {
  ready: boolean;
  repoPath: string;
  postsDir: string;
  assetsDir: string;
  branch: string;
  timezone: string;
};

export type ContentWatcherConfig = {
  enabled: boolean;
  sourceRoot: string;
  debounceMs: number;
  stabilityMs: number;
  pollIntervalMs: number;
};

export type ContentWatcherStatus = {
  enabled: boolean;
  ready: boolean;
  sourceRoot: string | null;
  activeDateDir: string | null;
  pendingChanges: number;
  lastPublishedAt: string | null;
  lastError: string | null;
};
