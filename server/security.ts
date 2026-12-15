import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';

/**
 * SEC-001 & SEC-002: AES-256-GCM Encryption for OAuth Tokens, Bot Tokens, and Monetization API Keys.
 */
export class SecretVault {
  private readonly key: Buffer;

  constructor(configDir: string) {
    const envSecret = (process.env.MASTER_ENCRYPTION_KEY || '').trim();
    if (envSecret) {
      this.key = /^[0-9a-fA-F]{64}$/.test(envSecret)
        ? Buffer.from(envSecret, 'hex')
        : crypto.createHash('sha256').update(envSecret).digest();
      return;
    }

    const keyFile = path.join(configDir, '.master.key');
    if (fs.existsSync(keyFile)) {
      const hex = fs.readFileSync(keyFile, 'utf8').trim();
      if (/^[0-9a-fA-F]{64}$/.test(hex)) {
        this.key = Buffer.from(hex, 'hex');
        return;
      }
    }
    const generated = crypto.randomBytes(32);
    fs.mkdirSync(configDir, { recursive: true });
    fs.writeFileSync(keyFile, generated.toString('hex') + '\n', { mode: 0o600 });
    this.key = generated;
  }

  public encrypt(plaintext: string): string {
    if (!plaintext) return '';
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
  }

  public decrypt(payload: string): string {
    if (!payload) return '';
    if (!payload.startsWith('v1:')) return payload;
    const parts = payload.split(':');
    if (parts.length !== 4) throw new Error('Corrupted encrypted secret payload');
    const [, ivHex, tagHex, encHex] = parts;
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const dec = Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
    return dec.toString('utf8');
  }
}

export function maskSecret(value: string): string {
  const clean = value.trim();
  if (!clean) return '';
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

export function redactSensitiveText(input: string): string {
  return input
    .replace(/([?&]api=)[^&\s]+/gi, '$1***')
    .replace(/(bot)\d+:[A-Za-z0-9_-]+/gi, '$1***')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1***');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash.includes(':')) return false;
  const [salt, hash] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  const a = Buffer.from(derived, 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * SEC-004: SSRF Protection checking IPv4/IPv6 private, loopback, link-local, CGNAT, and metadata ranges.
 */
export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, '');
  const version = net.isIP(clean);
  if (version === 4) {
    const [a, b] = clean.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / AWS metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast/reserved
    return false;
  }
  if (version === 6) {
    const lower = clean.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA
    if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
      return true; // link-local
    }
    return false;
  }
  return true;
}

export async function validateSafeExternalUrl(rawUrl: string, resolveDns = true): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('ERR_VALIDATION: Malformed URL');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`ERR_SSRF_BLOCKED: Unsupported URL scheme "${parsed.protocol}"`);
  }
  if (parsed.username || parsed.password) {
    throw new Error('ERR_SSRF_BLOCKED: Embedded credentials in URL are forbidden');
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error(`ERR_SSRF_BLOCKED: Restricted hostname "${host}"`);
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error(`ERR_SSRF_BLOCKED: Private or reserved IP "${host}"`);
    }
    return parsed;
  }

  if (resolveDns) {
    try {
      const records = await dns.lookup(host, { all: true });
      if (!records || records.length === 0) {
        throw new Error(`ERR_SSRF_BLOCKED: DNS lookup returned no addresses for "${host}"`);
      }
      for (const rec of records) {
        if (isPrivateOrReservedIp(rec.address)) {
          throw new Error(`ERR_SSRF_BLOCKED: Host "${host}" resolves to restricted IP "${rec.address}"`);
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('ERR_SSRF_BLOCKED')) throw err;
      // If offline / DNS unavailable, keep URL syntax validated without passing private literal IPs
    }
  }

  return parsed;
}

/**
 * SEC-008: Sliding-window in-memory rate limiter.
 */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();

  public allow(key: string, maxRequests: number, windowMs: number): boolean {
    const now = Date.now();
    const list = (this.hits.get(key) || []).filter((ts) => now - ts < windowMs);
    if (list.length >= maxRequests) {
      this.hits.set(key, list);
      return false;
    }
    list.push(now);
    this.hits.set(key, list);
    return true;
  }
}
