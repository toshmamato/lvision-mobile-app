import crypto from 'crypto';
import { cookies } from 'next/headers';
import { hash } from '@/lib/server';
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

export async function POST(req: Request) {
  try {
    if (
      process.env.SMS_MODE !== 'alert' ||
      process.env.NODE_ENV === 'production'
    ) {
      return Response.json(
        { error: 'sms_not_configured' },
        { status: 503 }
      );
    }

    const secret = process.env.SESSION_SECRET;

    if (!secret) {
      return Response.json(
        { error: 'session_secret_missing' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const phone = normPhone(body.phone);

    if (!phone) {
      return Response.json(
        { error: 'bad_phone' },
        { status: 400 }
      );
    }

    const cookieStore = cookies();
    const previousToken = cookieStore.get('lv-dev-otp')?.value;

    if (previousToken) {
      try {
        const [encoded, signature] = previousToken.split('.');
        const expected = crypto
          .createHmac('sha256', secret)
          .update(encoded)
          .digest('base64url');

        const a = Buffer.from(signature);
        const b = Buffer.from(expected);

        if (
          a.length === b.length &&
          crypto.timingSafeEqual(a, b)
        ) {
          const previous = JSON.parse(
            Buffer.from(encoded, 'base64url').toString()
          );

          if (
            previous.phone === phone &&
            Date.now() - previous.issuedAt < 30000
          ) {
            return Response.json(
              { error: 'wait' },
              { status: 429 }
            );
          }
        }
      } catch {}
    }

    const code = String(
      crypto.randomInt(100000, 1000000)
    );

    const now = Date.now();

    const payload: OtpPayload = {
      phone,
      codeHash: hash(phone, code),
      expiresAt: now + 5 * 60 * 1000,
      issuedAt: now,
      attempts: 0,
    };

    cookieStore.set(
      'lv-dev-otp',
      createToken(payload, secret),
      {
        httpOnly: true,
        sameSite: 'lax',
        secure: (process.env.NODE_ENV as string) === 'production',
        path: '/',
        maxAge: 300,
      }
    );

    return Response.json({
      ok: true,
      devCode: code,
    });
  } catch (error) {
    console.error('OTP SEND ERROR:', error);

    return Response.json(
      { error: 'server_error' },
      { status: 500 }
    );
  }
}

