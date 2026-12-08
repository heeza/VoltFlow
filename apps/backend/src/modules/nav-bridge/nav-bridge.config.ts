export const NAV_BRIDGE_CONFIG = Symbol('NAV_BRIDGE_CONFIG');

export class NavBridgeConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NavBridgeConfigError';
  }
}

export interface NavBridgeConfig {
  /** Follow short links (kko.to, naver.me, tmap.life, ...). Live HTTP, so off by default. */
  shortUrlEnabled: boolean;
  /** Call the Kakao Local API when a share has no coordinates. Off by default. */
  geocodingEnabled: boolean;
  kakaoRestApiKey: string | null;
}

export function loadNavBridgeConfig(env: NodeJS.ProcessEnv): NavBridgeConfig {
  const geocodingEnabled = env.NAV_GEOCODING_ENABLED?.trim() === 'true';
  const kakaoRestApiKey = env.KAKAO_REST_API_KEY?.trim() || null;
  if (geocodingEnabled && !kakaoRestApiKey) {
    throw new NavBridgeConfigError('NAV_GEOCODING_ENABLED=true requires KAKAO_REST_API_KEY');
  }
  return {
    shortUrlEnabled: env.NAV_SHORT_URL_ENABLED?.trim() === 'true',
    geocodingEnabled,
    kakaoRestApiKey,
  };
}
