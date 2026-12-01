// Texto de los anuncios con partes en negrita: lo que va entre **dobles asteriscos** (el botón de negrita del panel)
// sale en <strong>. Primero se escapa todo el texto y después se ponen las negritas, así no se puede colar HTML.
// La app de React aplica la misma regla en src/components/RichText.tsx.
const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function richHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c]).replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>');
}
