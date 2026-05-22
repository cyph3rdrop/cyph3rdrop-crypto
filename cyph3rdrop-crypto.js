/**
 * CYPH3RDROP — Client-side encryption & decryption
 *
 * This is the complete, unmodified cryptographic code used in production
 * at cyph3rdrop.com. It runs entirely in the browser using the Web Crypto
 * API — no third-party libraries, no custom cryptography.
 *
 * Algorithm : AES-256-GCM (authenticated encryption)
 * Key size  : 256 bits, randomly generated per secret
 * IV        : 96 bits (12 bytes), randomly generated per encryption
 *
 * How the key stays off the server:
 *   The decryption key is placed in the URL fragment (#key). Browsers never
 *   include the fragment in HTTP requests, so our server receives only the
 *   encrypted ciphertext — it never sees the key.
 *
 * You can run this file in:
 *   - Any modern browser console (Chrome, Firefox, Safari, Edge)
 *   - Node.js 18+ (Web Crypto API is built in since Node 19 stable, 18 via globalThis)
 *   - Deno
 */

'use strict'

// ── SENDER SIDE ──────────────────────────────────────────────────────────────

/**
 * Generate a fresh 256-bit AES-GCM key.
 * Called once per secret — never reused.
 *
 * @returns {Promise<CryptoKey>}
 */
async function generateKey() {
  return crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,            // extractable: needed so we can export it into the URL fragment
    ['encrypt', 'decrypt']
  )
}

/**
 * Export a CryptoKey to a URL-safe base64 string.
 * This string becomes the URL fragment: cyph3rdrop.com/s/<id>#<keyB64>
 *
 * @param   {CryptoKey} key
 * @returns {Promise<string>} base64-encoded raw key bytes
 */
async function exportKeyToBase64(key) {
  const raw = await crypto.subtle.exportKey('raw', key)
  return btoa(String.fromCharCode(...new Uint8Array(raw)))
}

/**
 * Encrypt a plaintext string using AES-256-GCM.
 *
 * The output is a single base64-encoded blob containing:
 *   [ 12 bytes: random IV ] [ N + 16 bytes: ciphertext + GCM auth tag ]
 *
 * The IV is randomly generated for every encryption. Even if you encrypt
 * the same secret twice with the same key, the ciphertext will differ.
 *
 * The GCM authentication tag (appended automatically by the browser) ensures
 * the ciphertext cannot be silently tampered with — any modification will
 * cause decryption to throw rather than return corrupted plaintext.
 *
 * @param   {string}    secret  The plaintext to encrypt
 * @param   {CryptoKey} key     The AES-GCM key from generateKey()
 * @returns {Promise<string>}   base64-encoded IV + ciphertext
 */
async function encryptSecret(secret, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12))  // 96-bit random IV
  const encoded = new TextEncoder().encode(secret)

  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  )

  // Prepend IV so the recipient can extract it during decryption
  const combined = new Uint8Array(iv.byteLength + ciphertext.byteLength)
  combined.set(iv, 0)
  combined.set(new Uint8Array(ciphertext), iv.byteLength)

  return btoa(String.fromCharCode(...combined))
}

// ── RECIPIENT SIDE ───────────────────────────────────────────────────────────

/**
 * Re-import a base64 key string back into a CryptoKey for decryption.
 * Called by the recipient's browser using the key extracted from the URL fragment.
 *
 * @param   {string} b64  The base64 key string from the URL fragment
 * @returns {Promise<CryptoKey>}
 */
async function importKeyFromBase64(b64) {
  const raw = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
  return crypto.subtle.importKey(
    'raw',
    raw,
    { name: 'AES-GCM' },
    false,           // non-extractable on the recipient side — no need to re-export
    ['decrypt']
  )
}

/**
 * Decrypt a base64-encoded payload produced by encryptSecret().
 *
 * Extracts the 12-byte IV from the front of the blob, then decrypts
 * the remainder. Throws a DOMException if the ciphertext has been
 * tampered with (GCM auth tag verification fails).
 *
 * @param   {string}    payload  base64-encoded IV + ciphertext from the server
 * @param   {CryptoKey} key      imported from the URL fragment via importKeyFromBase64()
 * @returns {Promise<string>}    the original plaintext
 */
async function decryptPayload(payload, key) {
  const combined = Uint8Array.from(atob(payload), c => c.charCodeAt(0))
  const iv = combined.slice(0, 12)
  const ciphertext = combined.slice(12)
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ciphertext
  )
  return new TextDecoder().decode(decrypted)
}

// ── SELF-TEST ────────────────────────────────────────────────────────────────

/**
 * Run a full encrypt → decrypt round-trip to verify the implementation.
 *
 * Paste this file into a browser console (or run with Node.js 18+), then call:
 *   runSelfTest()
 *
 * Expected output:
 *   Original : API_KEY=sk_test_hello_cyph3rdrop
 *   Encrypted: <base64 — different every run>
 *   Key      : <base64 — different every run>
 *   Decrypted: API_KEY=sk_test_hello_cyph3rdrop
 *   Result   : ✓ PASS
 */
async function runSelfTest() {
  const original = 'API_KEY=sk_test_hello_cyph3rdrop'
  console.log('Original :', original)

  // ── Sender side ──
  const key     = await generateKey()
  const keyB64  = await exportKeyToBase64(key)
  const payload = await encryptSecret(original, key)

  console.log('Encrypted:', payload)
  console.log('Key      :', keyB64)

  // ── Recipient side — only has payload (from server) + keyB64 (from URL fragment) ──
  const importedKey = await importKeyFromBase64(keyB64)
  const decrypted   = await decryptPayload(payload, importedKey)

  console.log('Decrypted:', decrypted)
  console.log('Result   :', original === decrypted ? '✓ PASS' : '✗ FAIL')
}

// Uncomment to run automatically:
// runSelfTest()
