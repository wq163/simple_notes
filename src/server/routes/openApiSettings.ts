import { Router } from 'express';
import {
  getOpenApiPath,
  getOpenApiToken,
  issueOpenApiToken,
  revokeOpenApiToken,
} from '../utils/openApiCredentials.js';

const router = Router();

router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  next();
});

router.get('/token', (req, res) => {
  res.json({ path: getOpenApiPath(), token: getOpenApiToken(req.user!.userId) });
});

router.post('/token/generate', (req, res) => {
  const { userId } = req.user!;
  issueOpenApiToken(userId, false);
  res.json({ path: getOpenApiPath(), token: getOpenApiToken(userId) });
});

router.post('/token/rotate', (req, res) => {
  const { userId } = req.user!;
  issueOpenApiToken(userId, true);
  res.json({ path: getOpenApiPath(), token: getOpenApiToken(userId) });
});

router.post('/token/revoke', (req, res) => {
  revokeOpenApiToken(req.user!.userId);
  res.json({ path: getOpenApiPath(), token: null });
});

export default router;
