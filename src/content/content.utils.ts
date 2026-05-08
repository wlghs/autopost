import * as path from 'node:path';

export function parseStringList(value: unknown): string[] | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  const items = Array.isArray(value) ? value : [value];
  const normalized = items
    .flatMap((item) => String(item).split(','))
    .map((item) => item.trim())
    .filter(Boolean);

  return normalized.length > 0 ? normalized : undefined;
}

export function sanitizeSlug(value: string): string {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return normalized || 'daily';
}

export function sanitizeFilename(value: string): string {
  const baseName = path.basename(value).replace(/[/\\]/g, '');
  const originalExtension = path.extname(baseName);
  const extension = originalExtension.toLowerCase();
  const name = path.basename(baseName, originalExtension);
  const safeName = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const finalName = safeName || 'file';
  return `${finalName}${extension}`;
}

export function toPosixPath(value: string): string {
  return value.split(path.sep).join('/');
}

export function escapeMarkdownText(value: string): string {
  return value.replace(/\r\n/g, '\n').trim();
}
