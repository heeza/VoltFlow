import type { Language } from '../../common/language';
import { words as de } from './de';
import { words as en } from './en';
import { words as es } from './es';
import { words as fr } from './fr';
import { words as it } from './it';
import { words as ja } from './ja';
import { words as nl } from './nl';
import { words as zh } from './zh';
import { words as zhHant } from './zh-hant';

/**
 * Translations under their Korean sentence, as in gettext. The Korean is in infra/db/init/15-alert-words.sql and
 * alert-language.ts; test/alert-language.spec.ts fails when a sentence there has no translation in a language here.
 */
export type AlertWords = Readonly<Record<string, string>>;

export const ALERT_WORDS: Record<Exclude<Language, 'ko'>, AlertWords> = { en, ja, zh, 'zh-Hant': zhHant, de, fr, es, it, nl };
