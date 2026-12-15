import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request } from 'express';
import { loadConfig } from './config.js';
import { ensureUserDirs, getDb } from './database.js';
import { requireCategory, requireNotebook } from './openApiCategories.js';
import { createOnce, hashInput, inputObject, inputText, invalid, OpenApiError } from './openApiRequest.js';
import { contentToPreview, resolveUniqueFilePath, titleToFilename } from './noteFiles.js';

interface User {
  userId: string;
  username: string;
}

interface NoteRow {
  id: string;
  category_id: string;
  file_path: string;
  is_pinned: number;
  is_deleted: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

type ListedNote = NoteRow & { page_pin: number; page_time: string };
type PagePosition = [pin: number, timestamp: string, id: string];

interface CreateNote {
  title: string;
  body?: string;
  category_id?: string;
  pinned?: boolean;
}

type NoteUpdate = Partial<CreateNote>;

const fallbackTitle = '无标题笔记';

function splitMarkdown(markdown: string) {
  // Preserve the heading line, leading blank lines and line endings of existing files.
  const [firstPart, prefix, heading, newline = ''] =
    /^((?:[^\S\r\n]*(?:\r\n|\n|\r))*)([^\r\n]*)(\r\n|\n|\r)?/.exec(markdown)!;
  return {
    prefix,
    heading,
    newline,
    title: heading.replace(/^#+\s*/, '').trim() || fallbackTitle,
    body: markdown.slice(firstPart.length),
  };
}

function mergeMarkdown(markdown: string, title: string | undefined, body: string | undefined): string {
  const current = splitMarkdown(markdown);
  if (title === undefined && body === undefined) return markdown;

  const heading = title === undefined && current.heading.trim()
    ? current.heading
    : `# ${title ?? current.title}`;
  const content = body ?? current.body;
  const newline = current.newline || (content ? '\n' : '');
  return current.prefix + heading + newline + content;
}

export function noteInput(value: unknown): NoteUpdate {
  const input = inputObject(value, ['title', 'body', 'category_id', 'pinned']);
  const result: NoteUpdate = {};
  if ('title' in input) {
    if (typeof input.title !== 'string' || /[\u0000-\u001f\u007f]/.test(input.title)) invalid('title must be a single line.');
    result.title = inputText(input.title, 'title');
  }
  if ('body' in input) {
    if (typeof input.body !== 'string') invalid('body must be a Markdown string.');
    result.body = input.body;
  }
  if ('category_id' in input) result.category_id = inputText(input.category_id, 'category_id');
  if ('pinned' in input) {
    if (typeof input.pinned !== 'boolean') invalid('pinned must be a boolean.');
    result.pinned = input.pinned;
  }
  return result;
}

function notesDirectory(username: string): string {
  return path.join(loadConfig().data.dir, 'users', username, 'notes');
}

function readMarkdown(username: string, filename: string, tolerateMissing = false): string {
  try {
    return fs.readFileSync(path.join(notesDirectory(username), filename), 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    if (tolerateMissing) return '';
    throw new OpenApiError(500, 'NOTE_CONTENT_UNAVAILABLE', 'The note Markdown file is unavailable.');
  }
}

function requireNote(userId: string, id: string): NoteRow {
  const note = getDb().prepare('SELECT * FROM notes WHERE user_id = ? AND id = ?')
    .get(userId, id) as NoteRow | undefined;
  if (!note) throw new OpenApiError(404, 'NOTE_NOT_FOUND', 'Note not found.');
  return note;
}

function noteTags(userId: string, id: string) {
  return getDb().prepare(`
    SELECT t.id, t.name FROM tags AS t JOIN note_tags AS nt ON t.id = nt.tag_id
    WHERE t.user_id = ? AND nt.note_id = ? ORDER BY t.name, t.id
  `).all(userId, id) as { id: string; name: string }[];
}

function noteSummary(userId: string, note: NoteRow, markdown: string) {
  return {
    id: note.id,
    title: splitMarkdown(markdown).title,
    preview: contentToPreview(markdown),
    category_id: note.category_id,
    tags: noteTags(userId, note.id),
    pinned: !!note.is_pinned,
    deleted: !!note.is_deleted,
    created_at: note.created_at,
    updated_at: note.updated_at,
    deleted_at: note.deleted_at,
  };
}

function noteDetail(userId: string, note: NoteRow, markdown: string) {
  return { ...noteSummary(userId, note, markdown), body: splitMarkdown(markdown).body, markdown };
}

export function getOpenApiNote(user: User, id: string) {
  const note = requireNote(user.userId, id);
  return noteDetail(user.userId, note, readMarkdown(user.username, note.file_path));
}

function readQueryString(query: Record<string, unknown>, name: string, maxLength?: number): string | undefined {
  return query[name] === undefined ? undefined : inputText(query[name], name, maxLength);
}

function readFlag(query: Record<string, unknown>, name: string): boolean | undefined {
  const value = query[name];
  if (value === undefined) return undefined;
  if (value !== '0' && value !== '1') invalid(`${name} must be 0 or 1.`);
  return value === '1';
}

function readCursor(value: unknown, filterHash: string): PagePosition | undefined {
  if (value === undefined) return undefined;
  const encoded = inputText(value, 'cursor', 1024);
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) invalid('Invalid cursor.');
  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    invalid('Invalid cursor.');
  }

  if (!Array.isArray(decoded) || decoded.length !== 4 || decoded[0] !== filterHash
      || (decoded[1] !== 0 && decoded[1] !== 1) || typeof decoded[2] !== 'string'
      || typeof decoded[3] !== 'string' || !decoded[3]) {
    invalid('Cursor does not match the list filters.');
  }
  return [decoded[1], decoded[2], decoded[3]];
}

function position(note: ListedNote): PagePosition {
  return [note.page_pin, note.page_time, note.id];
}

export function listOpenApiNotes(user: User, query: Record<string, unknown>) {
  inputObject(query, ['category_id', 'notebook_id', 'include_children', 'query', 'tag', 'trash', 'limit', 'cursor']);
  const categoryId = readQueryString(query, 'category_id');
  const notebookId = readQueryString(query, 'notebook_id');
  const includeChildren = readFlag(query, 'include_children') ?? true;
  const trash = readFlag(query, 'trash') ?? false;
  const keyword = readQueryString(query, 'query', 1000)?.toLowerCase();
  const tag = readQueryString(query, 'tag');

  const rawLimit = query.limit ?? '25';
  if (typeof rawLimit !== 'string' || !/^\d{1,3}$/.test(rawLimit)) {
    invalid('limit must be an integer from 1 to 100.');
  }
  const limit = Number(rawLimit);
  if (limit < 1 || limit > 100) invalid('limit must be an integer from 1 to 100.');

  if (categoryId) requireCategory(user.userId, categoryId);
  if (notebookId) requireNotebook(user.userId, notebookId);
  const filterHash = hashInput([user.userId, categoryId, notebookId, includeChildren, trash, keyword, tag]);
  let anchor = readCursor(query.cursor, filterHash);
  if (notebookId && !includeChildren) return { items: [], next_cursor: null };

  const where = ['n.user_id = ?', 'n.is_deleted = ?'];
  const parameters: Array<string | number> = [user.userId, Number(trash)];
  if (categoryId) {
    where.push('n.category_id = ?');
    parameters.push(categoryId);
  }
  if (notebookId) {
    where.push('n.category_id IN (SELECT id FROM categories WHERE user_id = ? AND notebook_id = ?)');
    parameters.push(user.userId, notebookId);
  }
  if (tag) {
    where.push(`EXISTS (
      SELECT 1 FROM note_tags AS nt JOIN tags AS t ON t.id = nt.tag_id
      WHERE nt.note_id = n.id AND t.user_id = n.user_id AND t.name = ? COLLATE NOCASE
    )`);
    parameters.push(tag);
  }

  const pin = trash ? '0' : 'n.is_pinned';
  const time = trash ? "COALESCE(n.deleted_at, '')" : 'n.updated_at';
  const db = getDb();
  const matches: Array<{ note: ListedNote; markdown: string }> = [];
  while (matches.length <= limit) {
    const cursorCondition = anchor ? `AND (${pin}, ${time}, n.id) < (?, ?, ?)` : '';
    const batchSize = keyword ? Math.max(limit + 1, 64) : limit + 1;
    const candidates = db.prepare(`
      SELECT n.*, ${pin} AS page_pin, ${time} AS page_time FROM notes AS n
      WHERE ${where.join(' AND ')} ${cursorCondition}
      ORDER BY page_pin DESC, page_time DESC, n.id DESC LIMIT ?
    `).all(...parameters, ...(anchor ?? []), batchSize) as ListedNote[];

    for (const note of candidates) {
      const markdown = readMarkdown(user.username, note.file_path, true);
      if (!keyword || markdown.toLowerCase().includes(keyword)
          || splitMarkdown(markdown).title.toLowerCase().includes(keyword)) {
        matches.push({ note, markdown });
        if (matches.length > limit) break;
      }
    }
    if (matches.length > limit || candidates.length < batchSize) break;
    anchor = position(candidates[candidates.length - 1]);
  }

  const page = matches.slice(0, limit);
  const nextCursor = matches.length > limit
    ? Buffer.from(JSON.stringify([filterHash, ...position(page[page.length - 1].note)])).toString('base64url')
    : null;
  return {
    items: page.map(({ note, markdown }) => noteSummary(user.userId, note, markdown)),
    next_cursor: nextCursor,
  };
}

export function listOpenApiTags(userId: string) {
  return {
    items: getDb().prepare(`
      SELECT t.id, t.name, COUNT(n.id) AS note_count FROM tags AS t
      LEFT JOIN note_tags AS nt ON nt.tag_id = t.id
      LEFT JOIN notes AS n ON n.id = nt.note_id AND n.user_id = t.user_id AND n.is_deleted = 0
      WHERE t.user_id = ? GROUP BY t.id ORDER BY t.name, t.id
    `).all(userId),
  };
}

function syncMarkdownTags(userId: string, id: string, markdown: string): void {
  // Keep recognition aligned with NoteEditorView, including escaped Markdown hashtags.
  const tags = /(?:^|\s)\\?#([a-zA-Z0-9_\u4e00-\u9fa5]+)/g;
  const names = new Map<string, string>();
  for (const [, name] of markdown.matchAll(tags)) {
    if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }

  const db = getDb();
  const select = db.prepare(`
    SELECT id FROM tags WHERE user_id = ? AND name = ? COLLATE NOCASE
    ORDER BY created_at, id LIMIT 1
  `);
  const create = db.prepare('INSERT INTO tags (id, user_id, name) VALUES (?, ?, ?)');
  const link = db.prepare('INSERT INTO note_tags (note_id, tag_id) VALUES (?, ?)');
  db.prepare('DELETE FROM note_tags WHERE note_id = ?').run(id);
  for (const name of names.values()) {
    const existing = select.get(userId, name) as { id: string } | undefined;
    const tagId = existing?.id ?? randomUUID();
    if (!existing) create.run(tagId, userId, name);
    link.run(id, tagId);
  }
}

function removeTemporaryFile(filename: string): void {
  try {
    fs.rmSync(filename, { force: true });
  } catch (error) {
    console.error('Open API note file cleanup failed:', error);
  }
}

function installMarkdown(username: string, markdown: string, previous?: string, rename = false) {
  ensureUserDirs(username);
  const directory = notesDirectory(username);
  const filename = previous && !rename
    ? previous
    : resolveUniqueFilePath(directory, titleToFilename(markdown), previous);
  const destination = path.join(directory, filename);
  const staged = path.join(directory, `.open-api-${randomUUID()}.tmp`);
  const backup = `${staged}.original`;
  let backedUp = false;

  try {
    fs.writeFileSync(staged, markdown, { flag: 'wx' });
    if (filename === previous) {
      fs.linkSync(destination, backup);
      backedUp = true;
    }
    fs.renameSync(staged, destination);
  } catch (error) {
    removeTemporaryFile(staged);
    if (backedUp) removeTemporaryFile(backup);
    throw error;
  }

  return {
    filename,
    commit() {
      if (backedUp) removeTemporaryFile(backup);
      if (previous && previous !== filename) removeTemporaryFile(path.join(directory, previous));
    },
    rollback() {
      if (backedUp) fs.renameSync(backup, destination);
      else removeTemporaryFile(destination);
    },
  };
}

type MarkdownWriter = (markdown: string, previous?: string, rename?: boolean) => string;

function writeNoteTransaction<T>(username: string, write: (save: MarkdownWriter) => T): T {
  let change: ReturnType<typeof installMarkdown> | undefined;
  try {
    const result = getDb().transaction(() => write((markdown, previous, rename) => {
      change = installMarkdown(username, markdown, previous, rename);
      return change.filename;
    })).immediate();
    change?.commit();
    return result;
  } catch (error) {
    change?.rollback();
    throw error;
  }
}

export function createOpenApiNote(req: Request, user: User, input: CreateNote): string {
  const db = getDb();
  return writeNoteTransaction(user.username, save => createOnce(req, user.userId, 'createNote', input, () => {
    let categoryId = input.category_id;
    if (categoryId) {
      requireCategory(user.userId, categoryId);
    } else {
      const home = db.prepare('SELECT id FROM categories WHERE user_id = ? AND is_default = 1')
        .get(user.userId) as { id: string } | undefined;
      if (!home) throw new OpenApiError(409, 'DEFAULT_CATEGORY_MISSING', 'The home category is unavailable.');
      categoryId = home.id;
    }

    const id = randomUUID();
    const markdown = mergeMarkdown('', input.title, input.body);
    const filename = save(markdown);
    db.prepare(`
      INSERT INTO notes (id, user_id, category_id, file_path, is_pinned) VALUES (?, ?, ?, ?, ?)
    `).run(id, user.userId, categoryId, filename, Number(input.pinned ?? false));
    syncMarkdownTags(user.userId, id, markdown);
    return id;
  }));
}

export function updateOpenApiNote(user: User, id: string, input: NoteUpdate) {
  if (!Object.keys(input).length) invalid('Provide at least one note field to update.');
  const db = getDb();
  return writeNoteTransaction(user.username, save => {
    const note = requireNote(user.userId, id);
    if (note.is_deleted) throw new OpenApiError(409, 'NOTE_IN_TRASH', 'Restore the note before updating it.');
    if (input.category_id !== undefined) requireCategory(user.userId, input.category_id);

    const previous = readMarkdown(user.username, note.file_path);
    const markdown = mergeMarkdown(previous, input.title, input.body);
    const fileChanged = markdown !== previous;
    const filename = fileChanged
      ? save(markdown, note.file_path, splitMarkdown(previous).title !== splitMarkdown(markdown).title)
      : note.file_path;
    if (input.title !== undefined || input.body !== undefined) syncMarkdownTags(user.userId, id, markdown);

    const categoryId = input.category_id ?? note.category_id;
    const pinned = input.pinned === undefined ? note.is_pinned : Number(input.pinned);
    if (fileChanged || categoryId !== note.category_id || pinned !== note.is_pinned) {
      db.prepare(`
        UPDATE notes SET file_path = ?, category_id = ?, is_pinned = ?, updated_at = datetime('now')
        WHERE id = ? AND user_id = ?
      `).run(filename, categoryId, pinned, id, user.userId);
    }
    return noteDetail(user.userId, requireNote(user.userId, id), markdown);
  });
}

export function setOpenApiNoteTrash(userId: string, id: string, deleted: boolean) {
  return getDb().transaction(() => {
    const note = requireNote(userId, id);
    if (deleted !== !!note.is_deleted) {
      getDb().prepare(`
        UPDATE notes SET is_deleted = ?,
          deleted_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END
        WHERE id = ? AND user_id = ?
      `).run(Number(deleted), Number(deleted), id, userId);
    }
    return { id, deleted };
  }).immediate();
}
