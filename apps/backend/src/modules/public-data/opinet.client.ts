import { getJson } from './public-data-http';
import { compactDate, record, text } from './public-data-json';
import type { FuelPriceRecord } from './public-data.types';
import type { HttpTransport } from '../tesla/http/http-transport';

export const OPINET_API_URL = 'https://www.opinet.co.kr/api/avgAllPrice.do';
/** 오피넷 product codes: B027 휘발유 (the price docs/04 §2.1 step 4 compares against), B034 고급휘발유, D047 자동차용경유, C004 실내등유, K015 LPG. */
export const GASOLINE_PRODUCT_CODE = 'B027';

/**
 * `avgAllPrice.do` answers with the national average of every product for one trading day.
 * A row without a real date or a positive price is dropped rather than stored as 0.
 */
export function parseOpinetPrices(body: unknown): FuelPriceRecord[] {
  const result = record(record(body).RESULT);
  const code = text(result.RESULT_CODE);
  if (code !== '000') {
    throw new Error(`opinet_error_${code ?? 'missing'}: ${text(result.RESULT_MSG) ?? 'no result'}`);
  }
  const rows: unknown[] = Array.isArray(result.OIL_PRICE) ? result.OIL_PRICE : [];
  return rows.flatMap((row) => {
    const price = record(row);
    const productCode = text(price.PRODUCT_CODE);
    const tradeDate = compactDate(price.TRADE_DATE);
    const priceKrwPerLiter = positive(price.PRICE);
    return productCode && tradeDate && priceKrwPerLiter != null
      ? [{ productCode, productName: text(price.PRODUCT_NAME), tradeDate, priceKrwPerLiter }]
      : [];
  });
}

export async function fetchFuelPrices(transport: HttpTransport, apiKey: string): Promise<FuelPriceRecord[]> {
  return getJson(transport, `${OPINET_API_URL}?out=json&code=${encodeURIComponent(apiKey.trim())}`, apiKey, 'opinet', parseOpinetPrices);
}

function positive(value: unknown): number | null {
  const raw = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(raw) && raw > 0 ? raw : null;
}
