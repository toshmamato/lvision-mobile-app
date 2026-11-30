
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { cookies } from 'next/headers';

export const admin = () => {
  const url =
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL;

  const key =
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error('Supabase environment variables topilmadi.');
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
};

const SEC = () => process.env.SESSION_SECRET || '';

function requireSecret() {
  const secret = SEC();

  if (!secret || secret.length < 32) {
    throw new Error('SESSION_SECRET noto‘g‘ri yoki juda qisqa.');
  }

  return secret;
}

const mac = (s: string) =>
  crypto
    .createHmac('sha256', requireSecret())
    .update(s)
    .digest('base64url');

export const hash = (phone: string, code: string) =>
  crypto
    .createHmac('sha256', requireSecret())
    .update(`${phone}:${code}`)
    .digest('hex');

export function sign(o: object) {
  const payload = Buffer.from(
    JSON.stringify({
      ...o,
      exp: Date.now() + 30 * 864e5,
    })
  ).toString('base64url');

  return `${payload}.${mac(payload)}`;
}

export async function session(): Promise<{ phone: string } | null> {
  if (!SEC()) return null;

  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('lv-session')?.value;

    if (!token) return null;

    const parts = token.split('.');

    if (parts.length !== 2) return null;

    const [payload, signature] = parts;

    if (!payload || !signature) return null;

    const expected = mac(payload);

    const actualBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);

    if (
      actualBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(actualBuffer, expectedBuffer)
    ) {
      return null;
    }

    const data = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    );

    if (
      typeof data.phone !== 'string' ||
      !data.phone ||
      typeof data.exp !== 'number' ||
      !Number.isFinite(data.exp) ||
      data.exp <= Date.now()
    ) {
      return null;
    }

    return { phone: data.phone };
  } catch {
    return null;
  }
}
