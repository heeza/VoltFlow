import { HttpException, Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { signAccessToken } from '../auth/access-token';
import { AUTH_CONFIG, type AuthConfig } from '../auth/auth.config';
import { invalidCredentials, SocialIdentityService } from './social-identity.service';
import type { SocialProvider } from './social.config';
import { USERS_STORE, type UsersStore } from './users.store';

@Injectable()
export class SocialSessionService {
  constructor(
    @Inject(AUTH_CONFIG) private readonly auth: AuthConfig,
    @Inject(USERS_STORE) private readonly store: UsersStore,
    private readonly identities: SocialIdentityService,
  ) {}

  assertEnabled(provider: SocialProvider): void {
    this.identities.assertEnabled(provider);
  }

  async signIn(provider: SocialProvider, token: string, nonce?: string) {
    const secret = this.signingSecret();
    const identity = await this.identities.verify(provider, token, nonce);
    const refreshToken = randomBytes(32).toString('base64url');
    const userId = await this.store.startSession(identity, hash(refreshToken));
    return this.tokens(userId, secret, refreshToken);
  }

  async refresh(token: string) {
    const secret = this.signingSecret();
    const refreshToken = randomBytes(32).toString('base64url');
    const userId = await this.store.rotateRefresh(hash(token), hash(refreshToken));
    if (!userId) throw invalidCredentials();
    return this.tokens(userId, secret, refreshToken);
  }

  async logout(userId: string, refreshToken: string): Promise<void> {
    await this.store.logout(userId, hash(refreshToken));
  }

  private tokens(userId: string, secret: string, refreshToken: string) {
    return { accessToken: signAccessToken({ userId, issuer: this.auth.issuer }, secret), refreshToken };
  }

  private signingSecret(): string {
    if (!this.auth.secret) throw new HttpException({ error: 'auth_not_configured' }, 503);
    return this.auth.secret;
  }
}

function hash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
