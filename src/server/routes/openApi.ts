import express, { Router, type ErrorRequestHandler } from 'express';
import { getDb } from '../utils/database.js';
import { categoryTree, createCategory, readSortOrder, updateCategory } from '../utils/openApiCategories.js';
import { getOpenApiDocument } from '../utils/openApiContract.js';
import { authenticateOpenApiToken, getOpenApiPath } from '../utils/openApiCredentials.js';
import {
  createOpenApiNote,
  getOpenApiNote,
  listOpenApiNotes,
  listOpenApiTags,
  noteInput,
  setOpenApiNoteTrash,
  updateOpenApiNote,
} from '../utils/openApiNotes.js';
import { createOnce, inputObject, inputText, invalid, OpenApiError, sendOpenApiError } from '../utils/openApiRequest.js';

const router = Router();

export function openApiSpecification(_req: express.Request, res: express.Response): void {
  res.json(getOpenApiDocument(getOpenApiPath()));
}

router.get(['/', '/openapi.json'], openApiSpecification);

router.get('/health', (_req, res) => {
  res.json({ ok: true });
});

router.use((req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const user = authenticateOpenApiToken(req.get('Authorization'));
  if (!user) {
    res.setHeader('WWW-Authenticate', 'Bearer');
    sendOpenApiError(res, 401, 'UNAUTHORIZED', 'A valid Open API bearer token is required.');
    return;
  }
  res.locals.openApiUser = user;
  next();
});

router.use(express.json({ limit: '50mb' }));

router.get('/categories/tree', (_req, res) => {
  res.json(categoryTree(res.locals.openApiUser.userId));
});

router.post('/categories', (req, res) => {
  const { userId } = res.locals.openApiUser;
  const input = inputObject(req.body, ['name', 'notebook_id']);
  const name = inputText(input.name, 'name');
  const notebookId = inputText(input.notebook_id, 'notebook_id');
  const id = getDb().transaction(() => createOnce(req, userId, 'createCategory', [name, notebookId], () =>
    createCategory(userId, name, notebookId),
  )).immediate();
  res.status(201).json({ id });
});

router.post('/categories/:id/update', (req, res) => {
  const { userId } = res.locals.openApiUser;
  const input = inputObject(req.body, ['name', 'notebook_id', 'sort_order']);
  if (!Object.keys(input).length) invalid('Provide at least one category field to update.');
  res.json(updateCategory(userId, req.params.id, {
    name: 'name' in input ? inputText(input.name, 'name') : undefined,
    notebook_id: 'notebook_id' in input ? inputText(input.notebook_id, 'notebook_id') : undefined,
    sort_order: 'sort_order' in input ? readSortOrder(input.sort_order) : undefined,
  }));
});

router.get('/notes', (req, res) => {
  res.json(listOpenApiNotes(res.locals.openApiUser, req.query));
});

router.post('/notes', (req, res) => {
  const input = noteInput(req.body);
  if (input.title === undefined) invalid('title is required.');
  const id = createOpenApiNote(req, res.locals.openApiUser, { ...input, title: input.title });
  res.location(`${getOpenApiPath()}/notes/${id}`).status(201).json({ id });
});

router.get('/notes/:id', (req, res) => {
  res.json(getOpenApiNote(res.locals.openApiUser, req.params.id));
});

router.post('/notes/:id/update', (req, res) => {
  res.json(updateOpenApiNote(res.locals.openApiUser, req.params.id, noteInput(req.body)));
});

router.post('/notes/:id/trash', (req, res) => {
  res.json(setOpenApiNoteTrash(res.locals.openApiUser.userId, req.params.id, true));
});

router.post('/notes/:id/restore', (req, res) => {
  res.json(setOpenApiNoteTrash(res.locals.openApiUser.userId, req.params.id, false));
});

router.get('/tags', (_req, res) => {
  res.json(listOpenApiTags(res.locals.openApiUser.userId));
});

export function openApiNotFound(_req: express.Request, res: express.Response): void {
  sendOpenApiError(res, 404, 'ENDPOINT_NOT_FOUND', 'Open API endpoint not found.');
}

router.use(openApiNotFound);

const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof OpenApiError) {
    sendOpenApiError(res, error.status, error.code, error.message);
    return;
  }
  switch (error.type) {
    case 'entity.parse.failed':
      sendOpenApiError(res, 400, 'INVALID_REQUEST', 'Request body must be valid JSON.');
      return;
    case 'entity.too.large':
      sendOpenApiError(res, 413, 'BODY_TOO_LARGE', 'Request body exceeds the size limit.');
      return;
    case 'charset.unsupported':
    case 'encoding.unsupported':
      sendOpenApiError(res, 415, 'UNSUPPORTED_ENCODING', 'Unsupported JSON encoding.');
      return;
  }
  console.error('Open API request failed:', error);
  sendOpenApiError(res, 500, 'INTERNAL_ERROR', 'Open API request failed.');
};

router.use(errorHandler);
export default router;
