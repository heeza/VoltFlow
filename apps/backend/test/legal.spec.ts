import { describe, expect, it } from 'vitest';
import { loadLegalConfig } from '../src/modules/legal/legal.config';
import { LegalController } from '../src/modules/legal/legal.controller';

const details = {
  LEGAL_OPERATOR_NAME: '볼트 & <b>플로우</b>', LEGAL_ADDRESS: '서울', LEGAL_PHONE: '02-000-0000', LEGAL_EMAIL: 'help@example.test',
  LEGAL_PRIVACY_OFFICER: '담당자', LEGAL_HOSTING: '서버 회사 (대한민국)', LEGAL_EFFECTIVE_DATE: '2027-01-31',
};
const pages = (env: Record<string, string>) => {
  const controller = new LegalController(loadLegalConfig(env));
  return [controller.privacy(), controller.terms()];
};

describe('terms and privacy pages', () => {
  it('say that they are drafts and mark the gaps until every required detail is set', () => {
    const { LEGAL_PHONE: _phone, ...missingOne } = details;
    for (const env of [{}, missingOne]) {
      for (const html of pages(env)) {
        expect(html).toContain('초안입니다');
        expect(html).toContain('<mark>');
      }
    }
  });

  it('show the operator as text and the effective date once complete', () => {
    for (const html of pages(details)) {
      expect(html).not.toMatch(/초안|<mark>|undefined|noindex/);
      expect(html).toContain('볼트 &#38; &#60;b&#62;플로우&#60;/b&#62;');
      expect(html).toContain('2027년 1월 31일부터');
    }
  });

  it('list a server abroad among the data sent abroad, and only then', () => {
    const abroad = (env: Record<string, string>) => pages(env)[0].split('<section id="abroad">')[1].split('</section>')[0];
    const japan = { LEGAL_HOSTING: '서버 회사', LEGAL_HOSTING_COUNTRY: '일본', LEGAL_HOSTING_PRIVACY_URL: 'https://host.test/privacy' };
    expect(abroad({ ...details, ...japan })).toMatch(/서버 회사[\s\S]*일본\. [\s\S]*https:\/\/host\.test\/privacy/);
    expect(abroad(details)).not.toContain('서버 회사');
    expect(() => loadLegalConfig({ LEGAL_HOSTING_COUNTRY: '일본' })).toThrow('LEGAL_HOSTING_PRIVACY_URL');
  });

  it('link every contents entry to a section', () => {
    for (const html of pages(details)) {
      const targets = [...html.matchAll(/href="#([a-z]+)"/g)].map(([, id]) => id);
      expect(targets.length).toBeGreaterThan(5);
      for (const id of targets) expect(html).toContain(`<section id="${id}">`);
    }
  });

  it('tell someone without the app how to have the account erased', () => {
    const html = new LegalController(loadLegalConfig(details)).deleteAccount();
    expect(html).toContain('help@example.test');
    expect(html).toContain('<section id="kept">');
    expect(html).not.toMatch(/초안|<mark>|undefined|시행합니다/);
  });

  it('serve a support page with operator contact details and links to the legal pages', () => {
    const html = new LegalController(loadLegalConfig(details)).support();
    expect(html).toContain('help@example.test');
    expect(html).toContain('02-000-0000');
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/terms"');
    expect(html).toContain('href="/delete-account"');
    expect(html).not.toMatch(/초안|<mark>|undefined|시행합니다/);

    const draft = new LegalController(loadLegalConfig({})).support();
    expect(draft).toContain('초안입니다');
    expect(draft).toContain('<mark>');
  });

  it('refuse a date nobody can read', () => {
    expect(() => loadLegalConfig({ LEGAL_EFFECTIVE_DATE: '2027.1.31' })).toThrow('LEGAL_EFFECTIVE_DATE');
  });
});
