/* Negritas en el texto de los anuncios: lo que va entre **dobles asteriscos** se ve en negrita. El panel las pone con
   el botón de negrita (toggleBold) y la web las muestra con <RichText> (la landing, con landing/src/lib/rich.ts). */
const BOLD = /\*\*([^*]+?)\*\*/g;

export function hasBold(text: string): boolean {
  return /\*\*[^*]+?\*\*/.test(text);
}

export function richParts(text: string): { text: string; bold: boolean }[] {
  const parts: { text: string; bold: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(BOLD)) {
    const at = m.index ?? 0;
    if (at > last) parts.push({ text: text.slice(last, at), bold: false });
    parts.push({ text: m[1], bold: true });
    last = at + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), bold: false });
  return parts;
}

/** El botón de negrita sobre el texto `value` con la selección [start, end):
 *  - si la selección (o el cursor) está dentro de algo en negrita, se le quita la negrita;
 *  - sin selección, se pone en negrita la palabra donde está el cursor;
 *  - si lo seleccionado toca otra parte en negrita, se unen en una sola.
 *  Devuelve el texto nuevo y la selección que debe quedar (sobre el mismo texto, sin contar los asteriscos). */
export function toggleBold(value: string, start: number, end: number): { value: string; start: number; end: number } {
  let s = start;
  let e = end;
  const segments = [...value.matchAll(BOLD)].map((m) => {
    const a = m.index ?? 0;
    return { a, b: a + m[0].length, inner: m[1] };
  });

  const inside = segments.find(({ a, b }) => s >= a && e <= b && (s !== e || (s > a && s < b)));
  if (inside) {
    const { a, b, inner } = inside;
    const map = (p: number) => Math.min(Math.max(p - 2, a), a + inner.length);
    return { value: value.slice(0, a) + inner + value.slice(b), start: map(s), end: map(e) };
  }

  if (s === e) {
    const left = /[^\s*]+$/.exec(value.slice(0, s))?.[0] ?? "";
    const right = /^[^\s*]+/.exec(value.slice(s))?.[0] ?? "";
    if (!left && !right) return { value, start, end };
    s -= left.length;
    e += right.length;
  }

  for (const { a, b } of segments) {
    if (b > s && a < e) {
      s = Math.min(s, a);
      e = Math.max(e, b);
    }
  }
  const sel = value.slice(s, e);
  const lead = sel.length - sel.trimStart().length;
  const trail = sel.length - sel.trimEnd().length;
  const core = sel.trim().replace(/\*\*/g, "");
  if (!core) return { value, start, end };
  const from = s + lead + 2;
  return { value: value.slice(0, s + lead) + `**${core}**` + value.slice(e - trail), start: from, end: from + core.length };
}
