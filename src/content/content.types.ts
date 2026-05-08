export type PublishContentInput = {
  filename: string;
  mimeType: string;
  buffer: Buffer;
  title?: string;
  text?: string;
  tags?: string[];
  categories?: string[];
  publishedAt?: string;
  source: 'http' | 'ws';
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
  source: 'http' | 'ws';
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
