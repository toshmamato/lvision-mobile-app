import crypto from 'crypto';
import { cookies } from 'next/headers';
import { admin, hash, sign } from '@/lib/server';
import { normPhone } from '@/lib/phone';

type OtpPayload = {
  phone: string;
  codeHash: string;
  expiresAt: number;
  issuedAt: number;
  attempts: number;
};

function createToken(payload: OtpPayload, secret: string) {
  const encoded = Buffer
    .from(JSON.stringify(payload))
    .toString('base64url');

  const signature = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');

  return `${encoded}.${signature}`;
}

function readToken(token: string, secret: string): OtpPayload | null {
  try {
    const parts = token.split('.');

    if (parts.length !== 2) return null;

    const [encoded, signature] = parts;

    const expected = crypto
      .createHmac('sha256', secret)
      .update(encoded)
      .digest('base64url');

    const a = Buffer.from(signature);
    const b = Buffer.from(expected);

    if (
      a.length !== b.length ||
      !crypto.timingSafeEqual(a, b)
    ) {
      return null;
    }

    return JSON.parse(
      Buffer.from(encoded, 'base64url').toString()
    ) as OtpPayload;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const phone = normPhone(body.phone);
    const code = String(body.code || '');

    if (!phone || !/^\d{6}$/.test(code)) {
      return Response.json(
        { error: 'bad_input' },
        { status: 400 }
      );
    }

    const secret = process.env.SESSION_SECRET;

    if (!secret) {
      return Response.json(
        { error: 'session_secret_missing' },
        { status: 500 }
      );
    }

    const cookieStore = cookies();
    const token = cookieStore.get('lv-dev-otp')?.value;

    if (!token) {
      return Response.json(
        { error: 'expired' },
        { status: 400 }
      );
    }

    const otp = readToken(token, secret);

    if (
      !otp ||
      otp.phone !== phone ||
      otp.expiresAt <= Date.now() ||
      otp.attempts >= 5
    ) {
      cookieStore.delete('lv-dev-otp');

      return Response.json(
        { error: 'expired' },
        { status: 400 }
      );
    }

    const receivedHash = Buffer.from(hash(phone, code));
    const savedHash = Buffer.from(otp.codeHash);

    const matches =
      receivedHash.length === savedHash.length &&
      crypto.timingSafeEqual(receivedHash, savedHash);

    if (!matches) {
      otp.attempts += 1;

      if (otp.attempts >= 5) {
        cookieStore.delete('lv-dev-otp');

        return Response.json(
          { error: 'too_many_attempts' },
          { status: 429 }
        );
      }

      cookieStore.set(
        'lv-dev-otp',
        createToken(otp, secret),
        {
          httpOnly: true,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
          path: '/',
          maxAge: Math.max(
            1,
            Math.ceil((otp.expiresAt - Date.now()) / 1000)
          ),
        }
      );

      return Response.json(
        { error: 'wrong' },
        { status: 400 }
      );
    }

    cookieStore.delete('lv-dev-otp');

    cookieStore.set(
      'lv-session',
      sign({ phone }),
      {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 30 * 86400,
      }
    );

    let name = '';

    try {
      const db = admin();

      await db
        .from('customers')
        .upsert(
          { phone },
          {
            onConflict: 'phone',
            ignoreDuplicates: true,
          }
        );

      const customer = await db
        .from('customers')
        .select('name')
        .eq('phone', phone)
        .maybeSingle();

      name = customer.data?.name || '';
    } catch (error) {
      console.error('CUSTOMER SYNC ERROR:', error);
    }

    return Response.json({
      ok: true,
      user: {
        phone,
        name,
      },
    });
  } catch (error) {
    console.error('OTP VERIFY ERROR:', error);

    return Response.json(
      { error: 'server_error' },
      { status: 500 }
    );
  }
}
