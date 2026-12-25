/**
 * Payment webhook signatures (pure parts). The provider sends
 * `X-Payment-Signature: sha256=<hex HMAC-SHA256 of the raw body>`; the HMAC itself comes from the
 * `hashing` port.
 */
export const SIGNATURE_HEADER = 'x-payment-signature';

/** Webhook bodies are small JSON events; anything bigger is refused before hashing. */
export const MAX_WEBHOOK_BODY_BYTES = 64 * 1024;

/** The hex digest of a `sha256=<hex>` header value, lower-cased, or undefined. */
export function parseSignatureHeader(value: unknown): string | undefined {
    const header = Array.isArray(value) ? value[0] : value;
    if (typeof header !== 'string') return undefined;
    const match = /^sha256=([a-f0-9]{64})$/i.exec(header.trim());
    return match ? match[1]!.toLowerCase() : undefined;
}
