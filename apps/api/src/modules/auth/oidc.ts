import * as oidc from 'openid-client';
import type { AppEnv } from '../../config/env.js';

export interface OidcAuthorizationRequest {
  url: string;
  state: string;
  nonce: string;
  codeVerifier: string;
}

export interface OidcIdentity {
  subject: string;
  email: string;
  emailVerified: boolean;
}

export interface OidcClient {
  createAuthorizationUrl(returnTo: string): Promise<OidcAuthorizationRequest>;
  exchangeCode(
    currentUrl: URL,
    expectedState: string,
    expectedNonce: string,
    codeVerifier: string,
  ): Promise<OidcIdentity>;
}

export class OpenIdConnectClient implements OidcClient {
  private readonly env: AppEnv;
  private configPromise: Promise<oidc.Configuration> | null = null;

  constructor(env: AppEnv) {
    this.env = env;
  }

  private async getConfig(): Promise<oidc.Configuration> {
    if (!this.configPromise) {
      const issuer = new URL(this.env.OIDC_ISSUER_URL as string);
      this.configPromise = oidc.discovery(
        issuer,
        this.env.OIDC_CLIENT_ID as string,
        undefined,
        oidc.ClientSecretPost(this.env.OIDC_CLIENT_SECRET as string),
      );
    }
    return this.configPromise;
  }

  async createAuthorizationUrl(): Promise<OidcAuthorizationRequest> {
    const config = await this.getConfig();
    const state = oidc.randomState();
    const nonce = oidc.randomNonce();
    const codeVerifier = oidc.randomPKCECodeVerifier();
    const codeChallenge = await oidc.calculatePKCECodeChallenge(codeVerifier);

    const url = oidc.buildAuthorizationUrl(config, {
      redirect_uri: this.env.OIDC_REDIRECT_URI as string,
      scope: 'openid email profile',
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });

    return {
      url: url.toString(),
      state,
      nonce,
      codeVerifier,
    };
  }

  async exchangeCode(
    currentUrl: URL,
    expectedState: string,
    expectedNonce: string,
    codeVerifier: string,
  ): Promise<OidcIdentity> {
    const config = await this.getConfig();
    const tokens = await oidc.authorizationCodeGrant(config, currentUrl, {
      expectedState,
      expectedNonce,
      pkceCodeVerifier: codeVerifier,
      idTokenExpected: true,
    });

    const claims = tokens.claims();
    if (!claims || typeof claims.sub !== 'string') {
      throw new Error('OIDC ID token missing subject claim');
    }

    let email = typeof claims.email === 'string' ? claims.email : undefined;
    let emailVerified = claims.email_verified === true;
    if (!email && tokens.access_token) {
      const userInfo = await oidc.fetchUserInfo(config, tokens.access_token, claims.sub);
      if (typeof userInfo.email === 'string') {
        email = userInfo.email;
        emailVerified = userInfo.email_verified === true;
      }
    }

    if (!email) {
      throw new Error('OIDC identity missing email claim');
    }

    return {
      subject: claims.sub,
      email: email.trim().toLowerCase(),
      emailVerified,
    };
  }
}
