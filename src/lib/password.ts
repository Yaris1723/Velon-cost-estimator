const ITERATIONS = 210_000;
const PREFIX = "pbkdf2";

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16));

async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, key, 256);
  return toHex(new Uint8Array(bits));
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `${PREFIX}$${toHex(salt)}$${await derive(password, salt)}`;
}

export const isHashed = (stored: string) => stored.startsWith(`${PREFIX}$`);

/** Also accepts the plain-text passwords saved by older versions of the app. */
export async function verifyPassword(password: string, stored: string) {
  if (!isHashed(stored)) return password === stored;
  const [, salt, hash] = stored.split("$");
  return (await derive(password, fromHex(salt))) === hash;
}
