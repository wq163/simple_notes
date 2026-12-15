import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getAppBasePath, loadConfig } from './config.js';
import { getDb } from './database.js';

export const openApiRoute = '/open-api/v1';

export function getOpenApiPath(): string {
  return getAppBasePath() + openApiRoute;
}

interface OpenApiUser {
  userId: string;
  username: string;
}

let signingKey: Buffer | undefined;

function getSigningKey(): Buffer {
  if (signingKey) return signingKey;

  const keyPath = path.join(loadConfig().data.dir, '.open-api-key');
  if (!fs.existsSync(keyPath)) {
    const temporaryPath = keyPath + '.' + randomBytes(16).toString('hex');
    fs.writeFileSync(temporaryPath, randomBytes(32), { flag: 'wx', mode: 0o600 });
    try {
      // Publish the complete key atomically. Concurrent starts can share the winning key.
      fs.linkSync(temporaryPath, keyPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    } finally {
      fs.unlinkSync(temporaryPath);
    }
  }

  const key = fs.readFileSync(keyPath);
  if (key.length !== 32) throw new Error('Invalid Open API signing key');
  signingKey = key;
  return key;
}

function tokenSignature(userId: string, selector: string): Buffer {
  return createHmac('sha256', getSigningKey()).update(userId).update(':').update(selector).digest();
}

export function getOpenApiToken(userId: string): string | null {
  const row = getDb().prepare('SELECT selector FROM open_api_tokens WHERE user_id = ?')
    .get(userId) as { selector: string } | undefined;
  if (!row) return null;
  return `sn_${row.selector}.${tokenSignature(userId, row.selector).toString('base64url')}`;
}

export function issueOpenApiToken(userId: string, rotate: boolean): void {
  // Provision the signing key before creating a credential record.
  getSigningKey();
  const selector = randomBytes(16).toString('base64url');
  const db = getDb();
  const onConflict = rotate ? 'DO UPDATE SET selector = excluded.selector' : 'DO NOTHING';
  db.prepare(`
    INSERT INTO open_api_tokens (user_id, selector) VALUES (?, ?)
    ON CONFLICT(user_id) ${onConflict}
  `).run(userId, selector);
}

export function revokeOpenApiToken(userId: string): void {
  getDb().prepare('DELETE FROM open_api_tokens WHERE user_id = ?').run(userId);
}

export function authenticateOpenApiToken(header: string | undefined): OpenApiUser | undefined {
  const match = header?.match(/^Bearer sn_([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/i);
  if (!match) return undefined;

  const [, selector, signature] = match;
  const user = getDb().prepare(`
    SELECT u.id AS userId, u.username
    FROM open_api_tokens AS t JOIN users AS u ON u.id = t.user_id
    WHERE t.selector = ?
  `).get(selector) as OpenApiUser | undefined;
  if (!user) return undefined;

  const expected = tokenSignature(user.userId, selector).toString('base64url');
  return timingSafeEqual(Buffer.from(expected), Buffer.from(signature)) ? user : undefined;
}
