export const LEGAL_CONFIG = Symbol('LEGAL_CONFIG');

/** Who runs the service. Kept in the environment: the repository is public and these are personal details. */
export interface LegalConfig {
  operator: string;
  representative: string;
  address: string;
  phone: string;
  email: string;
  /** 사업자등록번호 and 통신판매업 신고번호, when there are any. */
  registration: string;
  /** Person in charge of personal and location information. */
  officer: string;
  /** Hosting company and where its servers are. */
  hosting: string;
  /** Country of the servers when it is not Korea; empty at home. The law wants data kept abroad listed on its own. */
  hostingCountry: string;
  /** The hosting company's privacy page. */
  hostingPrivacyUrl: string;
  /** YYYY-MM-DD */
  effectiveDate: string;
}

const REQUIRED = ['operator', 'address', 'phone', 'email', 'officer', 'hosting', 'effectiveDate'] as const;

export function loadLegalConfig(env: NodeJS.ProcessEnv): LegalConfig {
  const value = (name: string) => env[name]?.trim() ?? '';
  const effectiveDate = value('LEGAL_EFFECTIVE_DATE');
  if (effectiveDate && (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate) || Number.isNaN(Date.parse(effectiveDate)))) {
    throw new Error('LEGAL_EFFECTIVE_DATE must be a date like 2027-01-31');
  }
  const hostingPrivacyUrl = value('LEGAL_HOSTING_PRIVACY_URL');
  if (value('LEGAL_HOSTING_COUNTRY') && !/^https:\/\/\S+$/.test(hostingPrivacyUrl)) {
    throw new Error('LEGAL_HOSTING_COUNTRY needs LEGAL_HOSTING_PRIVACY_URL, an https address');
  }
  return {
    operator: value('LEGAL_OPERATOR_NAME'),
    representative: value('LEGAL_REPRESENTATIVE'),
    address: value('LEGAL_ADDRESS'),
    phone: value('LEGAL_PHONE'),
    email: value('LEGAL_EMAIL'),
    registration: value('LEGAL_REGISTRATION'),
    officer: value('LEGAL_PRIVACY_OFFICER'),
    hosting: value('LEGAL_HOSTING'),
    hostingCountry: value('LEGAL_HOSTING_COUNTRY'),
    hostingPrivacyUrl,
    effectiveDate,
  };
}

/** Until every required detail is set, the pages say that they are drafts. */
export function isDraft(config: LegalConfig): boolean {
  return REQUIRED.some((key) => !config[key]);
}
