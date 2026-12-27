import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALERT_BODY, ALERT_TITLE } from '../src/modules/alerts/alert-inbox-sql';
import { ALERT_SENTENCES, inLanguage, type AlertText } from '../src/modules/alerts/alert-language';
import { bayAlert, toBayStay } from '../src/modules/alerts/charging-bay';
import { toPhantomDrainAlert, toUnpluggedReminderAlert } from '../src/modules/alerts/safety-alerts';
import { ALERT_WORDS } from '../src/modules/alerts/words';
import { LANGUAGES, languageOf } from '../src/modules/common/language';
import type { AlertEventInput } from '../src/modules/tesla/telemetry/alerts-record.mapper';

const OTHERS = LANGUAGES.filter((language) => language !== 'ko');
const holes = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(String).sort();
const stored = (alert: AlertEventInput): AlertText => ({ ...alert, type: alert.alertType, metadata: alert.metadata as Record<string, unknown> });

/** Every Korean SQL string in the source, with '' read as one quote. */
const koreanStrings = (sql: string) => [...sql.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].replace(/''/g, "'")).filter((s) => /[가-힣]/.test(s));

describe('languageOf', () => {
  it.each([
    [undefined, 'ko'], ['', 'ko'], ['ko-KR,ko;q=0.9,en;q=0.8', 'ko'], ['en-US', 'en'], ['fi, nl;q=0.5', 'nl'], ['de;q=0.3, fr;q=0.8', 'fr'],
    ['ja;q=0, es', 'es'], ['zh-CN', 'zh'], ['zh-TW,zh;q=0.9', 'zh-Hant'], ['zh-Hans-HK', 'zh'], ['zh-Hant', 'zh-Hant'], ['sv', 'en'], ['*', 'en'],
  ])('%s is %s', (header, language) => expect(languageOf(header)).toBe(language));
});

describe('Alerts in other languages', () => {
  const dictionary = readFileSync(join(__dirname, '../../../infra/db/init/15-alert-words.sql'), 'utf8').replace(/^\s*--.*$/gm, '');
  const sentences = new Set([
    ...koreanStrings(dictionary),
    ...koreanStrings(ALERT_TITLE + ALERT_BODY).filter((s) => !ALERT_SENTENCES.noWords.startsWith(s)),
    ...Object.values(ALERT_SENTENCES),
  ]);

  it.each(OTHERS)('%s has every sentence, with the same values in it', (language) => {
    expect(sentences.size).toBeGreaterThan(300);
    const words = ALERT_WORDS[language];
    expect([...sentences].filter((korean) => !words[korean])).toEqual([]);
    for (const [korean, text] of Object.entries(words)) {
      expect(holes(text)).toEqual(holes(korean));
      expect(text).not.toMatch(/[가-힣]/);
    }
  });

  const window = {
    vehicleId: 'v', parkStartedAt: '2026-12-27T00:00:00Z', sentryMode: true,
    latest: { ts: '2026-12-27T04:00:00Z', soc: 70 }, base: { ts: '2026-12-27T00:00:00Z', soc: 75 },
  } as unknown as Parameters<typeof toPhantomDrainAlert>[0];
  const drain = stored(toPhantomDrainAlert(window, { dropPct: 5, hours: 4.2, ratePctPerHour: 1.2, sentryMode: true }, '2026-12-27T04:00:00Z'));
  const unplugged = stored(toUnpluggedReminderAlert({ vehicleId: 'v', homeName: '우리집', soc: 18, chargeState: 'Disconnected' }, '2026-12-27T12:00:00Z'));
  const stay = toBayStay({ vehicle_id: 'v', charge_type: 'DC_FAST', charge_started_at: '2026-12-27T01:00:00Z', place_name: '강남 충전소' });
  const soon = stored(bayAlert(stay, '2026-12-27T01:55:00Z')!);
  const over = stored(bayAlert(stay, '2026-12-27T02:05:00Z')!);

  it('writes the values of VoltFlow\'s own alerts into the sentence', () => {
    expect(inLanguage(drain, 'de').body).toBe('Beim Parken ist die Batterie in 4,2 Stunden um 5 % gesunken (1,2 % pro Stunde). Der Wächter-Modus verbraucht mehr Strom als üblich. Schalte ihn aus, wenn du ihn nicht brauchst.');
    expect(inLanguage(unplugged, 'en').body).toBe('The car is parked at 우리집 with 18% battery. Plug in the charger.');
    expect(inLanguage(soon, 'en').title).toMatch(/^Move the car by December 27 at 11:00\sAM$/);
    expect(inLanguage(soon, 'en').body).toBe('강남 충전소: You can stay in a fast charging bay for up to 1 hour. Even after charging ends, leaving it there may cost you a ₩100,000 fine.');
    expect(inLanguage(over, 'ja')).toMatchObject({
      title: '充電区画の制限時間を過ぎました', body: '강남 충전소: 急速充電区画に止められるのは1時間までです。今移動しないと10万ウォンの過料が科されることがあります。',
    });
  });

  it('knows the sentences the Korean alerts are made of', () => {
    const slow = stored(bayAlert(toBayStay({ vehicle_id: 'v', charge_type: 'AC_SLOW', charge_started_at: '2026-12-27T00:00:00Z' }), '2026-12-27T13:30:00Z')!);
    for (const sentence of [ALERT_SENTENCES.bayFast, ALERT_SENTENCES.baySoon]) expect(soon.body).toContain(sentence);
    expect(over.body).toContain(ALERT_SENTENCES.bayOver);
    expect(slow.body).toContain(ALERT_SENTENCES.baySlow);
    expect(drain.body).toContain(ALERT_SENTENCES.drainSentry);
    for (const language of OTHERS) {
      for (const alert of [drain, soon, over, slow]) {
        const { title, body } = inLanguage(alert, language);
        expect(`${title} ${body}`.replace('강남 충전소', '')).not.toMatch(/[가-힣{}]/);
      }
    }
  });

  it('translates car codes and leaves Korean and the owner\'s own words alone', () => {
    const code: AlertText = {
      type: 'VEHICLE_ALERT_CODE', title: '차에서 보낸 알림', body: ALERT_SENTENCES.noWords.replace('{code}', 'XX_a001'), guide: null, metadata: null,
    };
    expect(inLanguage(code, 'fr')).toMatchObject({ title: 'Alerte de la voiture', body: expect.stringMatching(/ : XX_a001$/), guide: null });
    expect(inLanguage(code, 'ko')).toBe(code);
    const own: AlertText = { type: 'AUTOMATION', title: '없음', body: '충전 끝', metadata: null };
    expect(inLanguage(own, 'en')).toBe(own);
  });
});
