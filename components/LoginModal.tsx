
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
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    return {
      ok: response.ok,
      d: await response.json().catch(() => ({})),
    };
  } catch {
    return {
      ok: false,
      d: { error: 'network' },
    };
  }
};

export default function LoginModal() {
  const { loginOpen, setLogin, setUser } = useStore();

  const [mounted, setMounted] = useState(false);
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [ph, setPh] = useState('');
  const [code, setCode] = useState('');
  const [dev, setDev] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setMounted(true);

    fetch('/api/me')
      .then(r => r.json())
      .then(d => setUser(d.user))
      .catch(() => {});
  }, [setUser]);

  const full = '+998' + ph.replace(/\D/g, '');

  const close = () => {
    setLogin(false);
    setStep('phone');
    setPh('');
    setCode('');
    setDev('');
    setErr('');
    setBusy(false);
  };

  useEffect(() => {
    if (!loginOpen) return;

    const previousOverflow = document.body.style.overflow;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [loginOpen]);

  async function send() {
    setErr('');

    if (ph.replace(/\D/g, '').length !== 9) {
      setErr('Введите 9 цифр номера');
      return;
    }

    setBusy(true);

    const r = await post('/api/auth/send', {
      phone: full,
    });

    setBusy(false);

    if (!r.ok) {
      setErr(
        r.d.error === 'wait'
          ? 'Подождите 30 секунд и попробуйте снова'
          : 'Не удалось отправить код'
      );
      return;
    }

    setStep('code');
    setCode('');
    setDev(r.d.devCode || '');
  }

  async function verify() {
    if (code.length !== 6) {
      setErr('Введите 6 цифр кода');
      return;
    }

    setErr('');
    setBusy(true);

    const r = await post('/api/auth/verify', {
      phone: full,
      code,
    });

    setBusy(false);

    if (!r.ok) {
      setErr(
        r.d.error === 'wrong'
          ? 'Неверный код'
          : 'Код истёк, запросите новый'
      );
      return;
    }

    setUser(r.d.user);
    close();
  }

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {loginOpen && (
        <>
          {dev && step === 'code' && (
            <motion.div
              initial={{ y: -30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -30, opacity: 0 }}
              className="fixed left-4 right-4 top-4 z-[320] mx-auto w-auto max-w-[400px] rounded-2xl border border-white/15 bg-[#1c1c1e]/95 p-4 text-white shadow-2xl backdrop-blur-xl"
            >
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-black">
                  <MessageSquare size={20} />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-xs text-white/60">
                    СООБЩЕНИЯ · L VISION
                  </p>

                  <p className="mt-1 break-words text-sm">
                    Ваш код:{' '}
                    <b className="text-lg tracking-widest">
                      {dev}
                    </b>
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {/* Background */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
            className="fixed inset-0 z-[300] bg-black/75 backdrop-blur-sm"
          />

          {/* Modal wrapper */}
          <div
            className="fixed inset-0 z-[310] flex items-center justify-center overflow-x-hidden overflow-y-auto overscroll-contain p-4"
            onClick={close}
            style={{
              height: '100dvh',
              minHeight: '100svh',
            }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Вход по номеру телефона"
              initial={{
                opacity: 0,
                y: 20,
                scale: 0.97,
              }}
              animate={{
                opacity: 1,
                y: 0,
                scale: 1,
              }}
              exit={{
                opacity: 0,
                y: 20,
                scale: 0.97,
              }}
              transition={{ duration: 0.25 }}
              onClick={e => e.stopPropagation()}
              className="login-modal relative my-auto w-full min-w-0 max-w-[420px] shrink-0 overflow-hidden rounded-2xl border border-line bg-bg p-5 shadow-[0_0_80px_-20px_rgba(212,175,55,.25)] sm:p-7"
            >
              {/* Close */}
              <button
                type="button"
                aria-label="Закрыть"
                onClick={close}
                className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full text-mute transition hover:bg-surf hover:text-white"
              >
                <X size={20} />
              </button>

              {/* Icon */}
              <div className="mb-5 grid h-12 w-12 place-items-center rounded-full border border-ac text-[var(--g2)]">
                {step === 'phone' ? (
                  <Smartphone size={22} />
                ) : (
                  <ShieldCheck size={22} />
                )}
              </div>

              {/* Title */}
              <h2 className="pr-8 text-xl font-light leading-snug sm:text-2xl">
                {step === 'phone'
                  ? 'Вход по номеру телефона'
                  : 'Введите код'}
              </h2>

              <p className="mb-5 mt-2 break-words text-sm text-mute">
                {step === 'phone'
                  ? 'Без номера телефона оформить заказ нельзя.'
                  : `Код отправлен на ${full}`}
              </p>

              {/* Phone input */}
              {step === 'phone' ? (
                <div className="flex w-full min-w-0">
                  <span className="flex shrink-0 items-center justify-center rounded-l-lg border border-r-0 border-line bg-surf px-3 text-sm">
                    +998
                  </span>

                  <input
                    autoFocus
                    inputMode="numeric"
                    type="tel"
                    autoComplete="tel-national"
                    maxLength={9}
                    placeholder="90 123 45 67"
                    value={ph}
                    onChange={e => {
                      setPh(
                        e.target.value
                          .replace(/\D/g, '')
                          .slice(0, 9)
                      );
                    }}
                    onKeyDown={e => {
                      if (e.key === 'Enter') send();
                    }}
                    className="min-w-0 flex-1 rounded-l-none"
                  />
                </div>
              ) : (
                <input
                  autoFocus
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  type="text"
                  maxLength={6}
                  placeholder="••••••"
                  value={code}
                  onChange={e => {
                    setCode(
                      e.target.value
                        .replace(/\D/g, '')
                        .slice(0, 6)
                    );
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && code.length === 6) {
                      verify();
                    }
                  }}
                  className="w-full text-center text-2xl tracking-[.5em]"
                />
              )}

              {/* Error */}
              <p className="min-h-6 break-words pt-2 text-xs text-red-500">
                {err}
              </p>

              {/* Submit */}
              <button
                type="button"
                className="btn mt-2 w-full"
                disabled={
                  busy ||
                  (step === 'phone' && ph.length !== 9) ||
                  (step === 'code' && code.length !== 6)
                }
                onClick={step === 'phone' ? send : verify}
              >
                {busy
                  ? 'Подождите…'
                  : step === 'phone'
                    ? 'Получить код'
                    : 'Подтвердить'}
              </button>

              {/* Change phone */}
              {step === 'code' && (
                <button
                  type="button"
                  className="mt-4 min-h-10 w-full text-xs text-mute underline"
                  onClick={() => {
                    setStep('phone');
                    setDev('');
                    setCode('');
                    setErr('');
                  }}
                >
                  Изменить номер
                </button>
              )}
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}
