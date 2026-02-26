/**
 * Server-side decryption for API keys stored in Firestore.
 * Mirrors the client-side AES-GCM encryption in crypto.ts using Node.js crypto.
 */

import { createDecipheriv, pbkdf2Sync } from "crypto";

const SALT = process.env.NEXT_PUBLIC_ENCRYPTION_SALT || "firewatch-default-salt-change-me";

/** Derive a 256-bit key from uid + salt, matching the client-side PBKDF2 derivation */
function deriveKey(uid: string): Buffer {
  const keyMaterial = Buffer.from(uid + SALT, "utf-8");
  return pbkdf2Sync(keyMaterial, Buffer.from(SALT, "utf-8"), 100_000, 32, "sha256");
}

/** Decrypt an "iv:ciphertext" base64 string. Mirrors client-side decrypt(). */
export function decryptServer(encrypted: string, uid: string): string {
  if (!encrypted) return "";

  const parts = encrypted.split(":");
  if (parts.length !== 2) return encrypted; // Plaintext fallback

  try {
    const iv = Buffer.from(parts[0], "base64");
    const ct = Buffer.from(parts[1], "base64");

    const key = deriveKey(uid);

    // AES-GCM: last 16 bytes of ciphertext are the auth tag
    const authTag = ct.subarray(ct.length - 16);
    const ciphertext = ct.subarray(0, ct.length - 16);

    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString("utf-8");
  } catch {
    // Decryption failed — likely plaintext
    return encrypted;
  }
}
