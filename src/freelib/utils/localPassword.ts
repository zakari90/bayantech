const PBKDF2_PREFIX = "pbkdf2$";
const PBKDF2_ITERATIONS = 100_000;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePbkdf2Hex(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("Web Crypto subtle API unavailable");
  }
  const keyMaterial = await subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    256,
  );
  return toHex(new Uint8Array(bits));
}

export function isHashedLocalPassword(stored: string): boolean {
  return stored.startsWith(PBKDF2_PREFIX);
}

/**
 * Hashes a local user password with a random 16-byte salt using PBKDF2-SHA256.
 */
export async function hashLocalPassword(password: string): Promise<string> {
  if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) {
    return password;
  }
  const salt = new Uint8Array(new ArrayBuffer(16));
  globalThis.crypto.getRandomValues(salt);
  const derivedHex = await derivePbkdf2Hex(password, salt);
  return `${PBKDF2_PREFIX}${toHex(salt)}$${derivedHex}`;
}

/**
 * Verifies a password against a stored PBKDF2 hash (or legacy plaintext value).
 */
export async function verifyLocalPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  if (!stored) return false;

  if (!isHashedLocalPassword(stored)) {
    return timingSafeEqual(password, stored);
  }

  const parts = stored.slice(PBKDF2_PREFIX.length).split("$");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return false;
  }

  try {
    const salt = fromHex(parts[0]);
    const derivedHex = await derivePbkdf2Hex(password, salt);
    return timingSafeEqual(derivedHex, parts[1]);
  } catch {
    return false;
  }
}
