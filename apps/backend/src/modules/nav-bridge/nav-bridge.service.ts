import { Injectable } from '@nestjs/common';

export interface ParsedNavigationTarget {
  source: 'TMAP' | 'KAKAO' | 'NAVER' | 'COORDINATES' | 'UNKNOWN';
  lat?: number;
  lng?: number;
  queryText?: string;
  rawUrl?: string;
}

@Injectable()
export class NavBridgeService {
  /**
   * 티맵, 카카오맵/카카오톡, 네이버지도 공유 텍스트 또는 URL에서
   * 위경도 좌표 또는 목적지 검색어를 추출한다.
   */
  parseSharedInput(input: string): ParsedNavigationTarget {
    const trimmed = input.trim();

    // 1) 직접 위경도 패턴 (예: 37.4979, 127.0276)
    const coordMatch = trimmed.match(/(-?\d{1,2}\.\d{4,})\s*,\s*(-?\d{1,3}\.\d{4,})/);
    if (coordMatch) {
      return {
        source: 'COORDINATES',
        lat: Number(coordMatch[1]),
        lng: Number(coordMatch[2]),
      };
    }

    // 2) URL 추출
    const urlMatch = trimmed.match(/https?:\/\/[^\s]+/);
    const rawUrl = urlMatch?.[0];

    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        const host = parsed.hostname.toLowerCase();

        // 카카오맵 / 카카오톡 공유 (map.kakao.com, kko.to)
        if (host.includes('kakao.com') || host.includes('kko.to') || host.includes('kko.kakao.com')) {
          const lat = parsed.searchParams.get('lat') ?? parsed.searchParams.get('y');
          const lng = parsed.searchParams.get('lng') ?? parsed.searchParams.get('x');
          const q = parsed.searchParams.get('q') ?? parsed.searchParams.get('name');
          return {
            source: 'KAKAO',
            lat: lat ? Number(lat) : undefined,
            lng: lng ? Number(lng) : undefined,
            queryText: q ?? undefined,
            rawUrl,
          };
        }

        // 티맵 공유 (tmap.life, s.tmap.co.kr)
        if (host.includes('tmap')) {
          const lat = parsed.searchParams.get('goalY') ?? parsed.searchParams.get('lat');
          const lng = parsed.searchParams.get('goalX') ?? parsed.searchParams.get('lng');
          const name = parsed.searchParams.get('goalName') ?? parsed.searchParams.get('name');
          return {
            source: 'TMAP',
            lat: lat ? Number(lat) : undefined,
            lng: lng ? Number(lng) : undefined,
            queryText: name ?? undefined,
            rawUrl,
          };
        }

        // 네이버 지도 공유 (naver.me, map.naver.com)
        if (host.includes('naver.com') || host.includes('naver.me')) {
          const lat = parsed.searchParams.get('lat');
          const lng = parsed.searchParams.get('lng');
          const title = parsed.searchParams.get('title');
          return {
            source: 'NAVER',
            lat: lat ? Number(lat) : undefined,
            lng: lng ? Number(lng) : undefined,
            queryText: title ?? undefined,
            rawUrl,
          };
        }
      } catch {
        // Fallback to plain text
      }
    }

    return {
      source: 'UNKNOWN',
      queryText: trimmed,
      rawUrl,
    };
  }
}
