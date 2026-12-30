import type { Request, RequestHandler } from 'express';
import type { AuthLoginQuery, DevLoginBody } from '@ims/shared';
import { getAuthenticatedUser } from '../../middleware/auth.js';
import { SESSION_COOKIE_NAME } from '../../middleware/session.js';
import { getValidatedBody, getValidatedQuery } from '../../middleware/validate.js';
import type { AuthService } from './auth.service.js';

function regenerateAndSetUser(req: Request, userId: number): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.regenerate((regenErr) => {
      if (regenErr) {
        reject(regenErr);
        return;
      }
      req.session.userId = userId;
      req.session.save((saveErr) => {
        if (saveErr) {
          reject(saveErr);
          return;
        }
        resolve();
      });
    });
  });
}

export class AuthController {
  constructor(
    private readonly service: AuthService,
    private readonly isProduction: boolean,
  ) {}

  login: RequestHandler = async (req, res, next) => {
    try {
      const query = getValidatedQuery<AuthLoginQuery>(req);
      const started = await this.service.startSsoLogin(query.returnTo);
      req.session.oidcState = started.state;
      req.session.oidcNonce = started.nonce;
      req.session.oidcCodeVerifier = started.codeVerifier;
      req.session.oidcReturnTo = started.returnTo;
      await new Promise<void>((resolve, reject) => {
        req.session.save((err) => (err ? reject(err) : resolve()));
      });
      res.redirect(302, started.redirectUrl);
    } catch (error) {
      next(error);
    }
  };

  callback: RequestHandler = async (req, res, next) => {
    try {
      const expectedState = req.session.oidcState;
      const expectedNonce = req.session.oidcNonce;
      const codeVerifier = req.session.oidcCodeVerifier;
      const returnTo = req.session.oidcReturnTo;

      const protocol = req.protocol;
      const host = req.get('host') ?? 'localhost';
      const currentUrl = new URL(req.originalUrl, `${protocol}://${host}`);

      const result = await this.service.finishSsoLogin(
        currentUrl,
        expectedState,
        expectedNonce,
        codeVerifier,
        returnTo,
        { ip: req.ip, requestId: req.requestId },
      );

      await regenerateAndSetUser(req, result.user.id);
      res.redirect(302, result.redirectTo);
    } catch (error) {
      next(error);
    }
  };

  me: RequestHandler = (req, res) => {
    res.status(200).json(getAuthenticatedUser(req));
  };

  logout: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      await this.service.recordLogout(user.id, { ip: req.ip, requestId: req.requestId });
      await new Promise<void>((resolve) => {
        req.session.destroy(() => resolve());
      });
      res.clearCookie(SESSION_COOKIE_NAME, {
        httpOnly: true,
        sameSite: 'lax',
        secure: this.isProduction,
        path: '/',
      });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  };

  devLogin: RequestHandler = async (req, res, next) => {
    try {
      const body = getValidatedBody<DevLoginBody>(req);
      const user = await this.service.devLogin(body.email, {
        ip: req.ip,
        requestId: req.requestId,
      });
      await regenerateAndSetUser(req, user.id);
      res.status(200).json(user);
    } catch (error) {
      next(error);
    }
  };
}
