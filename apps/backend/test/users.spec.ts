import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { SocialIdentityService } from "../src/modules/users/social-identity.service";
import { SocialAuthController } from '../src/modules/users/social-auth.controller';
import type { SocialSessionService } from '../src/modules/users/social-session.service';
import { loadSocialConfig } from "../src/modules/users/social.config";
import { SocialRateLimiter } from '../src/modules/users/social-rate-limiter';

const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
const other = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...rsa.publicKey.export({ format: "jwk" }), kid: "key-1", alg: "RS256", use: "sig" };
const now = () => Math.floor(Date.now() / 1000);
const appleClaims = () => ({
  sub: "provider-subject",
  iss: "https://appleid.apple.com",
  aud: "ios-app",
  iat: now(),
  exp: now() + 180,
});
const jsonPart = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

function idToken(claims = {}, header = {}, key = rsa.privateKey): string {
  const input = `${jsonPart({ alg: "RS256", kid: "key-1", ...header })}.${jsonPart({ ...appleClaims(), ...claims })}`;
  return `${input}.${sign("RSA-SHA256", Buffer.from(input), key).toString("base64url")}`;
}

function verifier() {
  const request = vi.fn().mockResolvedValue({
    status: 200,
    body: JSON.stringify({ keys: [jwk] }),
    headers: { "cache-control": "public, max-age=300" },
  });
  return {
    request,
    service: new SocialIdentityService(loadSocialConfig({
      SOCIAL_LOGIN_APPLE_ENABLED: "true",
      APPLE_CLIENT_IDS: "ios-app, second-ios-app",
      SOCIAL_LOGIN_GOOGLE_ENABLED: "true",
      GOOGLE_CLIENT_IDS: "android-app",
    }), { request }),
  };
}

describe("social identity verification", () => {
  it("verifies the Apple nonce, allows missing email and caches Apple keys", async () => {
    const { service, request } = verifier();
    const nonce = createHash("sha256").update("raw-nonce").digest("hex");
    const token = idToken({ nonce, aud: "second-ios-app" });
    await expect(service.verify("apple", token, "raw-nonce")).resolves.toEqual({
      provider: "apple", subject: "provider-subject", email: null,
    });
    await service.verify("apple", token, "raw-nonce");
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0].url).toBe("https://appleid.apple.com/auth/keys");
  });

  it("verifies Google ID tokens with their own audience, issuer and JWKS", async () => {
    const { service, request } = verifier();
    const token = idToken({
      iss: "accounts.google.com", aud: "android-app", email: "sample@example.test",
    });
    await expect(service.verify("google", token)).resolves.toMatchObject({ email: "sample@example.test" });
    expect(request.mock.calls[0][0].url).toBe("https://www.googleapis.com/oauth2/v3/certs");
  });

  it.each([
    ["bad signature", () => idToken({}, {}, other.privateKey)],
    ["wrong audience", () => idToken({ aud: "other-app" })],
    ["wrong issuer", () => idToken({ iss: "https://accounts.google.com" })],
    ["expired", () => idToken({ iat: now() - 300, exp: now() - 60 })],
    ["future issued-at", () => idToken({ iat: now() + 90 })],
    ["missing issued-at", () => idToken({ iat: undefined })],
    ["none algorithm", () => idToken({}, { alg: "none" }).replace(/[^.]+$/, "")],
    ["HS256 algorithm", () => idToken({}, { alg: "HS256" })],
    ["nonce mismatch", () => idToken({ nonce: "wrong" })],
    ["unknown kid", () => idToken({}, { kid: "unknown" })],
  ])("rejects %s", async (reason, token) => {
    const { service, request } = verifier();
    await expect(service.verify("apple", token(), reason === "nonce mismatch" ? "raw" : undefined))
      .rejects.toMatchObject({ response: { error: "invalid_credentials" }, status: 401 });
    if (reason === "unknown kid") expect(request).toHaveBeenCalledTimes(2);
    if (reason.endsWith("algorithm")) expect(request).not.toHaveBeenCalled();
  });

  it("refreshes keys once when the provider rotates to an unknown kid", async () => {
    const { service, request } = verifier();
    await service.verify("apple", idToken());
    request.mockResolvedValueOnce({ status: 200, body: JSON.stringify({ keys: [{ ...jwk, kid: "rotated" }] }) });
    await expect(service.verify("apple", idToken({}, { kid: "rotated" }))).resolves.toMatchObject({ provider: "apple" });
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('re-fetches known keys when the provider forbids caching', async () => {
    const { service, request } = verifier();
    request.mockResolvedValue({
      status: 200, body: JSON.stringify({ keys: [jwk] }), headers: { 'cache-control': 'no-store, max-age=300' },
    });
    await service.verify('apple', idToken());
    await service.verify('apple', idToken());
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('refuses a Kakao token issued for a different app before loading the profile', async () => {
    const request = vi.fn().mockResolvedValue({ status: 200, body: JSON.stringify({ id: 42, app_id: 99 }) });
    const service = new SocialIdentityService(loadSocialConfig({
      SOCIAL_LOGIN_KAKAO_ENABLED: 'true', KAKAO_APP_ID: '42',
    }), { request });
    await expect(service.verify('kakao', 'test-token')).rejects.toMatchObject({
      response: { error: 'invalid_credentials' }, status: 401,
    });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('preserves the exact Kakao subject for numeric 64-bit IDs', async () => {
    const request = vi.fn().mockResolvedValue({
      status: 200, body: '{"id":9007199254740993,"app_id":42}',
    });
    const service = new SocialIdentityService(loadSocialConfig({
      SOCIAL_LOGIN_KAKAO_ENABLED: 'true', KAKAO_APP_ID: '42',
    }), { request });
    await expect(service.verify('kakao', 'test-token')).resolves.toMatchObject({
      subject: '9007199254740993',
    });
  });

  it('keeps all social providers disabled by default without requests', async () => {
    const request = vi.fn();
    const service = new SocialIdentityService(loadSocialConfig({}), { request });
    for (const provider of ['apple', 'google', 'kakao'] as const) {
      await expect(service.verify(provider, 'test-token')).rejects.toMatchObject({
        response: { error: 'provider_disabled' }, status: 503,
      });
    }
    expect(request).not.toHaveBeenCalled();
  });
});

describe('social authentication rate limit', () => {
  it('limits the shared IP bucket and resets it on the next window', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_000);
    const limiter = new SocialRateLimiter();
    try {
      for (let count = 0; count < 30; count++) await limiter.check('192.0.2.10');
      await expect(limiter.check('192.0.2.10')).rejects.toMatchObject({ response: { error: 'rate_limited' }, status: 429 });
      await limiter.check('192.0.2.11');
      clock.mockReturnValue(61_000);
      await limiter.check('192.0.2.10');
    } finally {
      clock.mockRestore();
    }
  });
});

describe('social sign-in hardening', () => {
  it('does not lock new IPs out when many addresses flood one window', async () => {
    const limiter = new SocialRateLimiter();
    for (let index = 0; index < 50_001; index++) await limiter.check(`2001:db8::${index.toString(16)}`);
    await limiter.check('192.0.2.77');
  });

  it('exchanges an ID token for a session only once within its lifetime', async () => {
    const limiter = new SocialRateLimiter();
    await limiter.claimIdToken('header.payload.sig', 0);
    await expect(limiter.claimIdToken('header.payload.sig', 1_000)).rejects.toMatchObject({ status: 401 });
    await limiter.claimIdToken('header.payload.sig', 3_600_001);
  });

  it('gives a token back when its sign-in failed', async () => {
    const limiter = new SocialRateLimiter();
    await limiter.claimIdToken('a.b.c', 0);
    await limiter.releaseIdToken('a.b.c');
    await limiter.claimIdToken('a.b.c', 1);
  });

  it('closes sign-in instead of dropping the limits when Redis is unreachable', async () => {
    const limiter = new SocialRateLimiter('redis://127.0.0.1:1');
    const unavailable = { status: 503, response: { error: 'sign_in_limiter_unavailable' } };
    await expect(limiter.check('192.0.2.10')).rejects.toMatchObject(unavailable);
    await expect(limiter.claimIdToken('a.b.c')).rejects.toMatchObject(unavailable);
    await expect(limiter.releaseIdToken('a.b.c')).resolves.toBeUndefined();
    limiter.onModuleDestroy();
  });

  function signInApi(signIn: () => Promise<unknown>) {
    const sessions = { assertEnabled: () => undefined, signIn } as unknown as SocialSessionService;
    return new SocialAuthController(sessions, new SocialRateLimiter());
  }

  it('refuses a replayed token over the API but lets a failed sign-in try again', async () => {
    const signIn = vi.fn().mockRejectedValueOnce(new Error('provider_down')).mockResolvedValue({ accessToken: 'ok' });
    const api = signInApi(signIn);
    const body = { idToken: 'a.b.c' };
    await expect(api.google('192.0.2.1', body)).rejects.toThrow('provider_down');
    await expect(api.google('192.0.2.1', body)).resolves.toEqual({ accessToken: 'ok' });
    await expect(api.google('192.0.2.1', body)).rejects.toMatchObject({ status: 401 });
    expect(signIn).toHaveBeenCalledTimes(2);
  });
});
