import type { VehicleSyncResult } from '../vehicles/tesla-vehicle-sync.service';
import { Inject, Injectable } from '@nestjs/common';
import { TESLA_USER_SCOPE_STRING, TESLA_USER_SCOPES } from '../tesla.constants';
import { createOauthState, createPkcePair } from '../crypto/pkce';
import { decryptToken, encryptToken, TokenCipherError } from '../crypto/token-cipher';
import type { HttpTransport } from '../http/http-transport';
import { buildVirtualKeyDeepLink } from '../virtual-key/virtual-key-link';
import { HTTP_TRANSPORT, TESLA_ACCOUNT_REPOSITORY, TESLA_CONFIG, type TeslaConfig } from '../tesla.tokens';
import { OAuthStateDirectory } from './oauth-state.store';
import type { TeslaAccountRepository } from './tesla-account.repository';
import { TeslaIdTokenVerifier } from './tesla-id-token.verifier';

export class TeslaOAuthError extends Error {
  constructor(
    readonly code: string,
    readonly httpStatus: number,
  ) {
    super(code);
    this.name = 'TeslaOAuthError';
  }
}

export interface AuthorizationStart {
  authorizationUrl: string;
  state: string;
  expiresInSeconds: number;
  scopes: readonly string[];
  redirectUri: string;
}

export interface TeslaConnection {
  connected: true;
  accountId: string;
  teslaUserSub: string;
  region: string;
  tokenExpiresAt: string;
  vehiclesSync: { attempted: false; reason: 'live_tesla_api_disabled' | 'not_requested' } | VehicleSyncResult;
  virtualKey: {
    deepLink: string;
    commandsIssued: false;
    approval: string;
  };
}

interface TokenResponse {
  access_token?: unknown;
  refresh_token?: unknown;
  expires_in?: unknown;
  id_token?: unknown;
}

@Injectable()
export class TeslaOAuthService {
  clock: () => number = () => Date.now();

  constructor(
    @Inject(TESLA_CONFIG) private readonly config: TeslaConfig,
    private readonly states: OAuthStateDirectory,
    @Inject(TESLA_ACCOUNT_REPOSITORY) private readonly accounts: TeslaAccountRepository,
    @Inject(HTTP_TRANSPORT) private readonly transport: HttpTransport,
    private readonly idTokens: TeslaIdTokenVerifier,
  ) {}

  async beginAuthorization(input: { userId: string }): Promise<AuthorizationStart> {
    this.assertClientConfigured();
    const userId = assertUserId(input.userId);
    this.assertMayConnect(userId);
    if (!this.config.redirectUri) throw new TeslaOAuthError('tesla_redirect_uri_missing', 503);
    if (!this.config.tokenEncryptionKey) throw new TeslaOAuthError('token_encryption_key_missing', 503);

    const { verifier, challenge } = createPkcePair();
    const state = createOauthState();
    await this.states.save({
      state,
      codeVerifier: verifier,
      userId,
      createdAtMs: this.clock(),
    });

    const url = new URL(this.config.authorizeUrl);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', this.config.clientId!);
    url.searchParams.set('redirect_uri', this.config.redirectUri);
    url.searchParams.set('scope', TESLA_USER_SCOPE_STRING);
    url.searchParams.set('state', state);
    url.searchParams.set('nonce', createOauthState());
    url.searchParams.set('code_challenge', challenge);
    url.searchParams.set('code_challenge_method', 'S256');
    url.searchParams.set('prompt', 'login');
    url.searchParams.set('prompt_missing_scopes', 'true');
    url.searchParams.set('require_requested_scopes', 'true');
    url.searchParams.set('show_keypair_step', 'true');
    url.searchParams.set('locale', 'ko-KR');

    return {
      authorizationUrl: url.toString(),
      state,
      expiresInSeconds: 600,
      scopes: TESLA_USER_SCOPES,
      redirectUri: this.config.redirectUri,
    };
  }

  async completeAuthorization(input: { code: string; state: string }): Promise<TeslaConnection> {
    this.assertClientConfigured();
    if (!this.config.redirectUri) throw new TeslaOAuthError('tesla_redirect_uri_missing', 503);
    if (!this.config.tokenEncryptionKey) throw new TeslaOAuthError('token_encryption_key_missing', 503);

    const code = assertBounded(input.code, 'authorization_code_invalid', 8, 2048);
    const state = assertBounded(input.state, 'oauth_state_invalid', 16, 256);
    const login = await this.states.consume(state, this.clock());
    if (!login) throw new TeslaOAuthError('oauth_state_invalid', 400);

    // Again here, because the list may have changed while the Tesla page was open.
    this.assertMayConnect(login.userId);

    const token = await this.exchangeAuthorizationCode(code, login.codeVerifier);
    return this.storeTokenResponse(login.userId, token);
  }

  /**
   * Refresh is scheduled by TeslaTokenRefreshWorker and has no HTTP route.
   * It calls Tesla only when TESLA_FLEET_API_ENABLED=true.
   */
  async refreshStoredAccount(accountId: string): Promise<{ accountId: string; tokenExpiresAt: string }> {
    if (!this.config.fleetApiEnabled) throw new TeslaOAuthError('live_tesla_api_disabled', 409);
    this.assertClientConfigured();
    if (!this.config.tokenEncryptionKey) throw new TeslaOAuthError('token_encryption_key_missing', 503);

    const account = await this.accounts.findById(accountId);
    if (!account) throw new TeslaOAuthError('tesla_account_not_found', 404);
    let refreshToken: string;
    try {
      refreshToken = decryptToken(account.refreshTokenEnc, this.config.tokenEncryptionKey);
    } catch (error) {
      if (error instanceof TokenCipherError) throw new TeslaOAuthError(error.code, 500);
      throw new TeslaOAuthError('token_decrypt_failed', 500);
    }

    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: this.config.clientId!,
      refresh_token: refreshToken,
    });
    const token = await this.postToken(body);
    const stored = await this.storeTokenResponse(account.userId, token, account.teslaUserSub);
    return { accountId: stored.accountId, tokenExpiresAt: stored.tokenExpiresAt };
  }

  /**
   * Refreshes an orphaned refresh token held briefly in pending_telemetry_disconnects so a deleted
   * account's telemetry stream can still be removed after an earlier outage.
   */
  async refreshRawToken(
    refreshToken: string,
  ): Promise<{ accessToken: string; refreshToken: string; tokenExpiresAt: Date } | 'revoked' | 'failed'> {
    if (!this.config.fleetApiEnabled || !this.config.clientId) return 'failed';
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: this.config.clientId,
      refresh_token: refreshToken,
    });
    let response;
    try {
      response = await this.transport.request({
        url: this.config.tokenUrl,
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });
    } catch {
      return 'failed';
    }
    if (response.status === 400 || response.status === 401 || response.status === 403) return 'revoked';
    if (response.status < 200 || response.status >= 300) return 'failed';
    let token: TokenResponse;
    try {
      token = JSON.parse(response.body) as TokenResponse;
    } catch {
      return 'failed';
    }
    if (typeof token.access_token !== 'string' || !token.access_token) return 'failed';
    const nextRefresh = typeof token.refresh_token === 'string' && token.refresh_token ? token.refresh_token : refreshToken;
    const expiresIn = typeof token.expires_in === 'number' && token.expires_in > 0 ? token.expires_in : 28_800;
    return {
      accessToken: token.access_token,
      refreshToken: nextRefresh,
      tokenExpiresAt: new Date(this.clock() + expiresIn * 1000),
    };
  }

  private async exchangeAuthorizationCode(code: string, codeVerifier: string): Promise<TokenResponse> {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: this.config.clientId!,
      client_secret: this.config.clientSecret!,
      code,
      redirect_uri: this.config.redirectUri!,
      audience: this.config.oauthAudience,
      code_verifier: codeVerifier,
    });
    return this.postToken(body);
  }

  private async postToken(body: URLSearchParams): Promise<TokenResponse> {
    let response;
    try {
      response = await this.transport.request({
        url: this.config.tokenUrl,
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });
    } catch {
      throw new TeslaOAuthError('token_exchange_failed', 502);
    }
    if (response.status < 200 || response.status >= 300) {
      throw new TeslaOAuthError('token_exchange_failed', 502);
    }
    try {
      return JSON.parse(response.body) as TokenResponse;
    } catch {
      throw new TeslaOAuthError('token_exchange_failed', 502);
    }
  }

  private async storeTokenResponse(
    userId: string,
    token: TokenResponse,
    knownSub?: string,
  ): Promise<TeslaConnection> {
    if (typeof token.access_token !== 'string' || !token.access_token) {
      throw new TeslaOAuthError('token_exchange_failed', 502);
    }
    if (typeof token.refresh_token !== 'string' || !token.refresh_token) {
      throw new TeslaOAuthError('refresh_token_missing', 502);
    }
    const sub = knownSub ?? await this.verifiedSubject(token.id_token);

    const expiresIn = typeof token.expires_in === 'number' && token.expires_in > 0 ? token.expires_in : 28_800;
    const tokenExpiresAt = new Date(this.clock() + expiresIn * 1000);
    const key = this.config.tokenEncryptionKey!;
    let stored;
    try {
      stored = await this.accounts.upsert({
        userId,
        teslaUserSub: sub,
        region: this.config.defaultRegion,
        accessTokenEnc: encryptToken(token.access_token, key),
        refreshTokenEnc: encryptToken(token.refresh_token, key),
        tokenExpiresAt,
      });
    } catch {
      throw new TeslaOAuthError('token_persist_failed', 500);
    }

    return {
      connected: true,
      accountId: stored.id,
      teslaUserSub: sub,
      region: stored.region,
      tokenExpiresAt: tokenExpiresAt.toISOString(),
      vehiclesSync: {
        attempted: false,
        reason: this.config.fleetApiEnabled ? 'not_requested' : 'live_tesla_api_disabled',
      },
      virtualKey: {
        deepLink: buildVirtualKeyDeepLink(this.config.domain),
        commandsIssued: false,
        approval: 'Owner must approve the virtual key in the Tesla app while near the car. No vehicle command is sent.',
      },
    };
  }

  private async verifiedSubject(idToken: unknown): Promise<string> {
    if (typeof idToken !== 'string' || !idToken) throw new TeslaOAuthError('tesla_subject_missing', 502);
    let sub: string | null;
    try {
      sub = await this.idTokens.subject(idToken);
    } catch {
      throw new TeslaOAuthError('tesla_keys_unavailable', 502);
    }
    if (!sub) throw new TeslaOAuthError('tesla_id_token_invalid', 401);
    return sub;
  }

  /** Only new connections are checked: an account connected earlier keeps refreshing its token. */
  private assertMayConnect(userId: string): void {
    const allowed = this.config.connectUserIds;
    if (allowed && !allowed.has(userId)) throw new TeslaOAuthError('tesla_connect_closed', 403);
  }

  private assertClientConfigured(): void {
    if (!this.config.clientId || !this.config.clientSecret) {
      throw new TeslaOAuthError('tesla_client_not_configured', 503);
    }
  }
}

function assertUserId(userId: string): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) throw new TeslaOAuthError('invalid_user_id', 400);
  return userId;
}

function assertBounded(value: string, code: string, min: number, max: number): string {
  if (typeof value !== 'string' || value.length < min || value.length > max) {
    throw new TeslaOAuthError(code, 400);
  }
  return value;
}
