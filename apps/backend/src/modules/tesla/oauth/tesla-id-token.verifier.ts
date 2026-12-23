import { OidcJwks } from '../../users/oidc-jwks';
import { verifyIdToken } from '../../users/oidc-id-token';
import type { ProviderHttpTransport } from '../../users/provider-http';
import type { TeslaConfig } from '../tesla.config';

/** Verifies the id_token of a Tesla user login against Tesla's third-party JWKS. */
export class TeslaIdTokenVerifier {
  private readonly keys: OidcJwks;

  constructor(
    private readonly config: Pick<TeslaConfig, 'clientId' | 'idTokenIssuer' | 'jwksUrl'>,
    http: ProviderHttpTransport,
  ) {
    this.keys = new OidcJwks(config.jwksUrl, http);
  }

  /** Null when the token is not acceptable. Throws when Tesla's keys cannot be loaded. */
  async subject(idToken: string): Promise<string | null> {
    const clientIds = this.config.clientId ? [this.config.clientId] : [];
    return (await verifyIdToken(idToken, this.keys, [this.config.idTokenIssuer], clientIds))?.sub ?? null;
  }
}
