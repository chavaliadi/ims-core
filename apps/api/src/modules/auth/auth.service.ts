import type { Kysely } from 'kysely';
import type { CurrentUser } from '@ims/shared';
import type { AppEnv } from '../../config/env.js';
import type { Database } from '../../db/types.js';
import { AppError } from '../../lib/errors.js';
import { writeAuditLog } from '../../lib/audit.js';
import { toNum } from '../../lib/pagination.js';
import type { AuthRepository } from './auth.repository.js';
import type { OidcClient } from './oidc.js';

export interface LoginAuditMeta {
  ip?: string | null;
  requestId?: string | null;
}

export interface StartedOidcFlow {
  redirectUrl: string;
  state: string;
  nonce: string;
  codeVerifier: string;
  returnTo: string;
}

export class AuthService {
  constructor(
    private readonly db: Kysely<Database>,
    private readonly repo: AuthRepository,
    private readonly env: AppEnv,
    private readonly oidcClient: OidcClient | null,
  ) {}

  async getActiveUser(userId: number): Promise<CurrentUser | null> {
    return this.repo.loadCurrentUser(this.db, userId);
  }

  async startSsoLogin(returnTo?: string): Promise<StartedOidcFlow> {
    if (!this.oidcClient) {
      throw new AppError(404, 'NOT_FOUND', 'SSO sign-in is not configured in this environment.');
    }

    const safeReturnTo =
      returnTo && returnTo.startsWith('/') && !returnTo.startsWith('//') && !returnTo.includes('\\')
        ? returnTo
        : '/';
    const flow = await this.oidcClient.createAuthorizationUrl(safeReturnTo);

    return {
      redirectUrl: flow.url,
      state: flow.state,
      nonce: flow.nonce,
      codeVerifier: flow.codeVerifier,
      returnTo: safeReturnTo,
    };
  }

  async finishSsoLogin(
    currentUrl: URL,
    expectedState: string | undefined,
    expectedNonce: string | undefined,
    codeVerifier: string | undefined,
    returnTo: string | undefined,
    meta: LoginAuditMeta,
  ): Promise<{ user: CurrentUser; redirectTo: string }> {
    if (!this.oidcClient) {
      throw new AppError(404, 'NOT_FOUND', 'SSO sign-in is not configured in this environment.');
    }
    if (!expectedState || !expectedNonce || !codeVerifier) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Missing or expired SSO sign-in state.');
    }

    let identity;
    try {
      identity = await this.oidcClient.exchangeCode(
        currentUrl,
        expectedState,
        expectedNonce,
        codeVerifier,
      );
    } catch {
      throw new AppError(401, 'UNAUTHENTICATED', 'Single sign-on verification failed.');
    }

    const user = await this.db.transaction().execute(async (tx) => {
      let existing = await this.repo.findUserBySsoSubject(tx, identity.subject);
      if (!existing && identity.emailVerified && identity.email) {
        existing = await this.repo.findUserByEmail(tx, identity.email);
        if (existing && existing.sso_subject === null) {
          await this.repo.bindSsoSubject(tx, toNum(existing.id), identity.subject);
        } else if (existing && existing.sso_subject !== identity.subject) {
          throw new AppError(
            403,
            'USER_NOT_PROVISIONED',
            'Your SSO identity does not match the registered user account.',
          );
        }
      }

      if (!existing || !existing.is_active) {
        throw new AppError(
          403,
          'USER_NOT_PROVISIONED',
          'Your account is not active or has not been created by an IMS Admin.',
        );
      }

      const loaded = await this.repo.loadCurrentUser(tx, toNum(existing.id));
      if (!loaded) {
        throw new AppError(403, 'USER_NOT_PROVISIONED', 'Your account is inactive.');
      }

      await writeAuditLog(tx, {
        actorId: loaded.id,
        action: 'AUTH_SSO_LOGIN',
        entityType: 'user',
        entityId: loaded.id,
        after: { email: loaded.email },
        ip: meta.ip,
        requestId: meta.requestId,
      });

      return loaded;
    });

    const safeReturnTo =
      returnTo && returnTo.startsWith('/') && !returnTo.startsWith('//') && !returnTo.includes('\\')
        ? returnTo
        : '/';
    const redirectTo = new URL(safeReturnTo, this.env.WEB_ORIGIN).toString();
    return { user, redirectTo };
  }

  async devLogin(email: string, meta: LoginAuditMeta): Promise<CurrentUser> {
    if (!this.env.AUTH_DEV_LOGIN || this.env.NODE_ENV === 'production') {
      throw new AppError(404, 'NOT_FOUND', 'Not found.');
    }

    return this.db.transaction().execute(async (tx) => {
      const existing = await this.repo.findUserByEmail(tx, email);
      if (!existing || !existing.is_active) {
        throw new AppError(
          403,
          'USER_NOT_PROVISIONED',
          'No active user matches that email address.',
        );
      }

      const loaded = await this.repo.loadCurrentUser(tx, toNum(existing.id));
      if (!loaded) {
        throw new AppError(403, 'USER_NOT_PROVISIONED', 'No active user matches that email address.');
      }

      await writeAuditLog(tx, {
        actorId: loaded.id,
        action: 'AUTH_DEV_LOGIN',
        entityType: 'user',
        entityId: loaded.id,
        after: { email: loaded.email },
        ip: meta.ip,
        requestId: meta.requestId,
      });

      return loaded;
    });
  }

  async recordLogout(userId: number, meta: LoginAuditMeta): Promise<void> {
    await writeAuditLog(this.db, {
      actorId: userId,
      action: 'AUTH_LOGOUT',
      entityType: 'user',
      entityId: userId,
      ip: meta.ip,
      requestId: meta.requestId,
    });
  }
}
