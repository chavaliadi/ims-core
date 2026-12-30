import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import type { Request, Response } from 'express';

function sendRateLimited(req: Request, res: Response): void {
  res.status(429).json({
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please wait a moment and try again.',
      details: [],
      requestId: req.requestId,
    },
  });
}

function ipKey(req: Request): string {
  return ipKeyGenerator(req.ip ?? '127.0.0.1');
}

function userOrIpKey(req: Request): string {
  if (req.session?.userId !== undefined) {
    return `user:${req.session.userId}`;
  }
  return `ip:${ipKey(req)}`;
}

export function createAuthRateLimiter() {
  return rateLimit({
    windowMs: 60_000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: ipKey,
    handler: sendRateLimited,
  });
}

export function createApiRateLimiter() {
  return rateLimit({
    windowMs: 60_000,
    limit: 300,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: userOrIpKey,
    handler: sendRateLimited,
  });
}

export function createHeavyActionRateLimiter() {
  return rateLimit({
    windowMs: 60_000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: userOrIpKey,
    handler: sendRateLimited,
  });
}
