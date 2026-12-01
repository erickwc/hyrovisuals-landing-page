import { Fragment } from "react";
import { richParts } from "../lib/rich-text";

export { hasBold } from "../lib/rich-text";

/* Texto de un anuncio con sus partes en **negrita** (se marcan en el panel). Cada parte es texto plano, sin HTML,
   así que nadie puede colar código. */
export function RichText({ text }: { text: string }) {
  return (
    <>
      {richParts(text).map((p, i) => (p.bold ? <strong key={i}>{p.text}</strong> : <Fragment key={i}>{p.text}</Fragment>))}
    </>
  );
}
