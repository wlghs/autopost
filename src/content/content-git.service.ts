import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { execFile } from 'node:child_process';
import * as fs from 'node:fs/promises';
import { promisify } from 'node:util';
import { ContentConfig } from './content.types';
import { toPosixPath } from './content.utils';

const execFileAsync = promisify(execFile);

@Injectable()
export class ContentGitService {
  async validateRepository(config: ContentConfig): Promise<void> {
    const repoStat = await fs
      .stat(config.repoPath)
      .catch(() => Promise.resolve(undefined));

    if (!repoStat?.isDirectory()) {
      throw new BadRequestException(
        `CONTENT_REPO_PATH does not exist or is not a directory: ${config.repoPath}`,
      );
    }

    await this.runGitCommand(config.repoPath, [
      'rev-parse',
      '--is-inside-work-tree',
    ]);

    const currentBranch = await this.getCurrentBranch(config);
    if (currentBranch !== config.gitBranch) {
      throw new BadRequestException(
        `Repository branch mismatch. Expected "${config.gitBranch}", got "${currentBranch}".`,
      );
    }

    const dirtyPaths = await this.getDirtyPaths(config.repoPath);
    const watchedRoots = [config.postsDir, config.assetsDir].map((value) =>
      toPosixPath(value).replace(/\/+$/, ''),
    );

    const relevantDirtyPaths = dirtyPaths.filter((dirtyPath) =>
      watchedRoots.some(
        (root) => dirtyPath === root || dirtyPath.startsWith(`${root}/`),
      ),
    );

    if (relevantDirtyPaths.length > 0) {
      throw new BadRequestException(
        `Repository has pending changes in content directories: ${relevantDirtyPaths.join(', ')}`,
      );
    }
  }

  async getCurrentBranch(config: ContentConfig): Promise<string> {
    return this.runGitCommand(config.repoPath, [
      'rev-parse',
      '--abbrev-ref',
      'HEAD',
    ]);
  }

  async commitAndPush(
    config: ContentConfig,
    relativePaths: string[],
    commitMessage: string,
  ): Promise<{ branch: string; commitHash: string; pushed: boolean }> {
    const uniquePaths = Array.from(new Set(relativePaths.map(toPosixPath)));
    await this.runGitCommand(config.repoPath, ['add', '--', ...uniquePaths]);

    const status = await this.runGitCommand(config.repoPath, [
      'status',
      '--porcelain',
      '--',
      ...uniquePaths,
    ]);

    if (!status.trim()) {
      throw new InternalServerErrorException(
        'No content changes detected after writing files.',
      );
    }

    await this.runGitCommand(
      config.repoPath,
      [
        '-c',
        `user.name=${config.gitAuthorName}`,
        '-c',
        `user.email=${config.gitAuthorEmail}`,
        'commit',
        '-m',
        commitMessage,
      ],
      { allowEmptyOutput: true },
    );

    const commitHash = await this.runGitCommand(config.repoPath, [
      'rev-parse',
      'HEAD',
    ]);
    await this.runGitCommand(config.repoPath, [
      'push',
      'origin',
      config.gitBranch,
    ]);

    return {
      branch: config.gitBranch,
      commitHash,
      pushed: true,
    };
  }

  private async getDirtyPaths(repoPath: string): Promise<string[]> {
    const output = await this.runGitCommand(repoPath, [
      'status',
      '--porcelain',
      '--untracked-files=all',
    ]);

    return output
      .split(/\r?\n/)
      .map((line) => line.trimEnd())
      .filter(Boolean)
      .map((line) => line.slice(3).split(' -> ').pop() ?? '')
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => toPosixPath(entry));
  }

  private async runGitCommand(
    cwd: string,
    args: string[],
    options?: { allowEmptyOutput?: boolean },
  ): Promise<string> {
    try {
      const result = await execFileAsync('git', args, {
        cwd,
        windowsHide: true,
      });
      const output = `${result.stdout}`.trim();

      if (!output && !options?.allowEmptyOutput) {
        return '';
      }

      return output;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown git command failure.';
      throw new BadRequestException(message);
    }
  }
}
