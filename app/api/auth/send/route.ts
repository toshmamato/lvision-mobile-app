
import crypto from 'crypto';
import { admin, hash } from '@/lib/server';
import { normPhone } from '@/lib/phone';

export async function POST(req: Request) {
  try {
    const { phone } = await req.json();
    const ph = normPhone(phone);

    if (!ph) {
      return Response.json(
        { error: 'bad_phone' },
        { status: 400 }
      );
    }

    const db = admin();

    const { data: last } = await db
      .from('otp_codes')
      .select('created_at')
      .eq('phone', ph)
      .maybeSingle();

    if (
      last &&
      Date.now() - new Date(last.created_at).getTime() < 30000
    ) {
      return Response.json(
        { error: 'wait' },
        { status: 429 }
      );
    }

    const code = String(
      crypto.randomInt(100000, 1000000)
    );

    const { error } = await db
      .from('otp_codes')
      .upsert({
        phone: ph,
        code_hash: hash(ph, code),
        expires_at: new Date(
          Date.now() + 5 * 60000
        ).toISOString(),
        attempts: 0,
        created_at: new Date().toISOString(),
      });

    if (error) {
      return Response.json(
        { error: 'database_error' },
        { status: 500 }
      );
    }

    return Response.json({
      ok: true,
      devCode: code,
    });
  } catch (error) {
    console.error('OTP send error:', error);

    return Response.json(
      { error: 'server_error' },
      { status: 500 }
    );
  }
}
