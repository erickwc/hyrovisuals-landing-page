/* Arranque de la app (en <head>, antes de pintar): el tema y el idioma de la landing. Archivo aparte, no dentro del
   HTML, para que la política de seguridad (public/_headers) no tenga que permitir scripts sueltos.
   Mismas reglas que src/lib/prefs.tsx: tema guardado o, si no hay, el del sistema; idioma de la landing que se
   estaba leyendo en esta pestaña o, si no, el guardado. */
try {
  var d = document.documentElement;
  var t = localStorage.getItem("hyro.theme");
  if (t !== "light" && t !== "dark") t = window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  d.dataset.theme = t;
  var l = sessionStorage.getItem("hyro.lang.now") || localStorage.getItem("hyro.lang");
  if (l === "es" || l === "en") d.lang = l;
} catch (e) {}
