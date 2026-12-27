/** The languages of the app (apps/mobile/lib/l10n/l10n.dart). Stored text is Korean; other languages are made when it is read. */
export const LANGUAGES = ['ko', 'en', 'ja', 'zh', 'zh-Hant', 'de', 'fr', 'es', 'it', 'nl'] as const;
export type Language = (typeof LANGUAGES)[number];

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language === value);
}

/**
 * The first language of an Accept-Language header that VoltFlow speaks, else English. No header means Korean:
 * app versions from before the languages send none.
 */
export function languageOf(header: unknown): Language {
  if (typeof header !== 'string' || !header.trim()) return 'ko';
  const wanted = header.slice(0, 500).split(',')
    .map((part) => {
      const [tag, ...parameters] = part.trim().split(';');
      const q = parameters.map((p) => /^\s*q=([\d.]+)\s*$/.exec(p)?.[1]).find(Boolean);
      return { tag: tag.toLowerCase(), q: q === undefined ? 1 : Number(q) };
    })
    .filter(({ q }) => q > 0)
    .sort((a, b) => b.q - a.q); // Stable, so equal weights keep the header's order.
  for (const { tag } of wanted) {
    const [language, ...rest] = tag.split('-');
    if (language === 'zh') {
      const traditional = rest.includes('hant') || (!rest.includes('hans') && rest.some((r) => ['tw', 'hk', 'mo'].includes(r)));
      return traditional ? 'zh-Hant' : 'zh';
    }
    if (isLanguage(language)) return language;
  }
  return 'en';
}
