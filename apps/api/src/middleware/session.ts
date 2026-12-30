import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import type { RequestHandler } from 'express';
import type pg from 'pg';
import type { AppEnv } from '../config/env.js';

declare module 'express-session' {
  interface SessionData {
    userId?: number;
    oidcState?: string;
    oidcNonce?: string;
    oidcCodeVerifier?: string;
    oidcReturnTo?: string;
  }
}

export const SESSION_COOKIE_NAME = 'ims_sid';

export function createSessionMiddleware(pool: pg.Pool, env: AppEnv): RequestHandler {
  const PgStore = connectPgSimple(session);
  const store = new PgStore({
    pool,
    tableName: 'session',
    createTableIfMissing: false,
    pruneSessionInterval: env.NODE_ENV === 'test' ? false : 60 * 15,
  });

  return session({
    name: SESSION_COOKIE_NAME,
    secret: env.SESSION_SECRET,
    store,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: env.SESSION_IDLE_MINUTES * 60 * 1000,
      path: '/',
    },
  });
}
