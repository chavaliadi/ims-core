import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { parseEnv } from '../../config/env.js';
import { createApp } from '../../app.js';
import { createLogger } from '../../lib/logger.js';
import {
  createTestContext,
  seedBasicOrg,
  signInAs,
  truncateAllTables,
  type TestContext,
} from '../../../test/helpers.js';

describe('auth module', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestContext();
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  beforeEach(async () => {
    await truncateAllTables(ctx.ownerPool);
    await seedBasicOrg(ctx.ownerPool);
  });

  it('refuses to boot with AUTH_DEV_LOGIN=true in production', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        PORT: '4000',
        WEB_ORIGIN: 'https://ims.example.com',
        DATABASE_URL: 'postgres://ims_app:pw@localhost:5432/ims',
        SESSION_SECRET: 'a-very-long-production-secret-at-least-32-chars',
        AUTH_DEV_LOGIN: 'true',
      }),
    ).toThrow(/AUTH_DEV_LOGIN/);
  });

  it('returns 401 for unauthenticated /auth/me', async () => {
    const res = await supertest(ctx.app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('signs in with dev login, sets HttpOnly SameSite=Lax cookie, and logs out', async () => {
    const agent = supertest.agent(ctx.app);
    const loginRes = await agent
      .post('/api/v1/auth/dev-login')
      .send({ email: 'user@test.local' });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.email).toBe('user@test.local');
    expect(loginRes.body.roles).toEqual(['USER']);

    const setCookie = loginRes.headers['set-cookie'];
    const cookieStr = Array.isArray(setCookie) ? setCookie.join(';') : String(setCookie ?? '');
    expect(cookieStr).toContain('ims_sid=');
    expect(cookieStr).toContain('HttpOnly');
    expect(cookieStr).toContain('SameSite=Lax');

    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.email).toBe('user@test.local');

    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(204);

    const afterLogout = await agent.get('/api/v1/auth/me');
    expect(afterLogout.status).toBe(401);
  });

  it('rejects unknown users on dev login with 403', async () => {
    const res = await supertest(ctx.app)
      .post('/api/v1/auth/dev-login')
      .send({ email: 'nobody@test.local' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('USER_NOT_PROVISIONED');
  });

  it('immediately invalidates session when user is deactivated', async () => {
    const agent = await signInAs(ctx.app, 'user@test.local');
    await ctx.ownerPool.query(`UPDATE users SET is_active = false WHERE email = 'user@test.local'`);

    const res = await agent.get('/api/v1/auth/me');
    expect(res.status).toBe(401);
  });

  it('rejects cross-origin state-changing requests with 403', async () => {
    const agent = await signInAs(ctx.app, 'user@test.local');
    const res = await agent
      .post('/api/v1/auth/logout')
      .set('Origin', 'https://evil.example.com');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('does not mount dev-login when AUTH_DEV_LOGIN=false', async () => {
    const envNoDev = parseEnv({
      NODE_ENV: 'test',
      PORT: '4000',
      WEB_ORIGIN: 'http://localhost:5173',
      DATABASE_URL: process.env.TEST_DATABASE_URL,
      SESSION_SECRET: 'test-session-secret-at-least-32-characters-long',
      AUTH_DEV_LOGIN: 'false',
      OIDC_ISSUER_URL: 'https://sso.example.com',
      OIDC_CLIENT_ID: 'ims-client',
      OIDC_CLIENT_SECRET: 'oidc-secret',
      OIDC_REDIRECT_URI: 'http://localhost:4000/api/v1/auth/callback',
      STORAGE_LOCAL_DIR: ctx.storageDir,
      LOG_LEVEL: 'silent',
    });
    const appNoDev = createApp({
      env: envNoDev,
      db: ctx.appDb.db,
      pool: ctx.appDb.pool,
      storage: ctx.storage,
      logger: createLogger(envNoDev),
      oidcClient: null,
    });

    const res = await supertest(appNoDev)
      .post('/api/v1/auth/dev-login')
      .send({ email: 'user@test.local' });
    expect(res.status).toBe(404);
  });
});
