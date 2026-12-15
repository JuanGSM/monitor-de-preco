// Sessão por cookie assinado (HMAC-SHA256) com Web Crypto, para funcionar no proxy e nas ações.
export const COOKIE_NAME = "mp_sessao";
export const SESSION_SECONDS = 60 * 60 * 24 * 30;

const encoder = new TextEncoder();

function toHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]*$/.test(hex)) return null;
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

async function key(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

export async function criarSessao(secret: string, agora = Date.now()): Promise<string> {
  const exp = Math.floor(agora / 1000) + SESSION_SECONDS;
  const payload = `v1.${exp}`;
  const sig = await crypto.subtle.sign("HMAC", await key(secret), encoder.encode(payload));
  return `${payload}.${toHex(sig)}`;
}

export async function sessaoValida(token: string | undefined, secret: string | undefined, agora = Date.now()): Promise<boolean> {
  if (!token || !secret) return false;
  const partes = token.split(".");
  if (partes.length !== 3 || partes[0] !== "v1") return false;
  const exp = Number(partes[1]);
  if (!Number.isInteger(exp) || exp * 1000 < agora) return false;
  const sig = fromHex(partes[2]);
  if (!sig) return false;
  // verify() compara em tempo constante
  return crypto.subtle.verify("HMAC", await key(secret), sig, encoder.encode(`${partes[0]}.${partes[1]}`));
}

/** Compara duas strings sem vazar o tamanho nem o ponto da diferença. */
export async function senhaConfere(digitada: string, esperada: string | undefined): Promise<boolean> {
  if (!esperada) return false;
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(digitada)),
    crypto.subtle.digest("SHA-256", encoder.encode(esperada)),
  ]);
  const va = new Uint8Array(a);
  const vb = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < va.length; i++) diff |= va[i] ^ vb[i];
  return diff === 0;
}
