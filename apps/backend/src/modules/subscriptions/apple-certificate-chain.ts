import { X509Certificate, type KeyObject } from 'node:crypto';

// Apple App Store signing leaf and intermediate certificate markers.
const STORE_LEAF_OID = Buffer.from('2a864886f76364060b01', 'hex');
const STORE_INTERMEDIATE_OID = Buffer.from('2a864886f76364060201', 'hex');

export function appleSigningKey(chain: unknown, pem: string, signedAt: number): KeyObject {
  if (!Array.isArray(chain) || (chain.length !== 2 && chain.length !== 3) || !pem) {
    throw new Error('invalid_certificate_chain');
  }
  const [leaf, intermediate, presentedRoot] = chain.map(readCertificate);
  const trustedRoot = new X509Certificate(pem);
  if (presentedRoot && !presentedRoot.raw.equals(trustedRoot.raw)) throw new Error('untrusted_certificate_root');
  if (leaf.ca || !intermediate.ca || !trustedRoot.ca
    || !leaf.checkIssued(intermediate) || !leaf.verify(intermediate.publicKey)
    || !intermediate.checkIssued(trustedRoot) || !intermediate.verify(trustedRoot.publicKey)
    || !trustedRoot.checkIssued(trustedRoot) || !trustedRoot.verify(trustedRoot.publicKey)) {
    throw new Error('untrusted_certificate_chain');
  }
  if (![leaf, intermediate, trustedRoot].every((cert) => validOn(cert, signedAt))
    || !hasExtension(leaf.raw, STORE_LEAF_OID) || !hasExtension(intermediate.raw, STORE_INTERMEDIATE_OID)) {
    throw new Error('invalid_store_certificate');
  }
  if (leaf.publicKey.asymmetricKeyType !== 'ec' || leaf.publicKey.asymmetricKeyDetails?.namedCurve !== 'prime256v1') {
    throw new Error('invalid_store_key');
  }
  return leaf.publicKey;
}

function readCertificate(value: unknown): X509Certificate {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw new Error('invalid_certificate');
  const decoded = Buffer.from(value, 'base64');
  const certificate = new X509Certificate(decoded);
  if (!certificate.raw.equals(decoded)) throw new Error('invalid_certificate');
  return certificate;
}

function validOn(certificate: X509Certificate, timestamp: number): boolean {
  const skew = 60_000;
  return timestamp >= Date.parse(certificate.validFrom) - skew && timestamp <= Date.parse(certificate.validTo) + skew;
}

// Node's X509Certificate exposes extended key usages, but not arbitrary certificate extension OIDs.
function hasExtension(der: Buffer, oid: Buffer): boolean {
  const root = readElement(der, 0);
  const tbs = readElement(root.value, 0);
  if (root.tag !== 0x30 || tbs.tag !== 0x30) return false;
  for (let offset = 0; offset < tbs.value.length;) {
    const field = readElement(tbs.value, offset);
    offset = field.end;
    if (field.tag === 0xa3) return extensionListHasOid(field.value, oid);
  }
  return false;
}

function extensionListHasOid(wrapper: Buffer, oid: Buffer): boolean {
  const list = readElement(wrapper, 0);
  if (list.tag !== 0x30 || list.end !== wrapper.length) return false;
  for (let offset = 0; offset < list.value.length;) {
    const extension = readElement(list.value, offset);
    if (extension.tag !== 0x30) return false;
    const identifier = readElement(extension.value, 0);
    if (identifier.tag === 0x06 && identifier.value.equals(oid)) return true;
    offset = extension.end;
  }
  return false;
}

function readElement(data: Buffer, offset: number): { tag: number; value: Buffer; end: number } {
  if (offset + 2 > data.length) throw new Error('invalid_certificate_der');
  const tag = data[offset++];
  let length = data[offset++];
  if (length >= 0x80) {
    const size = length - 0x80;
    if (size < 1 || size > 4 || offset + size > data.length) throw new Error('invalid_certificate_der');
    length = data.readUIntBE(offset, size);
    offset += size;
  }
  const end = offset + length;
  if (end > data.length) throw new Error('invalid_certificate_der');
  return { tag, value: data.subarray(offset, end), end };
}
