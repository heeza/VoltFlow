import { executePartnerRegistration } from './partner-registration';

async function main(): Promise<void> {
  const execute = process.argv.includes('--execute');
  const ci = process.env.CI === 'true' || process.env.GITHUB_ACTIONS === 'true';
  const result = await executePartnerRegistration({
    env: process.env,
    fetchImpl: fetch,
    execute,
    confirm: process.env.TESLA_PARTNER_REGISTER_CONFIRM,
    ci,
  });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

if (require.main === module) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'partner_registration_failed';
    process.stderr.write(`${message}\n`);
    process.exit(message === 'refusing_tesla_call_in_ci' ? 2 : 1);
  });
}
