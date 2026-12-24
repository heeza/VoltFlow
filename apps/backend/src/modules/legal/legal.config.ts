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
  return {
    operator: value('LEGAL_OPERATOR_NAME'),
    representative: value('LEGAL_REPRESENTATIVE'),
    address: value('LEGAL_ADDRESS'),
    phone: value('LEGAL_PHONE'),
    email: value('LEGAL_EMAIL'),
    registration: value('LEGAL_REGISTRATION'),
    officer: value('LEGAL_PRIVACY_OFFICER'),
    hosting: value('LEGAL_HOSTING'),
    effectiveDate,
  };
}

/** Until every required detail is set, the pages say that they are drafts. */
export function isDraft(config: LegalConfig): boolean {
  return REQUIRED.some((key) => !config[key]);
}
