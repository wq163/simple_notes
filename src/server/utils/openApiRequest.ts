import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import { getDb } from './database.js';

export class OpenApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export function invalid(message: string): never {
  throw new OpenApiError(400, 'INVALID_REQUEST', message);
}

export function sendOpenApiError(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message } });
}

export function inputObject(value: unknown, fields: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    invalid('Expected a JSON object.');
  }
  const input = value as Record<string, unknown>;
  for (const field of Object.keys(input)) {
    if (!fields.includes(field)) invalid(`Unsupported field: ${field}.`);
  }
  return input;
}

export function inputText(value: unknown, field: string, maxLength = 255): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
    invalid(`${field} must be a non-empty string of at most ${maxLength} characters.`);
  }
  return value.trim();
}

export function hashInput(input: unknown): string {
  return createHash('sha256').update(JSON.stringify(input)).digest('base64url');
}

// Call within the same write transaction as the resource creation.
export function createOnce(
  req: Request,
  userId: string,
  operation: string,
  input: unknown,
  create: () => string,
): string {
  const key = req.get('Idempotency-Key');
  if (key === undefined) return create();
  if (!/^[A-Za-z0-9._:-]{1,128}$/.test(key)) {
    invalid('Idempotency-Key must contain 1–128 letters, digits, dots, underscores, colons or hyphens.');
  }

  const db = getDb();
  const hash = hashInput(input);
  const existing = db.prepare(`
    SELECT request_hash, resource_id FROM open_api_creations
    WHERE user_id = ? AND operation = ? AND request_key = ?
  `).get(userId, operation, key) as { request_hash: string; resource_id: string } | undefined;
  if (existing) {
    if (existing.request_hash !== hash) {
      throw new OpenApiError(409, 'IDEMPOTENCY_CONFLICT', 'The key was already used with a different request.');
    }
    return existing.resource_id;
  }

  const id = create();
  db.prepare(`
    INSERT INTO open_api_creations (user_id, operation, request_key, request_hash, resource_id)
    VALUES (?, ?, ?, ?, ?)
  `).run(userId, operation, key, hash, id);
  return id;
}
