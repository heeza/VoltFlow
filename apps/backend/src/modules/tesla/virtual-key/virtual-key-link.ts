export function buildVirtualKeyDeepLink(domain: string): string {
  return `https://tesla.com/_ak/${domain}`;
}

export function buildPublicKeyUrl(domain: string): string {
  return `https://${domain}/.well-known/appspecific/com.tesla.3p.public-key.pem`;
}

export const VIRTUAL_KEY_APPROVAL_TEXT =
  'The owner must approve this virtual key in the Tesla app while standing near the car, with a key card if the car asks for one. VoltFlow does not send vehicle commands and does not add a vin query to the link.';
