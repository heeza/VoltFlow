import type { HttpRequest, HttpResponse, HttpTransport } from '../src/modules/tesla/http/http-transport';
import type { RedirectTransport } from '../src/modules/nav-bridge/short-url.resolver';
import type {
  TeslaCommandResult,
  TeslaCommandService,
  TeslaWakeResult,
} from '../src/modules/tesla/commands/tesla-command.service';

export const VEHICLE_ID = '11111111-1111-4111-8111-111111111111';

/** Share texts as the apps paste them. Coordinates are 강남역, 판교역 and 서울시청. */
export const SHARE_TEXTS = {
  tmapRouteWeb: 'https://s.tmap.co.kr/route?goalX=127.0276&goalY=37.4979&goalName=강남역',
  tmapPlaceShare: '[티맵] 장소 공유\n강남역\nhttps://tmap.life/AbCdEf1',
  kakaoWebSearch: 'https://map.kakao.com/?q=판교역&lat=37.3947&lng=127.1112',
  kakaoLinkMap: 'https://map.kakao.com/link/map/37.4979,127.0276',
  kakaoLinkTo: 'https://map.kakao.com/link/to/강남역,37.4979,127.0276',
  kakaoLinkFromTo: 'https://map.kakao.com/link/from/서울역,37.5547,126.9707/to/강남역,37.4979,127.0276',
  kakaoTalkPlace: '[카카오맵] 강남역\n서울 강남구 강남대로 지하 396 (역삼동 648-24)\nhttps://place.map.kakao.com/17817082',
  kakaoTalkShort: '[카카오맵] 판교역\n경기 성남시 분당구 판교역로 160\nhttps://kko.to/abcDEF123',
  naverWebLocation:
    'https://map.naver.com/?menu=location&mapMode=0&lat=37.4979&lng=127.0276&dLevel=12&x=127.0276&y=37.4979&enc=b64',
  naverWebPlace: 'https://map.naver.com/p/search/강남역/place/12209314?c=127.027607,37.497906,15,0,0,0,dh',
  naverWebPlaceNoCenter: 'https://map.naver.com/p/entry/place/12209314?c=16.00,0,0,0,dh',
  naverShortShare: '[네이버지도] 강남역\nhttps://naver.me/xAbCdEf',
  rawCoordinates: '37.5665, 126.9780',
  rawCoordinatesWithName: '서울시청\n37.5665, 126.9780',
  plainAddress: '서울특별시 중구 세종대로 110',
} as const;

export type HopTable = Record<string, { status: number; location?: string } | 'throws'>;

/** URL → hop answer. A URL missing from the table answers 200; `throws` rejects. */
export function fakeHops(table: HopTable = {}): { calls: string[]; transport: RedirectTransport } {
  const calls: string[] = [];
  return {
    calls,
    transport: {
      hop: async (input) => {
        calls.push(input.url);
        const hop = table[input.url];
        if (hop === 'throws') throw new Error('timed out');
        return hop ?? { status: 200 };
      },
    },
  };
}

/** Answers the queued responses in order and records every request. */
export function fakeHttp(responses: HttpResponse[] = []): { calls: HttpRequest[]; transport: HttpTransport } {
  const calls: HttpRequest[] = [];
  return {
    calls,
    transport: {
      request: async (input) => {
        calls.push(input);
        return responses[calls.length - 1] ?? { status: 200, body: '{"documents":[]}' };
      },
    },
  };
}

const ACCEPTED: TeslaCommandResult = { command: 'navigate_gps', dispatched: true, accepted: true, status: 200 };
const ASLEEP: TeslaCommandResult = { command: 'navigate_gps', dispatched: true, accepted: false, status: 408, reason: 'vehicle_asleep' };
const AWAKE: TeslaWakeResult = { dispatched: true, accepted: true, status: 200 };

export const TESLA_RESULTS = { ACCEPTED, ASLEEP, AWAKE } as const;

/** TeslaCommandService double. `sends` and `wakes` script the answers; `calls` logs method names in order. */
export function fakeCommands(
  sends: TeslaCommandResult[] = [],
  wakes: TeslaWakeResult[] = [],
): {
  commands: TeslaCommandService;
  calls: string[];
  sent: { vehicleId: string; command: string; params: Record<string, unknown> }[];
} {
  const calls: string[] = [];
  const sent: { vehicleId: string; command: string; params: Record<string, unknown> }[] = [];
  const nth = (name: string): number => calls.filter((call) => call === name).length;
  return {
    calls,
    sent,
    commands: {
      send: async (vehicleId, command, params) => {
        calls.push('send');
        sent.push({ vehicleId, command, params });
        return sends[nth('send') - 1] ?? ACCEPTED;
      },
      wakeUp: async () => {
        calls.push('wakeUp');
        return wakes[nth('wakeUp') - 1] ?? AWAKE;
      },
    } as unknown as TeslaCommandService,
  };
}

const json = (body: unknown): HttpResponse => ({ status: 200, body: JSON.stringify(body) });

const GANGNAM = {
  address_name: '서울 강남구 역삼동 648-24',
  road_address_name: '서울 강남구 강남대로 지하 396',
  distance: '',
};

export const KAKAO_KEYWORD_HIT = json({
  meta: { total_count: 8 },
  documents: Array.from({ length: 8 }, (_, index) => ({
    place_name: index === 0 ? '강남역' : `강남역 ${index}번 출구`,
    ...GANGNAM,
    x: String(127.027607 + index / 100_000),
    y: String(37.497906 + index / 100_000),
  })),
});

export const KAKAO_ADDRESS_HIT = json({
  meta: { total_count: 1 },
  documents: [
    {
      address_name: GANGNAM.address_name,
      address: { address_name: GANGNAM.address_name, x: '127.027607', y: '37.497906' },
      road_address: { address_name: GANGNAM.road_address_name, x: '127.028089', y: '37.498152', underground: true },
    },
  ],
});

export const KAKAO_EMPTY = json({ meta: { total_count: 0 }, documents: [] });

export const KAKAO_ABROAD = json({
  meta: { total_count: 1 },
  documents: [{ place_name: 'Gangnam Station', address_name: '', road_address_name: '', x: '139.7', y: '35.7' }],
});
