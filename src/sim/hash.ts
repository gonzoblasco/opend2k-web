/**
 * Deterministic state hash: SHA-256 over a canonical byte buffer. Uses the Web
 * Crypto API (crypto.subtle), available in both the browser and Node, so the
 * exact same bytes yield the exact same hex digest on either side.
 */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as unknown as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
