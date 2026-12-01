import { usePrefs } from "../lib/prefs";
import { AnimateIcon } from "./animate-ui/icons/icon";
import { Translate } from "./animate-ui/icons/translate";
import "../styles/language.css";

/* Botón de idioma: como en la landing, cada clic cambia al otro (ES ↔ EN), sin menú. Muestra el idioma de ahora.
   `placement` se conserva por compatibilidad (antes decidía hacia dónde abría el menú). */
export function LanguagePicker({ label }: { label?: boolean; placement?: "down" | "up" }) {
  const { lang, setLang, c } = usePrefs();
  const next = lang === "es" ? "en" : "es";
  const nextName = next === "en" ? "English" : "Español";
  return (
    <AnimateIcon animateOnHover asChild>
      <button type="button" className="nic" onClick={() => setLang(next)} aria-label={`${c.nav.language}: ${nextName}`} title={nextName}>
        <Translate size={19} />
        <span>{label ? c.nav.language : lang.toUpperCase()}</span>
        {label && <em>{lang.toUpperCase()}</em>}
      </button>
    </AnimateIcon>
  );
}
