import { randomUUID } from 'node:crypto';
import { getDb } from './database.js';
import { invalid, OpenApiError } from './openApiRequest.js';

interface CategoryRow {
  id: string;
  name: string;
  is_default: number;
  sort_order: number;
  notebook_id: string | null;
  note_count: number;
}

interface NotebookRow {
  id: string;
  name: string;
  is_default: number;
  sort_order: number;
}

function categoryNode(category: CategoryRow) {
  return {
    type: 'category',
    id: category.id,
    name: category.name,
    is_default: !!category.is_default,
    sort_order: category.sort_order,
    notebook_id: category.notebook_id,
    note_count: category.note_count,
  };
}

export function categoryTree(userId: string) {
  const db = getDb();
  const categories = db.prepare(`
    SELECT c.id, c.name, c.is_default, c.sort_order, c.notebook_id, COUNT(n.id) AS note_count
    FROM categories AS c
    LEFT JOIN notes AS n ON n.category_id = c.id AND n.user_id = c.user_id AND n.is_deleted = 0
    WHERE c.user_id = ?
    GROUP BY c.id
    ORDER BY c.sort_order, c.created_at, c.id
  `).all(userId) as CategoryRow[];
  const notebooks = db.prepare(`
    SELECT id, name, is_default, sort_order FROM notebooks WHERE user_id = ?
    ORDER BY is_default DESC, sort_order, created_at, id
  `).all(userId) as NotebookRow[];
  const rootCategories = [];
  const children = new Map<string, ReturnType<typeof categoryNode>[]>();
  for (const row of categories) {
    const category = categoryNode(row);
    if (!category.notebook_id) {
      rootCategories.push(category);
      continue;
    }
    const siblings = children.get(category.notebook_id) ?? [];
    siblings.push(category);
    children.set(category.notebook_id, siblings);
  }

  return {
    nodes: [
      ...rootCategories,
      ...notebooks.map(notebook => ({
        type: 'notebook',
        id: notebook.id,
        name: notebook.name,
        is_default: !!notebook.is_default,
        sort_order: notebook.sort_order,
        children: children.get(notebook.id) ?? [],
      })),
    ],
  };
}

export function requireCategory(userId: string, id: string): Omit<CategoryRow, 'note_count'> {
  const category = getDb().prepare(`
    SELECT id, name, is_default, sort_order, notebook_id
    FROM categories WHERE id = ? AND user_id = ?
  `).get(id, userId) as Omit<CategoryRow, 'note_count'> | undefined;
  if (!category) throw new OpenApiError(404, 'CATEGORY_NOT_FOUND', 'Category not found.');
  return category;
}

export function requireNotebook(userId: string, id: string): void {
  if (!getDb().prepare('SELECT id FROM notebooks WHERE id = ? AND user_id = ?').get(id, userId)) {
    throw new OpenApiError(404, 'NOTEBOOK_NOT_FOUND', 'Notebook not found.');
  }
}

function nextCategorySortOrder(userId: string, notebookId: string): number {
  const { maximum } = getDb().prepare(`
    SELECT MAX(sort_order) AS maximum FROM categories WHERE user_id = ? AND notebook_id = ?
  `).get(userId, notebookId) as { maximum: number | null };
  return (maximum ?? -1) + 1;
}

export function createCategory(userId: string, name: string, notebookId: string): string {
  requireNotebook(userId, notebookId);
  const id = randomUUID();
  getDb().prepare(`
    INSERT INTO categories (id, user_id, name, sort_order, notebook_id) VALUES (?, ?, ?, ?, ?)
  `).run(id, userId, name, nextCategorySortOrder(userId, notebookId), notebookId);
  return id;
}

export function updateCategory(userId: string, id: string, input: {
  name?: string;
  notebook_id?: string;
  sort_order?: number;
}) {
  return getDb().transaction(() => {
    const previous = requireCategory(userId, id);
    if (previous.is_default) {
      throw new OpenApiError(409, 'DEFAULT_CATEGORY', 'The home category cannot be updated.');
    }

    const notebookId = input.notebook_id ?? previous.notebook_id;
    let sortOrder = input.sort_order ?? previous.sort_order;
    if (notebookId && notebookId !== previous.notebook_id) {
      requireNotebook(userId, notebookId);
      sortOrder = input.sort_order ?? nextCategorySortOrder(userId, notebookId);
    }
    getDb().prepare(`
      UPDATE categories SET name = ?, notebook_id = ?, sort_order = ? WHERE id = ? AND user_id = ?
    `).run(input.name ?? previous.name, notebookId, sortOrder, id, userId);
    const { count } = getDb().prepare(`
      SELECT COUNT(*) AS count FROM notes WHERE category_id = ? AND user_id = ? AND is_deleted = 0
    `).get(id, userId) as { count: number };
    return categoryNode({
      ...previous,
      name: input.name ?? previous.name,
      notebook_id: notebookId,
      sort_order: sortOrder,
      note_count: count,
    });
  }).immediate();
}

export function readSortOrder(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    invalid('sort_order must be a non-negative integer.');
  }
  return value;
}
