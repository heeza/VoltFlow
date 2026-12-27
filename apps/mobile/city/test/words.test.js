import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { languageOf, WORDS } from '../src/words.js';

const holes = (text) => (text.match(/\{\w+\}/g) ?? []).sort();

test('every language has every word, with the same values in it', () => {
  for (const [language, words] of Object.entries(WORDS)) {
    assert.deepEqual(Object.keys(words).sort(), Object.keys(WORDS.ko).sort(), language);
    for (const [key, text] of Object.entries(words)) {
      assert.deepEqual(holes(text), holes(WORDS.ko[key]), `${language}.${key}`);
      if (key !== 'unit') assert.ok(text, `${language}.${key}`);
      if (language !== 'ko') assert.doesNotMatch(text, /[가-힣]/, `${language}.${key}`);
    }
  }
});

test('the page names only words that exist, and holds none itself', () => {
  const page = readFileSync(new URL('../src/page.html', import.meta.url), 'utf8');
  const named = [...page.matchAll(/data-(?:say|label)="(\w+)"/g)].map((m) => m[1]);
  assert.ok(named.length > 20);
  for (const key of named) assert.ok(key in WORDS.ko, key);
  assert.doesNotMatch(page.slice(page.indexOf('<body')), /[가-힣]/);
});

test('picks the language of the phone or English', () => {
  const picks = { 'ko-KR': 'ko', 'en-GB': 'en', 'zh-CN': 'zh', 'zh-TW': 'zh-Hant', 'zh-Hans-HK': 'zh', 'zh-Hant': 'zh-Hant', de: 'de', sv: 'en', '': 'en' };
  for (const [tag, language] of Object.entries(picks)) assert.equal(languageOf(tag), language, tag);
});
