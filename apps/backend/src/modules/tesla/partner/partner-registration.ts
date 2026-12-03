import { TESLA_PARTNER_SCOPE_STRING } from '../tesla.constants';
import { loadTeslaConfig, type TeslaConfig } from '../tesla.config';

export interface PartnerRegistrationPlan {
  domain: string;
  tokenUrl: string;
  registerUrl: string;
  publicKeyVerifyUrl: string;
  publicKeyUrl: string;
  tokenRequest: {
    grant_type: 'client_credentials';
    client_id: string;
    client_secret: string;
    audience: string;
    scope: string;
  };
  registerBody: { domain: string };
}

export interface RedactedPartnerPlan {
  dryRun: true;
  domain: string;
  tokenUrl: string;
  registerUrl: string;
  publicKeyVerifyUrl: string;
  publicKeyUrl: string;
  tokenRequest: {
    grant_type: 'client_credentials';
    client_id: string;
    client_secret: string;
    audience: string;
    scope: string;
  };
  registerBody: { domain: string };
}

export function buildPartnerRegistrationPlan(config: TeslaConfig): PartnerRegistrationPlan {
  if (!config.clientId || !config.clientSecret) {
    throw new Error('tesla_client_not_configured');
  }
  const registerUrl = `${config.fleetApiBaseUrl}/api/1/partner_accounts`;
  const publicKeyVerifyUrl = `${config.fleetApiBaseUrl}/api/1/partner_accounts/public_key?domain=${encodeURIComponent(config.domain)}`;
  return {
    domain: config.domain,
    tokenUrl: config.tokenUrl,
    registerUrl,
    publicKeyVerifyUrl,
    publicKeyUrl: `https://${config.domain}/.well-known/appspecific/com.tesla.3p.public-key.pem`,
    tokenRequest: {
      grant_type: 'client_credentials',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      audience: config.oauthAudience,
      scope: TESLA_PARTNER_SCOPE_STRING,
    },
    registerBody: { domain: config.domain },
  };
}

export function redactPartnerPlan(plan: PartnerRegistrationPlan): RedactedPartnerPlan {
  return {
    dryRun: true,
    domain: plan.domain,
    tokenUrl: plan.tokenUrl,
    registerUrl: plan.registerUrl,
    publicKeyVerifyUrl: plan.publicKeyVerifyUrl,
    publicKeyUrl: plan.publicKeyUrl,
    tokenRequest: {
      grant_type: plan.tokenRequest.grant_type,
      client_id: redact(plan.tokenRequest.client_id),
      client_secret: redact(plan.tokenRequest.client_secret),
      audience: plan.tokenRequest.audience,
      scope: plan.tokenRequest.scope,
    },
    registerBody: plan.registerBody,
  };
}

export async function executePartnerRegistration(options: {
  env: NodeJS.ProcessEnv;
  fetchImpl: typeof fetch;
  execute: boolean;
  confirm: string | undefined;
  ci: boolean;
}): Promise<
  | { status: 'dry_run'; plan: RedactedPartnerPlan }
  | { status: 'registered'; tokenHttpStatus: number; registerHttpStatus: number; publicKeyHttpStatus: number }
> {
  const config = loadTeslaConfig(options.env);
  const plan = buildPartnerRegistrationPlan(config);
  if (!options.execute) {
    return { status: 'dry_run', plan: redactPartnerPlan(plan) };
  }
  if (options.ci) throw new Error('refusing_tesla_call_in_ci');
  if (options.confirm !== 'yes') throw new Error('set_TESLA_PARTNER_REGISTER_CONFIRM=yes');

  const tokenResponse = await options.fetchImpl(plan.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(plan.tokenRequest).toString(),
  });
  if (tokenResponse.status < 200 || tokenResponse.status >= 300) {
    throw new Error('partner_token_request_failed');
  }
  const tokenJson = (await tokenResponse.json()) as { access_token?: unknown };
  if (typeof tokenJson.access_token !== 'string' || !tokenJson.access_token) {
    throw new Error('partner_token_request_failed');
  }

  const registerResponse = await options.fetchImpl(plan.registerUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokenJson.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(plan.registerBody),
  });
  const verifyResponse = await options.fetchImpl(plan.publicKeyVerifyUrl, {
    method: 'GET',
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });
  return {
    status: 'registered',
    tokenHttpStatus: tokenResponse.status,
    registerHttpStatus: registerResponse.status,
    publicKeyHttpStatus: verifyResponse.status,
  };
}

function redact(value: string): string {
  return value ? `set(len=${value.length})` : 'missing';
}
