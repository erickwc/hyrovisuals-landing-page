import { useCallback, useEffect, useMemo, useRef } from "react";
import { usePrefs } from "../lib/prefs";

/* Verificación anti-bots (Cloudflare Turnstile) en los formularios que llaman a Supabase Auth: entrar, crear cuenta,
   reenviar el código y recuperar o cambiar la contraseña. Frena a los programas que prueban contraseñas en masa o
   crean cuentas falsas.
   - Solo existe si el build tiene VITE_TURNSTILE_SITE_KEY (la clave pública del widget, en .env.production). Sin ella
     no se dibuja nada y los formularios funcionan igual que antes.
   - Quien rechaza a los bots es Supabase: «Enable Captcha protection» (Authentication → Attack Protection) con la clave
     secreta de Turnstile. Primero se publica la web con la clave pública y después se enciende en Supabase.
   - Casi nunca se ve: Turnstile solo muestra la casilla cuando duda (appearance: interaction-only).
   - Cada token sirve para una sola llamada: después de cada intento se pide uno nuevo (reset). */

const SITE_KEY = String(import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "").trim();
export const captchaEnabled = SITE_KEY !== "";

type TurnstileApi = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile")));
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("turnstile"));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export type Captcha = {
  /** El token para la próxima llamada a Supabase Auth: undefined si no hay captcha, null si no llegó a tiempo. */
  token: () => Promise<string | undefined | null>;
  /** Tras cada intento (bien o mal), porque el token ya se gastó. */
  reset: () => void;
  bind: { onToken: (token: string | null) => void; register: (reset: (() => void) | null) => void };
};

export function useCaptcha(): Captcha {
  const current = useRef<string | null>(null);
  const waiting = useRef<((token: string) => void)[]>([]);
  const resetWidget = useRef<(() => void) | null>(null);

  const onToken = useCallback((token: string | null) => {
    current.current = token;
    if (token) waiting.current.splice(0).forEach((resolve) => resolve(token));
  }, []);

  const register = useCallback((reset: (() => void) | null) => {
    resetWidget.current = reset;
  }, []);

  // si alguien envía el formulario antes de que Turnstile termine (1-2 s), se espera hasta 15 s
  const token = useCallback(async (): Promise<string | undefined | null> => {
    if (!captchaEnabled) return undefined;
    if (current.current) return current.current;
    return new Promise<string | null>((resolve) => {
      const done = (value: string) => {
        window.clearTimeout(timer);
        resolve(value);
      };
      const timer = window.setTimeout(() => {
        waiting.current = waiting.current.filter((w) => w !== done);
        resolve(null);
      }, 15000);
      waiting.current.push(done);
    });
  }, []);

  const reset = useCallback(() => {
    current.current = null;
    resetWidget.current?.();
  }, []);

  return useMemo(() => ({ token, reset, bind: { onToken, register } }), [token, reset, onToken, register]);
}

/** La casilla, dentro del formulario. Sin clave pública no dibuja nada. */
export function CaptchaBox({ captcha }: { captcha: Captcha }) {
  const { lang, theme } = usePrefs();
  const box = useRef<HTMLDivElement>(null);
  const { onToken, register } = captcha.bind;

  useEffect(() => {
    const el = box.current;
    if (!captchaEnabled || !el) return;
    let cancelled = false;
    let api: TurnstileApi | null = null;
    let id: string | null = null;
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled) return;
        api = turnstile;
        id = turnstile.render(el, {
          sitekey: SITE_KEY,
          theme,
          language: lang,
          size: "flexible",
          appearance: "interaction-only",
          callback: (token: string) => onToken(token),
          "expired-callback": () => onToken(null),
          "error-callback": () => onToken(null),
        });
        register(() => {
          if (api && id) api.reset(id);
        });
      })
      .catch(() => onToken(null));
    return () => {
      cancelled = true;
      register(null);
      onToken(null);
      if (api && id) api.remove(id);
    };
  }, [lang, theme, onToken, register]);

  if (!captchaEnabled) return null;
  return <div className="captcha" ref={box} />;
}
