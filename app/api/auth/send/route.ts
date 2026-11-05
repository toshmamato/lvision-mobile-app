
import crypto from 'crypto';
import { admin, hash } from '@/lib/server';
import { normPhone } from '@/lib/phone';

export async function POST(req: Request) {
  let stage = 'request';

  try {
    stage = 'parse_phone';

    const { phone } = await req.json();
    const ph = normPhone(phone);

    if (!ph) {
      return Response.json(
        { error: 'bad_phone' },
        { status: 400 }
      );
    }

    stage = 'supabase_admin';
    const db = admin();

    stage = 'otp_lookup';

    const { data: last, error: lookupError } = await db
      .from('otp_codes')
      .select('created_at')
      .eq('phone', ph)
      .maybeSingle();

    if (lookupError) {
      console.error('OTP lookup error:', lookupError);
      return Response.json(
        { error: 'database_lookup_error' },
        { status: 500 }
      );
    }

    if (
      last &&
      Date.now() - new Date(last.created_at).getTime() < 30000
    ) {
      return Response.json(
        { error: 'wait' },
        { status: 429 }
      );
    }

    stage = 'generate_code';
    const code = String(
      crypto.randomInt(100000, 1000000)
    );

    stage = 'hash_code';
    const codeHash = hash(ph, code);

    stage = 'otp_upsert';

    const { error } = await db
      .from('otp_codes')
      .upsert({
        phone: ph,
        code_hash: codeHash,
        expires_at: new Date(
          Date.now() + 5 * 60000
        ).toISOString(),
        attempts: 0,
        created_at: new Date().toISOString(),
      });

    if (error) {
      console.error('OTP upsert error:', error);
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
    console.error('OTP send failed at:', stage, error);

    return Response.json(
      { error: 'server_error', stage },
      { status: 500 }
    );
  }
}
