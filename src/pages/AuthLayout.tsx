import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { usePrefs } from "../lib/prefs";
import "../styles/auth.css";

/* Entrar, crear cuenta y recuperar contraseña: sin barra, solo la tarjeta centrada en la pantalla y, en la esquina
   de arriba a la izquierda, la cabeza de la mascota, que lleva de vuelta a la landing.
   El tema y el idioma son los que tenía la landing (src/lib/prefs.tsx). */
export function AuthLayout({ eyebrow, title, subtitle, children }: { eyebrow: string; title: string; subtitle: string; children: ReactNode }) {
  const { c } = usePrefs();
  return (
    <main className="auth">
      <Link className="auth__home" to="/" aria-label={c.auth.home} title={c.auth.home}>
        <img src="/landing/img/mascot-head.webp" alt="" width={60} height={60} decoding="async" />
      </Link>
      <div className="auth__card">
        <p className="up auth__eyebrow">{eyebrow}</p>
        <h1 className="auth__title">{title}</h1>
        <p className="sub auth__sub">{subtitle}</p>
        {children}
      </div>
    </main>
  );
}
