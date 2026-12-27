export const SOCIAL_CONFIG = Symbol('SOCIAL_CONFIG');

export type SocialProvider = 'apple' | 'google' | 'kakao';

export interface SocialConfig {
  enabled: Record<SocialProvider, boolean>;
  appleClientIds: string[];
  /** The Sign in with Apple key, used only to end an Apple sign-in when its account is deleted. */
  appleKey: { keyId: string; teamId: string; privateKey: string };
  googleClientIds: string[];
  kakaoAppId: string;
}

export function loadSocialConfig(env: NodeJS.ProcessEnv): SocialConfig {
  return {
    enabled: {
      apple: env.SOCIAL_LOGIN_APPLE_ENABLED === 'true',
      google: env.SOCIAL_LOGIN_GOOGLE_ENABLED === 'true',
      kakao: env.SOCIAL_LOGIN_KAKAO_ENABLED === 'true',
    },
    appleClientIds: clientIds(env.APPLE_CLIENT_IDS),
    appleKey: {
      keyId: env.APPLE_SIGN_IN_KEY_ID?.trim() ?? '',
      teamId: env.APPLE_SIGN_IN_TEAM_ID?.trim() ?? '',
      privateKey: env.APPLE_SIGN_IN_PRIVATE_KEY?.trim() ?? '',
    },
    googleClientIds: clientIds(env.GOOGLE_CLIENT_IDS),
    kakaoAppId: env.KAKAO_APP_ID?.trim() ?? '',
  };
}

function clientIds(value: string | undefined): string[] {
  return (value ?? '').split(',').map((id) => id.trim()).filter(Boolean);
}
