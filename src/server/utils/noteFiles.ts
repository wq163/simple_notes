import fs from 'node:fs';
import path from 'node:path';

/**
 * Extract a safe filename from note content (first non-empty line).
 * Strips markdown heading markers, removes filesystem-unsafe characters,
 * and limits length to 80 characters.
 */
export function titleToFilename(content: string): string {
  const lines = content.split('\n').map(l => l.trim()).filter(Boolean);
  let title = lines.length > 0 ? lines[0] : '';
  // Strip markdown heading markers (e.g. `## `)
  title = title.replace(/^#+\s*/, '').trim();
  // Remove characters not safe for filenames across OS
  title = title.replace(/[\\/:*?"<>|]/g, '').trim();
  // Collapse repeated spaces/dots
  title = title.replace(/\s+/g, ' ').replace(/\.{2,}/g, '.');
  // Limit length (leave room for suffix and extension)
  title = title.substring(0, 80).trim();
  if (!title) title = '无标题笔记';
  return title;
}

/**
 * Build a compact, readable list preview without exposing Markdown or HTML syntax.
 */
export function contentToPreview(content: string): string {
  const lines = content.split('\n').filter(line => line.trim());
  return lines.slice(1).join(' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, ' $1 ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, ' $1 ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/(^|\s)(?:#{1,6}|>|[-+*]|\d+[.)])\s+/g, '$1')
    .replace(/\[(?: |x|X)\]/g, ' ')
    .replace(/[`*_~]/g, '')
    .replace(/\\([#`*_~[\]()>+-])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, 200);
}

/**
 * Resolve a unique .md file path inside `dir` for the given base name.
 * If `excludeCurrent` is provided (existing file_path), it is considered
 * the "same file" and not treated as a conflict.
 */
export function resolveUniqueFilePath(dir: string, baseName: string, excludeCurrent?: string): string {
  let filename = `${baseName}.md`;
  if (!fs.existsSync(path.join(dir, filename)) || filename === excludeCurrent) {
    return filename;
  }
  let i = 1;
  while (true) {
    filename = `${baseName}-${i}.md`;
    if (!fs.existsSync(path.join(dir, filename)) || filename === excludeCurrent) {
      return filename;
    }
    i++;
  }
}
