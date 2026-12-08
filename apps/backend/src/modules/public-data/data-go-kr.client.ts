import { encodeApiKey, getJson } from './public-data-http';
import { number, record, text } from './public-data-json';
import type { HttpTransport } from '../tesla/http/http-transport';

export const STATION_API_URL_DEFAULT = 'https://apis.data.go.kr/B552584/EvCharger/getChargerInfo';
/** `numOfRows` asked from the portal; a page that comes back shorter is the last one. */
export const STATION_PAGE_ROWS = 9999;
/** shortcut: 100 pages cover about a million chargers; raise it when `counts.pageCapReached` is 1. */
export const STATION_MAX_PAGES = 100;

export interface StationPage {
  /** Raw charger rows; unreadable ones are still counted so the paging stays correct. */
  items: unknown[];
  /** Chargers the portal reports for the whole result, or null when it does not say. */
  totalCount: number | null;
}

/** The portal's JSON envelope. `item` is an object when a page holds one charger and "" when empty. */
export function parseStationPage(body: unknown): StationPage {
  const response = record(record(body).response);
  const header = record(response.header);
  const resultCode = text(header.resultCode);
  if (resultCode !== '00') {
    throw new Error(`data_go_kr_error_${resultCode ?? 'missing'}: ${text(header.resultMsg) ?? 'no header'}`);
  }
  const pageBody = record(response.body);
  const rawItem = record(pageBody.items).item;
  return {
    items: Array.isArray(rawItem) ? rawItem : rawItem ? [rawItem] : [],
    totalCount: number(pageBody.totalCount),
  };
}

export async function fetchStationPage(
  transport: HttpTransport,
  baseUrl: string,
  serviceKey: string,
  pageNo: number,
): Promise<StationPage> {
  // Assembled by hand: URLSearchParams would encode the key's percent signs a second time.
  const query = `serviceKey=${encodeApiKey(serviceKey)}&pageNo=${pageNo}&numOfRows=${STATION_PAGE_ROWS}&dataType=JSON`;
  return getJson(transport, `${baseUrl}?${query}`, serviceKey, 'data_go_kr', parseStationPage);
}
