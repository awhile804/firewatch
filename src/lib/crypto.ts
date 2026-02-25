/**
 * Client-side AES-GCM encryption for API keys stored in Firestore.
 * Uses Web Crypto API with a per-user key derived from UID + salt.
 */

const SALT = process.env.NEXT_PUBLIC_ENCRYPTION_SALT || "firewatch-default-salt-change-me";
const ALGO = "AES-GCM";

/** Derive a CryptoKey from the user's UID + application salt */
async function deriveKey(uid: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(uid + SALT),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: encoder.encode(SALT),
      iterations: 100_000,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: ALGO, length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

/** Encrypt a plaintext string. Returns "iv:ciphertext" in base64. */
export async function encrypt(plaintext: string, uid: string): Promise<string> {
  if (!plaintext) return "";

  const key = await deriveKey(uid);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);

  const cipherBuffer = await crypto.subtle.encrypt(
    { name: ALGO, iv },
    key,
    encoded
  );

  const ivB64 = btoa(String.fromCharCode(...iv));
  const ctB64 = btoa(String.fromCharCode(...new Uint8Array(cipherBuffer)));

  return `${ivB64}:${ctB64}`;
}

/** Decrypt an "iv:ciphertext" base64 string back to plaintext. */
export async function decrypt(encrypted: string, uid: string): Promise<string> {
  if (!encrypted) return "";

  const key = await deriveKey(uid);
  const [ivB64, ctB64] = encrypted.split(":");

  if (!ivB64 || !ctB64) {
    // Not encrypted (legacy plaintext) — return as-is
    return encrypted;
  }

  try {
    const iv = Uint8Array.from(atob(ivB64), (c) => c.charCodeAt(0));
    const ct = Uint8Array.from(atob(ctB64), (c) => c.charCodeAt(0));

    const plainBuffer = await crypto.subtle.decrypt(
      { name: ALGO, iv },
      key,
      ct
    );

    return new TextDecoder().decode(plainBuffer);
  } catch {
    // Decryption failed — likely plaintext from before encryption was added
    return encrypted;
  }
}

/** Check if a string looks like it's already encrypted (iv:ciphertext base64 format) */
export function isEncrypted(value: string): boolean {
  if (!value) return false;
  const parts = value.split(":");
  if (parts.length !== 2) return false;
  try {
    atob(parts[0]);
    atob(parts[1]);
    return parts[0].length >= 16; // IV should be at least 16 chars in base64
  } catch {
    return false;
  }
}
