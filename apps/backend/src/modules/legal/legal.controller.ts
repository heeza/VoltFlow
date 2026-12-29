import { Controller, Get, Header, Inject } from '@nestjs/common';
import { Public } from '../auth/public.decorator';
import { deleteAccountText } from './delete-account-text';
import { LEGAL_PAGE_CSP, legalPage } from './legal-page';
import { LEGAL_CONFIG, type LegalConfig } from './legal.config';
import { privacyText } from './privacy-text';
import { supportText } from './support-text';
import { termsText } from './terms-text';

/** The pages the app and both stores link to. Served outside /api/v1 (see bootstrap.ts). */
@Public()
@Controller()
export class LegalController {
  private readonly privacyPage: string;
  private readonly termsPage: string;
  private readonly deleteAccountPage: string;
  private readonly supportPage: string;

  constructor(@Inject(LEGAL_CONFIG) config: LegalConfig) {
    this.privacyPage = legalPage(privacyText, config, { path: '/terms', label: '이용약관 보기' });
    this.termsPage = legalPage(termsText, config, { path: '/privacy', label: '개인정보 처리방침 보기' });
    this.deleteAccountPage = legalPage(deleteAccountText, config, { path: '/privacy', label: '개인정보 처리방침 보기' });
    this.supportPage = legalPage(supportText, config, { path: '/privacy', label: '개인정보 처리방침 보기' });
  }

  @Get('privacy')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=300')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Content-Security-Policy', LEGAL_PAGE_CSP)
  privacy(): string {
    return this.privacyPage;
  }

  @Get('terms')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=300')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Content-Security-Policy', LEGAL_PAGE_CSP)
  terms(): string {
    return this.termsPage;
  }

  @Get('delete-account')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=300')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Content-Security-Policy', LEGAL_PAGE_CSP)
  deleteAccount(): string {
    return this.deleteAccountPage;
  }

  @Get('support')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=300')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Content-Security-Policy', LEGAL_PAGE_CSP)
  support(): string {
    return this.supportPage;
  }
}
