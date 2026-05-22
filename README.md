# CYPH3RDROP — Client-side encryption

This repository contains the complete, unmodified cryptographic code used in production at [cyph3rdrop.com](https://cyph3rdrop.com).

## What this is

CYPH3RDROP is a zero-knowledge secret sharing tool. When you create a one-time link, this is what happens — entirely in your browser, before anything reaches our server:

1. Your browser generates a random 256-bit AES-GCM encryption key
2. Your secret is encrypted locally using that key
3. Only the encrypted ciphertext is sent to our server — never the plaintext
4. The decryption key is placed in the URL fragment (`#key`)
5. Browsers never include the URL fragment in HTTP requests — so our server never sees the key
6. When the recipient opens the link, their browser extracts the key from the fragment and decrypts the ciphertext locally
7. The ciphertext is permanently deleted from the server in the same operation as the retrieval

The server is a blind courier. It stores an encrypted blob it cannot read and deletes it when the link is opened.

## Algorithm

| Property | Value |
|---|---|
| Algorithm | AES-256-GCM (authenticated encryption) |
| Key size | 256 bits, randomly generated per secret |
| IV | 96 bits (12 bytes), randomly generated per encryption |
| API | Web Crypto API — native browser, no third-party library |

AES-256-GCM provides both confidentiality and integrity. The GCM authentication tag means any tampering with the ciphertext will cause decryption to fail with an error rather than return corrupted data.

## Why we published this

The [Why Trust Us](https://cyph3rdrop.com/trust) page says:

> *AES-256-GCM is a published, peer-reviewed standard. You do not have to trust our claims about it — you can verify the algorithm itself independently.*

Publishing the actual implementation is the logical next step. You should not have to take our word for how the encryption works. Read the code, run it, and verify that it does what we say it does.

## Verify it yourself

**In a browser console** — paste the contents of `cyph3rdrop-crypto.js`, then run:

```js
runSelfTest()
```

**In Node.js 18+** — run:

```bash
node -e "$(cat cyph3rdrop-crypto.js); runSelfTest()"
```

Expected output:

```
Original : API_KEY=sk_test_hello_cyph3rdrop
Encrypted: <base64 — different every run>
Key      : <base64 — different every run>
Decrypted: API_KEY=sk_test_hello_cyph3rdrop
Result   : ✓ PASS
```

The encrypted value will be different every time you run it — because the IV is randomly generated on each call — but the round-trip will always succeed.

## File

| File | Description |
|---|---|
| `cyph3rdrop-crypto.js` | All five crypto functions (sender + recipient) with inline documentation and a self-test |

## Where this runs in production

| Function | Used in | Side |
|---|---|---|
| `generateKey()` | SecretForm — when you click Generate | Sender |
| `exportKeyToBase64()` | SecretForm — embeds the key in the URL fragment | Sender |
| `encryptSecret()` | SecretForm — encrypts before the payload is sent to the server | Sender |
| `importKeyFromBase64()` | Secret viewer — extracts the key from the URL fragment | Recipient |
| `decryptPayload()` | Secret viewer — decrypts the ciphertext fetched from the server | Recipient |

## Questions

Open an issue or reach out at [hello@cyph3rdrop.com](mailto:hello@cyph3rdrop.com).
