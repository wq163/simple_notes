const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const text = { type: 'string' };
const nullableText = { type: ['string', 'null'] };
const name = { type: 'string', minLength: 1, maxLength: 255 };
const bool = { type: 'boolean' };
const count = { type: 'integer', minimum: 0 };
const array = (items: object) => ({ type: 'array', items });
const object = (properties: Record<string, object>, required = Object.keys(properties)) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});
const json = (schema: object, example?: object) => ({
  'application/json': { schema, ...(example ? { example } : {}) },
});
const response = (description: string, schema: object, example?: object) => ({
  description,
  content: json(schema, example),
});
const body = (schema: object, example: object) => ({ required: true, content: json(schema, example) });
const query = (parameter: string, description: string, schema: object = text) => ({
  name: parameter, in: 'query', description, schema,
});
const idParameter = { name: 'id', in: 'path', required: true, schema: text };
const idempotency = {
  name: 'Idempotency-Key',
  in: 'header',
  description: 'Repeat a creation safely by reusing the same key and payload. Reusing the key with a different payload yields 409.',
  schema: { type: 'string', minLength: 1, maxLength: 128, pattern: '^[A-Za-z0-9._:-]+$' },
};
const error = (description: string) => response(description, ref('Error'));
const commonErrors = {
  401: error('Missing or invalid Open API bearer token'),
  500: error('Internal error'),
};
const resourceErrors = {
  ...commonErrors,
  404: error('Resource absent or outside the current account'),
};
const writeErrors = {
  ...resourceErrors,
  400: error('Invalid request'),
  409: error('Resource state or idempotency conflict'),
  413: error('Request body too large'),
  415: error('Unsupported JSON encoding'),
};
const flag = { type: 'integer', enum: [0, 1] };

function operation(operationId: string, summary: string, responses: Record<number, object>) {
  return { operationId, summary, responses };
}

const noteFields = {
  title: { ...name, description: 'Single-line title stored as the first non-empty line of the Markdown file.' },
  body: { ...text, description: 'Markdown after the title line. Use #tag in the text to attach a tag. Example: #research.' },
  category_id: { ...text, description: 'An actual category ID from the tree.' },
  pinned: bool,
};
const categoryFields = {
  name,
  notebook_id: { ...text, description: 'A notebook ID from the category tree.' },
};
const tags = { id: text, name: text };
const category = {
  type: { type: 'string', const: 'category' },
  id: text,
  name: text,
  is_default: bool,
  sort_order: count,
  notebook_id: nullableText,
  note_count: count,
};
const note = {
  id: text,
  title: text,
  preview: text,
  category_id: text,
  tags: array(ref('Tag')),
  pinned: bool,
  deleted: bool,
  created_at: { ...text, description: 'UTC timestamp in YYYY-MM-DD HH:mm:ss format.' },
  updated_at: { ...text, description: 'UTC timestamp in YYYY-MM-DD HH:mm:ss format.' },
  deleted_at: { ...nullableText, description: 'UTC timestamp in YYYY-MM-DD HH:mm:ss format.' },
};

const paths = {
  '/': {
    get: {
      ...operation('getOpenApi', 'Read the OpenAPI document for this service', {
        200: response('OpenAPI 3.1 document', { type: 'object' }),
      }),
      security: [],
    },
  },
  '/health': {
    get: {
      ...operation('checkHealth', 'Check whether the service is responding', {
        200: response('Service is responding', object({ ok: { type: 'boolean', const: true } }), { ok: true }),
      }),
      security: [],
    },
  },
  '/categories/tree': {
    get: operation('listCategoryTree', 'List all notebooks and categories, including the separate home category', {
      200: response('Category tree', ref('CategoryTree')),
      ...commonErrors,
    }),
  },
  '/categories': {
    post: {
      ...operation('createCategory', 'Create a category in an existing notebook', {
        201: response('Category ID', ref('Created')),
        ...writeErrors,
      }),
      parameters: [idempotency],
      requestBody: body(object(categoryFields), { name: 'Research', notebook_id: 'notebook-id' }),
    },
  },
  '/categories/{id}/update': {
    post: {
      ...operation('updateCategory', 'Rename, reorder or move an ordinary category', {
        200: response('Updated category', ref('Category')),
        ...writeErrors,
      }),
      parameters: [idParameter],
      requestBody: body({
        ...object({ ...categoryFields, sort_order: count }, []), minProperties: 1,
      }, { notebook_id: 'destination-notebook-id' }),
    },
  },
  '/notes': {
    get: {
      ...operation('listNotes', 'List or search notes using combinable filters', {
        200: response('Page of notes. A null next_cursor indicates the last page.', ref('NotePage')),
        400: error('Invalid filter, page size or cursor'),
        ...resourceErrors,
      }),
      description: 'Without filters, lists all active notes, pinned notes first and then most recently updated. Trash is sorted by most recently deleted. Use the cursor with the same filters for the next page.',
      parameters: [
        query('category_id', 'List notes directly in this category. The home category is a valid target.'),
        query('notebook_id', 'List notes in all categories under this notebook.'),
        query('include_children', 'Defaults to 1. A notebook holds notes through its categories, so 0 with notebook_id returns an empty list. A category is already a leaf.', { ...flag, default: 1 }),
        query('query', 'Case-insensitive substring match against title and Markdown.', { type: 'string', minLength: 1, maxLength: 1000 }),
        query('tag', 'Exact tag name, case-insensitive for ASCII characters.'),
        query('trash', 'Use 1 to list or search only notes in the trash.', { ...flag, default: 0 }),
        query('limit', 'Maximum number of notes in one page.', { type: 'integer', default: 25, minimum: 1, maximum: 100 }),
        query('cursor', 'Opaque next_cursor returned by the previous page.'),
      ],
    },
    post: {
      ...operation('createNote', 'Create a Markdown note. Defaults to the home category.', {
        201: response('Note ID', ref('Created')),
        ...writeErrors,
      }),
      parameters: [idempotency],
      requestBody: body(object(noteFields, ['title']), { title: 'Meeting notes', body: 'Decisions and follow-ups. #meeting' }),
    },
  },
  '/notes/{id}': {
    get: {
      ...operation('getNote', 'Read a complete note, including original Markdown and tags', {
        200: response('Complete note', ref('Note')),
        ...resourceErrors,
      }),
      parameters: [idParameter],
    },
  },
  '/notes/{id}/update': {
    post: {
      ...operation('updateNote', 'Update the supplied title, Markdown body, category or pin state', {
        200: response('Updated note', ref('Note')),
        ...writeErrors,
      }),
      parameters: [idParameter],
      description: 'Omitted fields keep their current values. Supplying an empty body clears the body. Tags come from Markdown, and pinning sets an explicit boolean.',
      requestBody: body({ ...object(noteFields, []), minProperties: 1 }, { body: 'Updated decision. #meeting', pinned: true }),
    },
  },
  '/notes/{id}/trash': {
    post: {
      ...operation('trashNote', 'Move one note to the trash', {
        200: response('The note is in the trash. Repeating this operation is safe.', ref('TrashState')),
        ...resourceErrors,
      }),
      parameters: [idParameter],
    },
  },
  '/notes/{id}/restore': {
    post: {
      ...operation('restoreNote', 'Restore one note to its original category', {
        200: response('The note is active. Repeating this operation is safe.', ref('TrashState')),
        ...resourceErrors,
      }),
      parameters: [idParameter],
    },
  },
  '/tags': {
    get: operation('listTags', 'List all tags with counts of active notes', {
      200: response('Tags and counts', object({ items: array(ref('CountedTag')) })),
      ...commonErrors,
    }),
  },
};

export function getOpenApiDocument(serverUrl: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Simple Notes Open API',
      version: '1.0.0',
      description: 'Manage the token owner’s notes and categories. Configure the token from Settings → Open API. Use getNote for full Markdown and listNotes to discover IDs. IDs are opaque.',
    },
    servers: [{ url: serverUrl }],
    security: [{ bearerAuth: [] }],
    paths,
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } },
      schemas: {
        Error: object({ error: object({ code: text, message: text }) }),
        Created: object({ id: text }),
        Category: object(category),
        Notebook: object({
          type: { type: 'string', const: 'notebook' },
          id: text,
          name: text,
          is_default: bool,
          sort_order: count,
          children: array(ref('Category')),
        }),
        CategoryTree: object({ nodes: array({ oneOf: [ref('Category'), ref('Notebook')] }) }),
        Tag: object(tags),
        CountedTag: object({ ...tags, note_count: count }),
        NoteSummary: object(note),
        Note: object({ ...note, body: text, markdown: text }),
        NotePage: object({ items: array(ref('NoteSummary')), next_cursor: nullableText }),
        TrashState: object({ id: text, deleted: bool }),
      },
    },
  };
}
