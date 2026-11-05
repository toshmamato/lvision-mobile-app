
'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  Smartphone,
  ShieldCheck,
  MessageSquare,
} from 'lucide-react';
import { useStore } from '@/lib/store';

const post = async (url: string, body: object) => {
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const d = await r.json();
    return { ok: r.ok, d };
  } catch {
    return {
      ok: false,
      d: { error: 'network_error' },
    };
  }
};

export default function LoginModal() {
  const { loginOpen, setLogin, setUser } = useStore();

  const [mounted, setMounted] = useState(false);
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [ph, setPh] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setMounted(true);

    fetch('/api/me')
      .then((r) => r.json())
      .then((d) => {
        if (d.user) setUser(d.user);
      })
      .catch(() => {});
  }, [setUser]);

  const full = '+998' + ph.replace(/\D/g, '');

  const close = () => {
    setStep('phone');
    setPh('');
    setCode('');
    setErr('');
    setBusy(false);
    setLogin(false);
  };

  useEffect(() => {
    if (!loginOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };

    window.addEventListener('keydown', handleKey);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [loginOpen]);

  const send = async () => {
    if (ph.replace(/\D/g, '').length !== 9) {
      setErr('Telefon raqamini to‘liq kiriting');
      return;
    }

    setBusy(true);
    setErr('');

    const r = await post('/api/auth/send', {
      phone: full,
    });

    setBusy(false);

    if (!r.ok) {
      if (r.d.error === 'wait') {
        setErr('30 soniyadan keyin qayta urinib ko‘ring');
      } else {
        setErr('Kod yaratishda xatolik yuz berdi');
      }
      return;
    }

    if (!r.d.devCode) {
      setErr('Kod ko‘rsatilmayapti. SMS_MODE=alert sozlamasini tekshiring.');
      return;
    }

    alert(`L VISION tasdiqlash kodi: ${r.d.devCode}`);

    setStep('code');
    setCode('');
  };

  const verify = async () => {
    if (code.length !== 6) {
      setErr('6 xonali kodni kiriting');
      return;
    }

    setBusy(true);
    setErr('');

    const r = await post('/api/auth/verify', {
      phone: full,
      code,
    });

    setBusy(false);

    if (!r.ok) {
      setErr(
        r.d.error === 'expired'
          ? 'Kod muddati tugagan. Yangi kod oling.'
          : 'Kod noto‘g‘ri. Qayta tekshiring.'
      );
      return;
    }

    if (r.d.user) {
      setUser(r.d.user);
    }

    close();
  };

  if (!mounted || !loginOpen) return null;

  return createPortal(
    <AnimatePresence>
      {loginOpen && (
        <motion.div
          className="fixed inset-0 z-[99999] flex items-center justify-center overflow-y-auto bg-black/70 p-3 backdrop-blur-md sm:p-5"
          style={{
            height: '100dvh',
            minHeight: '100svh',
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <motion.div
            className="login-modal relative my-auto w-full max-w-md overflow-hidden rounded-3xl border border-[#d4af37]/30 bg-[#111] p-6 text-white shadow-2xl sm:p-8"
            initial={{ opacity: 0, y: 25, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.25 }}
          >
            <button
              onClick={close}
              type="button"
              aria-label="Yopish"
              className="absolute right-4 top-4 rounded-full p-2 text-white/60 transition hover:bg-white/10 hover:text-white"
            >
              <X size={20} />
            </button>

            <div className="mb-7 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#d4af37]/40 bg-[#d4af37]/10 text-[#d4af37]">
                {step === 'phone' ? (
                  <Smartphone size={30} />
                ) : (
                  <ShieldCheck size={30} />
                )}
              </div>

              <h2 className="text-2xl font-semibold tracking-wide text-[#e5c76b]">
                L VISION
              </h2>

              <p className="mt-2 text-sm text-white/60">
                {step === 'phone'
                  ? 'Hisobingizga kirish uchun telefon raqamingizni kiriting'
                  : 'Telefon raqamingizga tegishli tasdiqlash kodini kiriting'}
              </p>
            </div>

            {step === 'phone' ? (
              <div className="space-y-5">
                <div>
                  <label className="mb-2 block text-sm text-white/70">
                    Telefon raqami
                  </label>

                  <div className="flex items-center rounded-xl border border-white/10 bg-white/5 px-4 transition focus-within:border-[#d4af37]">
                    <span className="mr-3 text-[#d4af37]">
                      +998
                    </span>

                    <input
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={9}
                      placeholder="90 123 45 67"
                      value={ph}
                      onChange={(e) => {
                        setPh(
                          e.target.value.replace(/\D/g, '').slice(0, 9)
                        );
                        setErr('');
                      }}
                      className="w-full bg-transparent py-4 text-white outline-none placeholder:text-white/25"
                    />
                  </div>
                </div>

                {err && (
                  <p className="text-sm text-red-400">{err}</p>
                )}

                <button
                  type="button"
                  onClick={send}
                  disabled={busy}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#f5df91] py-4 font-semibold text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? 'Kutilmoqda...' : 'Kodni olish'}
                  <MessageSquare size={18} />
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                <div>
                  <p className="mb-3 text-sm text-white/60">
                    Kod {full} raqami uchun yaratildi.
                  </p>

                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    value={code}
                    onChange={(e) => {
                      setCode(
                        e.target.value.replace(/\D/g, '').slice(0, 6)
                      );
                      setErr('');
                    }}
                    className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-4 text-center text-2xl tracking-[0.5em] text-[#e5c76b] outline-none transition placeholder:text-white/20 focus:border-[#d4af37]"
                  />
                </div>

                {err && (
                  <p className="text-sm text-red-400">{err}</p>
                )}

                <button
                  type="button"
                  onClick={verify}
                  disabled={busy}
                  className="w-full rounded-xl bg-gradient-to-r from-[#d4af37] to-[#f5df91] py-4 font-semibold text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? 'Tekshirilmoqda...' : 'Tasdiqlash'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStep('phone');
                    setCode('');
                    setErr('');
                  }}
                  className="w-full py-2 text-sm text-white/50 transition hover:text-[#d4af37]"
                >
                  Telefon raqamini o‘zgartirish
                </button>
              </div>
            )}

            <p className="mt-7 text-center text-xs text-white/30">
              L VISION — Premium Fashion Experience
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
