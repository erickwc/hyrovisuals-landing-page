/* «Así funciona»: el plano del programa (Tour.astro y sus dibujos: TourDesk, TourPanel, TourDaw y TourBar).
   Las tarjetas (una fila que no se acaba) eligen el paso; la «cámara» va a la zona del paso, la ilumina y un cursor
   hace lo que dice la tarjeta: marca casillas, abre ventanitas, arrastra gráficas… Sin videos: el dibujo es HTML
   con los textos del diccionario y las gráficas son grabaciones .hvl en vivo (src/lib/hvl-player.js). */
// @ts-ignore: reproductor en JS puro
import { mountAll } from '../lib/hvl-player.js';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => Array.from(r.querySelectorAll<T>(s));
const DW = 1600, DH = 900; // tamaño del dibujo en px
const EASE = 'cubic-bezier(.65, 0, .35, 1)'; // la cámara y los deslizadores
const HAND = 'cubic-bezier(.4, 0, .2, 1)'; // el cursor
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Cambia un atributo solo si es distinto (el reproductor recarga el loop con cada cambio de data-hvl). */
const attr = (el: Element, name: string, value: string | null) => {
  if (value === null) { if (el.hasAttribute(name)) el.removeAttribute(name); }
  else if (el.getAttribute(name) !== value) el.setAttribute(name, value);
};
const shuffle = <T,>(list: T[]) => list.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
const pick = <T,>(list: T[], not?: T) => { const rest = list.filter((x) => x !== not); return rest[Math.floor(Math.random() * rest.length)]; };
/** Se cambió de paso: la demostración en curso se detiene en su siguiente espera. */
class Stop extends Error {}

// fx: qué parte de la zona queda al centro si no cabe entera (0 = su borde izquierdo, 0,5 = el medio);
// crop: en el celular, cuánto más ancha que el recuadro puede quedar la zona (más = más cerca)
type Zone = { x: number; y: number; w: number; h: number; px: number; py: number; fx: number; crop: number };
type Cam = { tx: number; ty: number; s: number };
/** Una gráfica de la franja del panel: style = grabación con temáticas (public/tour/live). */
type Tile = { id: string; ar: number; style?: boolean } | null;

export function tour() {
  const root = $('#tour'), stage = $('#tourStage'), rail = $('#tourRail'), track = $('.tour-track', rail);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sets = $$('.tour-set', track); // las tres copias de la fila
  const cardEl = (copy: number, k: number) => $$('.tr-card', sets[copy])[k];
  const meta = $$('.tr-card', sets[1]).map((el) => ({ view: el.dataset.view!, step: +el.dataset.step!, zone: el.dataset.zone ?? '' }));
  const N = meta.length;
  const planos = Object.fromEntries($$('.plano', stage).map((p) => [p.dataset.view!, p])) as Record<string, HTMLElement>;
  const pins = $$('.tour-pin', stage);
  const cursor = $('.tour-cursor', stage);
  const P = planos.panel, D = planos.desk;
  let cur = 0, view = meta[0].view;

  // ---------- la cámara ----------
  // zonas en px del dibujo (cada .pl-zone lleva su caja en el style y, si es de un paso, su número en data-pin)
  const zones: Record<string, Zone> = {};
  for (const z of $$('.pl-zone', stage)) {
    const n = (v: string) => parseFloat(v) || 0;
    const [px = 0, py = 0] = (z.dataset.pin ?? '').split(',').map(Number);
    zones[z.dataset.zone!] = {
      x: n(z.style.left), y: n(z.style.top), w: n(z.style.width), h: n(z.style.height), px, py,
      fx: z.dataset.fx ? +z.dataset.fx : 0.5, crop: z.dataset.crop ? +z.dataset.crop : 1.45,
    };
  }
  const cams: Record<string, Cam> = {};
  const cpos = { x: 800, y: 450 }; // dónde está el cursor, en px del dibujo
  const placeCursor = (move: string) => {
    const c = cams[view];
    if (!c) return;
    cursor.style.transition = move === 'none' ? 'opacity .3s' : `transform ${move}, opacity .3s`;
    cursor.style.transform = `translate(${c.tx + cpos.x * c.s}px, ${c.ty + cpos.y * c.s}px)`;
  };
  /** Lleva el dibujo a la vista completa (sin zona) o a una zona; los números y el cursor lo acompañan. */
  const camera = (p: HTMLElement, zone: string, animate = true) => {
    const W = stage.clientWidth, H = stage.clientHeight;
    if (!W || !H) return;
    const small = W < 700, pad = small ? 10 : 26;
    const fit = Math.min((W - 2 * pad) / DW, (H - 2 * pad) / DH);
    // el teclado del estudio baja lo que el recuadro tiene de alto de más (en el teléfono es 4:3): así las teclas
    // se ven del mismo largo que en la laptop y no se estiran hasta el borde
    D.style.setProperty('--midi-y', `${Math.max(0, (H - DH * fit) / 2 / fit - 36).toFixed(1)}px`);
    let s = fit, tx = (W - DW * fit) / 2, ty = (H - DH * fit) / 2;
    const z = zones[zone];
    if (z && (z.w < DW || z.h < DH)) {
      // en el celular la zona puede quedar algo más ancha que el recuadro: se lee mejor
      const crop = small ? z.crop : 1;
      s = Math.max(fit, Math.min(fit * (small ? 4.4 : 2.4), (crop * 0.92 * W) / z.w, (0.92 * H) / z.h));
      // si la zona no cabe a lo ancho, queda al centro la parte que dice fx (si cabe, la zona centrada)
      tx = W / 2 - (z.x + z.w * (z.w * s > W ? z.fx : 0.5)) * s;
      ty = H / 2 - (z.y + z.h / 2) * s;
      // sin dejar ver fuera del dibujo (si en ese sentido ya cabe entero, centrado)
      tx = DW * s <= W ? (W - DW * s) / 2 : Math.min(0, Math.max(W - DW * s, tx));
      ty = DH * s <= H ? (H - DH * s) / 2 : Math.min(0, Math.max(H - DH * s, ty));
    }
    const v = p.dataset.view!;
    cams[v] = { tx, ty, s };
    const move = animate && !reduced.matches ? `.9s ${EASE}` : 'none';
    p.style.transition = move === 'none' ? 'none' : `transform ${move}`;
    p.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    for (const pin of pins) {
      if (pin.dataset.view !== v) continue;
      const b = zones[pin.dataset.zone!];
      pin.style.transition = move === 'none' ? 'none' : '';
      pin.style.transform = `translate(${tx + b.px * s}px, ${ty + b.py * s}px)`;
    }
    if (v === view) placeCursor(move);
    // las gráficas en vivo se dibujan a la resolución con la que se ven
    const k = Math.min(3, Math.max(0.3, s)).toFixed(2);
    for (const c of $$<HTMLCanvasElement>('canvas', p)) attr(c, 'data-hvl-scale', k);
    if (move === 'none') {
      void p.offsetWidth;
      p.style.transition = '';
      pins.forEach((pin) => (pin.style.transition = ''));
    }
  };
  /** Caja de un elemento en px del dibujo (sin las transformaciones de la cámara). */
  const box = (el: HTMLElement) => {
    const p = el.closest<HTMLElement>('.plano')!;
    let x = 0, y = 0, e: HTMLElement | null = el;
    while (e && e !== p) {
      x += e.offsetLeft; y += e.offsetTop;
      const op = e.offsetParent as HTMLElement | null;
      if (op && op !== p) { x += op.clientLeft; y += op.clientTop; }
      e = op;
    }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  };

  // ---------- gráficas en vivo (siempre en oscuro, como el programa) ----------
  // cada una a su ritmo: al cambiar de gráfica no se adelanta hasta el reloj común (eso daba tirones)
  $$('canvas', stage).forEach((c) => c.setAttribute('data-hvl-free', ''));
  mountAll(stage as unknown as Document);

  // ---------- panel: la franja (9 casillas), temática, paleta y modo ----------
  const slots = $$('.pl-tile[data-slot]', P);
  const STYLE_IDS = ['vu', 'mascot', 'threads', 'pixelorb'];
  const THEMES = ['classic', 'cosmos', 'blueprint', 'crt', 'brutal', 'arcade', 'vintage']; // con las 4 grabaciones
  const PALETTES = ['mint', 'amber', 'violet', 'ice', 'rose', 'ocean', 'ember', 'live', 'original'];
  const BASE: Tile[] = [
    { id: 'vu', ar: 2.954, style: true }, { id: 'mascot', ar: 2.954, style: true }, { id: 'threads', ar: 2.954, style: true },
    { id: 'pixelorb', ar: 2.954, style: true }, { id: 'levels', ar: 1 }, { id: 'dynamics', ar: 1 }, null, null, null,
  ];
  // variants: los ajustes propios que cambian el dibujo (VU en Clásico, Mapa de píxeles en círculo); hay
  // grabación de esas variantes en la temática Original (public/tour/live/classic-<id>-<variante>.hvl)
  const look = { theme: 'classic', tint: '', pal: '', tints: {} as Record<string, string>, bg: '', variants: {} as Record<string, string> };
  let comp: Tile[] = [...BASE];
  const hideTimers = new Map<HTMLElement, number>();
  const srcOf = (t: NonNullable<Tile>) => {
    if (!t.style) return `/loops/${t.id}-dark.hvl`;
    const v = look.theme === 'classic' ? look.variants[t.id] : '';
    return `/tour/live/${look.theme}-${t.id}${v ? `-${v}` : ''}.hvl`;
  };
  /** Aplica la franja: las gráficas que entran crecen desde cero y las que salen se cierran (las demás se reparten). */
  const paint = () => {
    slots.forEach((el, i) => {
      const t = comp[i];
      clearTimeout(hideTimers.get(el));
      if (!t) {
        if (!el.hidden) { el.style.setProperty('--ar', '0'); hideTimers.set(el, window.setTimeout(() => (el.hidden = true), 650)); }
        return;
      }
      if (el.hidden) { el.style.setProperty('--ar', '0'); el.hidden = false; void el.offsetWidth; }
      el.style.setProperty('--ar', String(t.ar));
      el.dataset.tile = t.id;
      const c = $<HTMLCanvasElement>('canvas', el);
      attr(c, 'data-hvl', srcOf(t));
      const color = look.tints[t.id] ?? look.tint;
      const bg = look.bg || (t.style ? '' : '#000000');
      attr(c, 'data-hvl-tint', color || bg ? `${color},${bg}` : null);
    });
    const on = new Set(comp.filter(Boolean).map((t) => (t!.id === 'vumodern' ? 'vu' : t!.id)));
    $$('.pl-check[data-graph]', P).forEach((ch) => ch.classList.toggle('is-on', on.has(ch.dataset.graph!)));
    $$('.pl-theme .pl-chip', P).forEach((ch) => ch.classList.toggle('is-on', ch.dataset.theme === look.theme));
  };
  const flash = (i: number) => { const el = slots[i]; el.classList.remove('is-new'); void el.offsetWidth; el.classList.add('is-new'); setTimeout(() => el.classList.remove('is-new'), 1300); };
  const warm = (t: string) => STYLE_IDS.forEach((id) => fetch(`/tour/live/${t}-${id}.hvl`).catch(() => {}));
  const setTheme = (t: string) => { look.theme = t; paint(); warm(THEMES[(THEMES.indexOf(t) + 1) % THEMES.length]); };
  const setPalette = (id: string, color?: string) => {
    look.pal = id;
    look.tint = color ?? (id ? $(`[data-pal="${id}"]`, P).dataset.c! : '');
    paint();
    $$('.pl-pal', P).forEach((ch) => ch.classList.toggle('is-on', ch.dataset.pal === id));
    $('.pl-sw-main', P).style.setProperty('--c', look.tint || '#ff2a3d');
    $('.pl-hex', P).textContent = look.tint || '#ff0000';
  };
  const setMode = (m: string, custom = '') => {
    P.dataset.mode = m;
    look.bg = m === 'dark' ? '#17191c' : m === 'custom' ? custom : '';
    paint();
    $$('.pl-mode .pl-chip', P).forEach((ch) => ch.classList.toggle('is-on', ch.dataset.mode === m));
    $('.pl-bgbtn', P).classList.toggle('is-on', m === 'custom');
  };
  const pop = (name: string, open: boolean) => $(`[data-pop="${name}"]`, P).classList.toggle('is-open', open);
  // fondo personalizado: el selector de color (tono fijo, como si ya se hubiera elegido el azul)
  const HUE = 226;
  const hsvHex = (h: number, s: number, v: number) => {
    const f = (n: number) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return '#' + [f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
  };
  const pickColor = (sx: number, vy: number) => {
    const hex = hsvHex(HUE, sx, 1 - vy);
    const thumb = $('.pl-area .pl-thumb', P);
    thumb.style.setProperty('--x', `${sx * 100}%`);
    thumb.style.setProperty('--y', `${vy * 100}%`);
    $('.pl-preview', P).style.setProperty('--pc', hex);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    $('.pl-f-hex', P).textContent = hex; $('.pl-f-r', P).textContent = String(r); $('.pl-f-g', P).textContent = String(g); $('.pl-f-b', P).textContent = String(b);
    $('.pl-bghex', P).textContent = hex;
    $('.pl-bgsw', P).style.setProperty('--c', hex);
    setMode('custom', hex);
  };
  // la ventanita de una gráfica (y su marco rojo en la franja)
  const GRAPH_POPS = ['vu', 'threads', 'pixelorb'];
  const graphPop = (id: string) => {
    GRAPH_POPS.forEach((g) => pop(`graph-${g}`, g === id));
    slots.forEach((el) => el.classList.toggle('is-sel', !!id && !el.hidden && el.dataset.tile === id));
  };
  const segOn = (span: HTMLElement) => $$('span', span.parentElement!).forEach((s) => s.classList.toggle('is-on', s === span));
  // estados iniciales de botones segmentados, deslizadores y valores (para volver a ellos)
  const segStart = new Map($$('.pl-seg', P).map((s) => [s, $$('span', s).findIndex((x) => x.classList.contains('is-on'))]));
  const sliderStart = new Map($$('.pl-slider', P).map((s) => [s, s.style.getPropertyValue('--v')]));
  const valStart = new Map($$('.pl-val', P).map((v) => [v, v.textContent]));
  // presets
  const plist = $('[data-pop="list"]', P), presetLabel = $('.pl-preset', P), presetStart = presetLabel.textContent!;
  const saveDlg = $('[data-pop="save"]', P);
  const setPreset = (label: string, unsaved: boolean) => {
    presetLabel.textContent = label + (unsaved ? ' *' : '');
    $('.pl-unsaved', P).classList.toggle('is-off', !unsaved);
  };
  // captura del audio
  const sourceNames = (): string[] => JSON.parse($('[data-pop="source"]', P).dataset.names!); // del idioma de ahora
  const setSource = (k: number) => {
    $$('.pl-opt', P).forEach((o, n) => o.classList.toggle('is-on', n === k));
    $('.pl-src-name', P).textContent = sourceNames()[k];
  };
  // visual aleatorio: gráficas, temática y colores nuevos; «‹» vuelve al anterior
  const POOL: Record<string, string[]> = {
    '1.8': ['threads', 'rgbwaves', 'synapse', 'wavetrail', 'interference', 'bands', 'pixelorb', 'pixels', 'rta', 'scope', 'ephemeris', 'vumodern'],
    '1.2': ['phasecore', 'pixelglobe'], '1': ['levels', 'dynamics', 'tuner'],
  };
  // cuántas de cada proporción para llenar la franja (13,8 de ancho por 1 de alto, como la de inicio)
  const MIXES = [[7, 1, 0], [6, 0, 3], [6, 1, 2], [7, 0, 1], [6, 2, 1]];
  type Visual = { comp: Tile[]; theme: string; pal: string };
  const visuals: Visual[] = []; // los anteriores, para «‹»
  const now = (): Visual => ({ comp: [...comp], theme: look.theme, pal: look.pal });
  const apply = (v: Visual) => { comp = [...v.comp]; look.theme = v.theme; setPalette(v.pal); };
  const randomVisual = () => {
    visuals.push(now());
    const pal = pick(PALETTES, look.pal);
    if (Math.random() < 0.4) { apply({ comp: [...BASE], theme: pick(THEMES, look.theme), pal }); return; }
    const [a, b, c] = pick(MIXES);
    const tiles = shuffle([
      ...shuffle(POOL['1.8']).slice(0, a).map((id) => ({ id, ar: 1.8 })),
      ...shuffle(POOL['1.2']).slice(0, b).map((id) => ({ id, ar: 1.2 })),
      ...shuffle(POOL['1']).slice(0, c).map((id) => ({ id, ar: 1 })),
    ]);
    apply({ comp: [...tiles, ...Array(9 - tiles.length).fill(null)], theme: look.theme, pal });
  };
  const pressFlash = (el: HTMLElement) => { el.classList.add('is-press'); setTimeout(() => el.classList.remove('is-press'), 300); };

  // ---------- pantalla: el DAW, las apps, la franja y el segundo monitor ----------
  const main = $('.dk-main', D), side = $('.dk-laptop', D);
  const mainStrip = $('.dk-strip-main', D), sideStrip = $('.dk-strip-side', D);
  const ghost = $('.dk-ghost', D);
  const sideMode = (m: string) => {
    for (const k of ['screens', 'individual', 'grid']) side.classList.toggle(`has-${k}`, k === m);
    $$('.dk-layer', side).forEach((l) => l.classList.toggle('is-on', l.dataset.layer === m));
  };
  /** Pasa el cursor por un botón de la barra de la franja: se resalta y muestra su nombre debajo. */
  const tip = (bar: HTMLElement, btn: HTMLElement | null) => {
    $$('.hv-btn', bar).forEach((b) => b.classList.toggle('is-hover', b === btn));
    const t = $('.hv-tip', bar);
    if (!btn) { t.classList.remove('is-on'); return; }
    t.textContent = btn.dataset.tip!;
    t.style.left = `${box(btn).x - box(bar).x + btn.offsetWidth / 2}px`;
    t.classList.add('is-on');
  };

  /** Todo como al abrir el programa (cada paso empieza de aquí). */
  const reset = () => {
    comp = [...BASE];
    Object.assign(look, { theme: 'classic', tint: '', pal: '', tints: {}, bg: '', variants: {} });
    P.dataset.mode = 'black';
    $$('.pl-mode .pl-chip', P).forEach((ch) => ch.classList.toggle('is-on', ch.dataset.mode === 'black'));
    $('.pl-bgbtn', P).classList.remove('is-on');
    $$('.pl-pal', P).forEach((ch) => ch.classList.remove('is-on'));
    $('.pl-sw-main', P).style.setProperty('--c', '#ff2a3d');
    $('.pl-hex', P).textContent = '#ff0000';
    $('.pl-bghex', P).textContent = '#151719';
    $('.pl-bgsw', P).style.setProperty('--c', '#151719');
    $('.pl-area .pl-thumb', P).style.cssText = '--x:15%;--y:90%';
    $('.pl-preview', P).style.removeProperty('--pc');
    paint();
    $$('[data-pop]', P).forEach((e) => e.classList.remove('is-open'));
    slots.forEach((el) => el.classList.remove('is-sel', 'is-new'));
    $$('.pl-dot', P).forEach((d) => d.classList.remove('is-on'));
    segStart.forEach((k, s) => $$('span', s).forEach((x, n) => x.classList.toggle('is-on', n === k)));
    sliderStart.forEach((v, s) => s.style.setProperty('--v', v));
    valStart.forEach((t, v) => (v.textContent = t));
    setPreset(presetStart.replace(/ \*$/, ''), true);
    $('.pl-prow-new', P).hidden = true;
    $$('.pl-prow-item', P).forEach((r) => r.classList.remove('is-hover'));
    $('.pl-typed', saveDlg).textContent = '';
    $('.pl-input', saveDlg).classList.remove('has-text');
    saveDlg.classList.remove('is-ready');
    setSource(2);
    $('[data-tog="optim"]', P).classList.remove('is-on');
    visuals.length = 0;
    // pantalla
    main.classList.remove('is-under');
    $$('.dk-app, .dk-card', D).forEach((e) => e.classList.remove('is-on'));
    $$('.dk-card .pl-tog', D).forEach((t) => t.classList.remove('is-on'));
    ghost.classList.remove('is-on', 'is-win', 'is-lift', 'is-hover');
    ghost.style.transform = '';
    $('.dk-wtip', ghost).classList.remove('is-on');
    $$('.dk-wbtn', ghost).forEach((b) => b.classList.remove('is-hover'));
    $('[data-tile="vumodern"]', mainStrip).style.setProperty('--ar', '1.8');
    for (const s of [mainStrip, sideStrip]) { s.classList.remove('is-bar'); tip($('.hv-bar', s), null); }
    sideMode('');
    cursor.classList.remove('is-on', 'is-press');
  };

  // ---------- el cursor de las demostraciones ----------
  let run = 0, visible = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.2 }).observe(stage);
  const make = (token: number) => {
    // espera (y mientras el plano no se vea, no avanza); si se eligió otro paso, se detiene
    const wait = async (ms: number) => {
      await sleep(ms);
      if (token !== run) throw new Stop();
      while (!visible || document.hidden) { await sleep(300); if (token !== run) throw new Stop(); }
    };
    const move = async (x: number, y: number, ms = 650, ease = HAND) => { cpos.x = x; cpos.y = y; placeCursor(`${ms}ms ${ease}`); await wait(ms); };
    const to = (el: HTMLElement, ms = 650, ax = 0.5, ay = 0.5) => { const b = box(el); return move(b.x + b.w * ax, b.y + b.h * ay, ms); };
    const press = async () => {
      cursor.classList.remove('is-click'); void cursor.offsetWidth;
      cursor.classList.add('is-press', 'is-click');
      await wait(140);
      cursor.classList.remove('is-press');
    };
    const click = async (el: HTMLElement, then?: () => void, ms = 650) => { await to(el, ms); await press(); then?.(); await wait(260); };
    const lookAt = async (zone: string) => { camera(planos[view], zone); await wait(950); };
    // arrastra la rueda de un deslizador (la línea y la rueda van con el cursor)
    const slide = async (slider: HTMLElement, v: number, label?: string) => {
      const b = box(slider), from = parseFloat(slider.style.getPropertyValue('--v')) || 0;
      await move(b.x + b.w * from, b.y + b.h / 2, 550);
      cursor.classList.add('is-press');
      slider.style.setProperty('--v', String(v));
      await move(b.x + b.w * v, b.y + b.h / 2, 600, EASE);
      cursor.classList.remove('is-press');
      if (label) $('.pl-val', slider.closest('.pl-sl')!).textContent = label;
    };
    return { wait, move, to, press, click, lookAt, slide };
  };
  type Ctx = ReturnType<typeof make>;

  // setup: lo que se ve al llegar al paso; run: lo que el cursor hace, una y otra vez, mientras se ve
  const DEMOS: Record<string, { setup?: () => void; run?: (t: Ctx) => Promise<void> }> = {
    toolbar: {
      run: async (t) => {
        const bar = $('.hv-bar', mainStrip);
        await t.move(760, 76, 650);
        mainStrip.classList.add('is-bar');
        for (const id of ['pin', 'top', 'full', 'individual', 'grid', 'presets', 'customize']) {
          const b = $(`[data-bar="${id}"]`, bar);
          await t.to(b, 480);
          tip(bar, b);
          await t.wait(1150);
        }
        tip(bar, null);
        await t.move(560, 300, 700);
        mainStrip.classList.remove('is-bar');
        await t.wait(1300);
      },
    },
    fit: {
      setup: () => { main.classList.add('is-under'); $$('.dk-app', D).forEach((a) => a.classList.add('is-on')); $('.dk-fitcard', D).classList.add('is-on'); },
      run: async (t) => {
        const tog = $('.dk-fitcard .pl-tog', D);
        await t.click(tog, () => { tog.classList.add('is-on'); main.classList.remove('is-under'); });
        await t.move(620, 420, 800);
        await t.wait(2400);
        await t.click(tog, () => { tog.classList.remove('is-on'); main.classList.add('is-under'); }, 800);
        await t.move(620, 420, 800);
        await t.wait(1300);
      },
    },
    drag: {
      run: async (t) => {
        const tile = $('[data-tile="vumodern"]', mainStrip), b = box(tile), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        const dx = 60, dy = 220;
        await t.move(cx, cy, 750);
        await t.press();
        cursor.classList.add('is-press');
        // la gráfica se despega: su lugar en la franja se cierra y ella sigue al cursor
        ghost.style.transition = 'none';
        ghost.style.transform = 'translate(0px, 0px)';
        ghost.classList.add('is-on', 'is-lift');
        void ghost.offsetWidth;
        ghost.style.transition = '';
        tile.style.setProperty('--ar', '0');
        ghost.style.transform = `translate(${dx}px, ${dy}px)`;
        await t.move(cx + dx, cy + dy, 900);
        cursor.classList.remove('is-press');
        ghost.classList.remove('is-lift');
        ghost.classList.add('is-win', 'is-hover'); // ya es su propia ventana, con sus botones
        await t.wait(1600);
        // para volver a la franja tiene su botón (como en el programa): «Volver a franja»
        const back = $('.dk-wback', ghost), tipEl = $('.dk-wtip', ghost);
        const btn = box(back);
        await t.move(btn.x + dx + btn.w / 2, btn.y + dy + btn.h / 2, 700);
        back.classList.add('is-hover');
        tipEl.textContent = back.dataset.tip!;
        tipEl.classList.add('is-on');
        await t.wait(900);
        await t.press();
        tipEl.classList.remove('is-on');
        back.classList.remove('is-hover');
        ghost.classList.remove('is-win', 'is-hover');
        ghost.style.transform = 'translate(0px, 0px)';
        tile.style.setProperty('--ar', '1.8');
        await t.wait(900);
        ghost.classList.remove('is-on');
        await t.move(cx + 40, cy + 220, 700);
        await t.wait(1300);
      },
    },
    screens: {
      setup: () => $('.dk-screencard', D).classList.add('is-on'),
      run: async (t) => {
        const tog = $('.dk-screencard .pl-tog', D);
        await t.click(tog, () => { tog.classList.add('is-on'); sideMode('screens'); });
        await t.move(1300, 440, 900);
        await t.wait(2600);
        await t.click(tog, () => { tog.classList.remove('is-on'); sideMode(''); }, 900);
        await t.wait(1300);
      },
    },
    individual: {
      setup: () => { sideMode('screens'); sideStrip.classList.add('is-bar'); },
      run: async (t) => {
        const bar = $('.hv-bar', sideStrip), b = $('[data-bar="individual"]', bar);
        await t.to(b, 700);
        tip(bar, b);
        await t.wait(800);
        await t.press();
        tip(bar, null);
        sideMode('individual');
        await t.move(1300, 500, 800);
        await t.wait(3000);
        sideMode('screens');
        await t.wait(1200);
      },
    },
    grid: {
      setup: () => { sideMode('screens'); sideStrip.classList.add('is-bar'); },
      run: async (t) => {
        const bar = $('.hv-bar', sideStrip), b = $('[data-bar="grid"]', bar);
        await t.to(b, 700);
        tip(bar, b);
        await t.wait(800);
        await t.press();
        tip(bar, null);
        sideMode('grid');
        await t.move(1300, 500, 800);
        await t.wait(3000);
        sideMode('screens');
        await t.wait(1200);
      },
    },
    graphs: {
      run: async (t) => {
        const ch = (id: string) => $(`[data-graph="${id}"]`, P);
        await t.click(ch('mascot'), () => { comp[1] = null; paint(); });
        await t.wait(900);
        await t.click(ch('synapse'), () => { comp[6] = { id: 'synapse', ar: 1.8 }; paint(); flash(6); });
        await t.wait(900);
        await t.click(ch('tuner'), () => { comp[7] = { id: 'tuner', ar: 1 }; paint(); flash(7); });
        await t.wait(2300);
        await t.click(ch('tuner'), () => { comp[7] = null; paint(); });
        await t.wait(500);
        await t.click(ch('synapse'), () => { comp[6] = null; paint(); });
        await t.wait(500);
        await t.click(ch('mascot'), () => { comp[1] = BASE[1]; paint(); flash(1); });
        await t.wait(2000);
      },
    },
    pergraph: {
      run: async (t) => {
        // el ajuste propio de cada una; en el VU y el Mapa de píxeles cambia el dibujo de verdad (otra grabación)
        const own = async (id: string) => {
          const p = $(`[data-pop="graph-${id}"]`, P);
          if (id === 'threads') { await t.slide($$('.pl-ctl .pl-slider', p)[2], 0.7, '1.40'); return; }
          // VU: de Moderno a Clásico; Mapa de píxeles: de Rectángulo a Círculo
          const opt = $$('span', $$('.pl-seg', p)[0])[id === 'vu' ? 1 : 0];
          await t.click(opt, () => { segOn(opt); look.variants[id] = id === 'vu' ? 'classic' : 'circle'; paint(); });
          await t.wait(700);
        };
        for (const [id, zone, dot] of [['vu', 'pergraph', 3], ['threads', 'pg-threads', 1], ['pixelorb', 'pg-pixelorb', 8]] as const) {
          if (id !== 'vu') await t.lookAt(zone);
          await t.click(slots.find((el) => el.dataset.tile === id)!, () => graphPop(id));
          await t.wait(500);
          await own(id);
          await t.wait(350);
          const d = $$(`[data-pop="graph-${id}"] .pl-dot`, P)[dot];
          await t.click(d, () => { $$('.pl-dot', d.parentElement!).forEach((x) => x.classList.toggle('is-on', x === d)); look.tints[id] = d.dataset.c!; paint(); });
          await t.wait(1500);
        }
        graphPop('');
        look.tints = {};
        look.variants = {};
        paint();
        segStart.forEach((k, s) => $$('span', s).forEach((x, n) => x.classList.toggle('is-on', n === k)));
        sliderStart.forEach((v, s) => s.style.setProperty('--v', v));
        valStart.forEach((v, el) => (el.textContent = v));
        $$('.pl-dot', P).forEach((d) => d.classList.remove('is-on'));
        await t.lookAt('pergraph');
        await t.wait(400);
      },
    },
    theme: {
      run: async (t) => {
        for (const id of ['cosmos', 'blueprint', 'crt', 'brutal', 'arcade', 'vintage', 'classic']) {
          await t.click($(`.pl-theme [data-theme="${id}"]`, P), () => setTheme(id));
          await t.wait(1700);
        }
      },
    },
    palette: {
      run: async (t) => {
        for (const id of ['mint', 'amber', 'violet', 'ice', 'rose', 'ocean', 'ember', 'live']) {
          await t.click($(`[data-pal="${id}"]`, P), () => setPalette(id));
          await t.wait(1300);
        }
        setPalette('');
        await t.wait(900);
      },
    },
    mode: {
      run: async (t) => {
        const chip = (m: string) => $(`.pl-mode [data-mode="${m}"]`, P);
        await t.click(chip('white'), () => setMode('white'));
        await t.wait(1500);
        await t.click(chip('dark'), () => setMode('dark'));
        await t.wait(1500);
        await t.click(chip('custom'), () => setMode('custom', '#151719'));
        await t.wait(400);
        await t.click($('.pl-bgbtn', P), () => pop('picker', true));
        await t.wait(450);
        // elige el color en el área: el fondo de las gráficas cambia con él
        const a = box($('.pl-area', P));
        await t.move(a.x + a.w * 0.15, a.y + a.h * 0.9, 550);
        cursor.classList.add('is-press');
        for (const [sx, vy] of [[0.72, 0.5], [0.9, 0.68]]) { pickColor(sx, vy); await t.move(a.x + a.w * sx, a.y + a.h * vy, 700); }
        cursor.classList.remove('is-press');
        await t.wait(1700);
        pop('picker', false);
        await t.click(chip('black'), () => setMode('black'));
        await t.wait(1500);
      },
    },
    response: {
      run: async (t) => {
        const s = $$('.pl-response .pl-slider', P);
        await t.slide(s[0], 0.82, '+7.5 dB');
        await t.wait(450);
        await t.slide(s[1], 0.42, '1.05×');
        await t.wait(450);
        await t.slide(s[2], 0.6, '60%');
        await t.wait(1400);
        await t.slide(s[0], 0.56, '+1.5 dB');
        await t.slide(s[1], 0.66, '1.50×');
        await t.slide(s[2], 0.97, '95%');
        await t.wait(1400);
      },
    },
    presets: {
      run: async (t) => {
        // guardar uno nuevo: la ventanita, escribir el nombre y guardar
        const input = $('.pl-input', saveDlg), typed = $('.pl-typed', saveDlg), name = plist.dataset.new!;
        await t.click($('.pl-savenew', P), () => pop('save', true));
        await t.click(input);
        input.classList.add('has-text');
        for (let i = 1; i <= name.length; i++) { typed.textContent = name.slice(0, i); await t.wait(80); }
        saveDlg.classList.add('is-ready');
        await t.wait(300);
        await t.click($('.pl-dlg-ok', saveDlg), () => { pop('save', false); setPreset(name, false); $('.pl-prow-new', P).hidden = false; });
        await t.wait(1100);
        // la lista de presets: elegir otro
        await t.click($('.pl-select', P), () => pop('list', true));
        await t.wait(300);
        const rows = $$('.pl-prow-item', plist);
        for (const r of [rows[5], rows[7]]) {
          await t.to(r, 450, 0.3);
          rows.forEach((x) => x.classList.toggle('is-hover', x === r));
          await t.wait(350);
        }
        await t.press();
        pop('list', false);
        setPreset('Milk - @prodbykassy', false);
        look.tint = '#5ca8f4';
        paint();
        await t.wait(1300);
        // exportar: todos marcados y Exportar
        await t.click($('.pl-export', P), () => pop('export', true));
        await t.wait(350);
        await t.to($('.pl-all', P), 500, 0.2);
        await t.wait(500);
        await t.click($('.pl-export-ok', P), () => pop('export', false));
        await t.wait(600);
        // importar
        await t.click($('.pl-import', P), () => pop('toast', true));
        await t.wait(1800);
        pop('toast', false);
        setPreset(presetStart.replace(/ \*$/, ''), true);
        $('.pl-prow-new', P).hidden = true;
        rows.forEach((x) => x.classList.remove('is-hover'));
        typed.textContent = '';
        input.classList.remove('has-text');
        saveDlg.classList.remove('is-ready');
        look.tint = '';
        paint();
        await t.wait(900);
      },
    },
    random: {
      run: async (t) => {
        const next = $('.pl-rand-next', P), prev = $('.pl-rand-prev', P);
        for (let i = 0; i < 3; i++) {
          await t.click(next, () => { pressFlash(next); randomVisual(); });
          await t.wait(1900);
        }
        await t.click(prev, () => { pressFlash(prev); const v = visuals.pop(); if (v) apply(v); });
        await t.wait(2000);
      },
    },
    source: {
      run: async (t) => {
        for (const k of [0, 1, 2]) {
          await t.click($('.pl-src', P), () => pop('source', true));
          await t.wait(450);
          await t.click($$('.pl-opt', P)[k], () => { setSource(k); pop('source', false); });
          await t.wait(1500);
        }
      },
    },
    optim: {
      run: async (t) => {
        const tog = $('[data-tog="optim"]', P);
        await t.click(tog, () => tog.classList.add('is-on'));
        await t.wait(2200);
        await t.click(tog, () => tog.classList.remove('is-on'));
        await t.wait(1600);
      },
    },
  };
  // con «reducir movimiento» no hay demostración: cada paso muestra directamente cómo queda
  const STILL: Record<string, () => void> = {
    toolbar: () => { mainStrip.classList.add('is-bar'); const bar = $('.hv-bar', mainStrip); tip(bar, $('[data-bar="pin"]', bar)); },
    fit: () => { $$('.dk-app', D).forEach((a) => a.classList.add('is-on')); },
    drag: () => {
      $('[data-tile="vumodern"]', mainStrip).style.setProperty('--ar', '0');
      ghost.classList.add('is-on', 'is-win', 'is-hover');
      ghost.style.transform = 'translate(60px, 220px)';
    },
    screens: () => { $('.dk-screencard', D).classList.add('is-on'); $('.dk-screencard .pl-tog', D).classList.add('is-on'); sideMode('screens'); },
    individual: () => sideMode('individual'),
    grid: () => sideMode('grid'),
    pergraph: () => graphPop('vu'),
    mode: () => { pop('picker', true); pickColor(0.72, 0.5); },
    presets: () => pop('list', true),
    source: () => pop('source', true),
    optim: () => $('[data-tog="optim"]', P).classList.add('is-on'),
  };
  const play = async (zone: string) => {
    const token = ++run;
    reset();
    if (reduced.matches) { STILL[zone]?.(); return; }
    const demo = DEMOS[zone];
    if (!demo) return;
    demo.setup?.();
    if (!demo.run) return;
    // el cursor aparece abajo a la derecha de la zona, cuando la cámara ya llegó
    const z = zones[zone];
    cpos.x = z ? z.x + z.w * 0.62 : 800;
    cpos.y = z ? z.y + z.h * 0.78 : 600;
    placeCursor('none');
    const t = make(token);
    try {
      await t.wait(950);
      cursor.classList.add('is-on');
      for (;;) await demo.run(t);
    } catch (e) {
      if (!(e instanceof Stop)) console.error('[Hyro] recorrido', e);
    }
  };

  // ---------- pasos ----------
  const LIT: Record<string, string[]> = {
    strip: ['.dk-strip-main', '.dk-dim'], toolbar: ['.dk-strip-main'], fit: ['.dk-main'], drag: ['.dk-main'],
    screens: ['.dk-main', '.dk-laptop'], individual: ['.dk-laptop'], grid: ['.dk-laptop'],
    graphs: ['.pl-strip', '.pl-head-c', '.pl-graphs'], pergraph: ['.pl-strip'], theme: ['.pl-strip', '.pl-theme'],
    palette: ['.pl-strip', '.pl-palette'], mode: ['.pl-strip', '.pl-mode'], response: ['.pl-response'], presets: ['.pl-presets'],
    random: ['.pl-strip', '.pl-rand', '.pl-theme', '.pl-palette', '.pl-graphs'], source: ['.pl-src'], optim: ['.pl-optim'],
  };
  const select = (k: number, instant = false) => {
    cur = k;
    const c = meta[k];
    sets.forEach((s, copy) => $$('.tr-card', s).forEach((el, n) => {
      el.classList.toggle('is-on', n === k);
      if (copy === 1) { el.setAttribute('aria-selected', String(n === k)); el.tabIndex = n === k ? 0 : -1; }
    }));
    root.dataset.step = String(c.step);
    root.dataset.card = String(k);
    if (c.view !== view) {
      // otro dibujo: entra desde su vista completa y la cámara va de ahí a la zona
      planos[view].classList.remove('is-on');
      view = c.view;
      planos[view].classList.add('is-on');
      camera(planos[view], '', false);
    }
    const p = planos[view];
    p.classList.toggle('is-focus', !!c.zone);
    $$('.is-lit', p).forEach((e) => e.classList.remove('is-lit'));
    for (const sel of LIT[c.zone] ?? []) $$(sel, p).forEach((e) => e.classList.add('is-lit'));
    // en la vista completa se ven todos los números; en un paso, solo el suyo
    pins.forEach((pin) => {
      pin.hidden = pin.dataset.view !== view || (!!c.zone && pin.dataset.zone !== c.zone);
      pin.classList.toggle('is-on', pin.dataset.zone === c.zone);
    });
    camera(p, c.zone, !instant);
    play(c.zone);
  };

  // ---------- la fila de tarjetas: tres copias, se navega en la del medio y no tiene fin ----------
  const padStart = () => parseFloat(getComputedStyle(track).paddingLeft) || 0;
  const leftOf = (el: HTMLElement) => el.offsetLeft - padStart();
  let at = { copy: 1, k: 0 }; // la tarjeta (y su copia) que está a la altura del título
  let gliding = 0;
  // de vuelta a la copia del medio sin que se note: las tres se ven igual
  const recenter = () => {
    if (at.copy === 1) return;
    at = { copy: 1, k: at.k };
    rail.scrollLeft = leftOf(cardEl(1, at.k));
  };
  // sin el imán (scroll-snap) mientras se desliza: Chrome la volvería a pegar a la anterior y se cortaría
  const glide = (copy: number, k: number, smooth: boolean) => {
    at = { copy, k };
    clearTimeout(gliding);
    rail.style.scrollSnapType = 'none';
    rail.scrollTo({ left: leftOf(cardEl(copy, k)), behavior: smooth && !reduced.matches ? 'smooth' : 'auto' });
    gliding = window.setTimeout(() => { recenter(); rail.style.scrollSnapType = ''; gliding = 0; }, smooth ? 1300 : 80);
  };
  const go = (k: number, how: { copy?: number; dir?: number; instant?: boolean; scroll?: boolean } = {}) => {
    const next = ((k % N) + N) % N;
    let copy = how.copy ?? 1;
    if (how.copy === undefined && how.dir) {
      // siguiente desde la última (o anterior desde la primera): sigue hacia ese lado, en la copia de al lado
      copy = at.copy;
      if (how.dir > 0 && next < cur) copy++;
      if (how.dir < 0 && next > cur) copy--;
      copy = Math.max(0, Math.min(2, copy));
    }
    select(next, how.instant);
    if (how.scroll !== false) glide(copy, next, !how.instant);
  };

  sets.forEach((s, copy) => $$('.tr-card', s).forEach((el, k) => el.addEventListener('click', () => go(k, { copy }))));
  pins.forEach((pin) => pin.addEventListener('click', () => go(meta.findIndex((c) => c.view === pin.dataset.view && c.zone === pin.dataset.zone))));
  $('#tourPrev').addEventListener('click', () => go(cur - 1, { dir: -1 }));
  $('#tourNext').addEventListener('click', () => go(cur + 1, { dir: 1 }));
  rail.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const dir = e.key === 'ArrowRight' ? 1 : -1;
    go(cur + dir, { dir });
    cardEl(1, cur).focus({ preventScroll: true });
  });
  // deslizar la fila (dedo o trackpad) también elige: la tarjeta que queda a la altura del título
  let settle = 0;
  rail.addEventListener('scroll', () => {
    clearTimeout(settle);
    if (gliding) return;
    settle = window.setTimeout(() => {
      const x = rail.scrollLeft + padStart();
      let best = { copy: 1, k: cur }, dist = Infinity;
      sets.forEach((s, copy) => $$('.tr-card', s).forEach((el, n) => {
        const d = Math.abs(el.offsetLeft - x);
        if (d < dist) { dist = d; best = { copy, k: n }; }
      }));
      at = best;
      if (best.k !== cur) select(best.k);
      if (best.copy !== 1) {
        rail.style.scrollSnapType = 'none';
        recenter();
        requestAnimationFrame(() => (rail.style.scrollSnapType = ''));
      }
    }, 150);
  }, { passive: true });
  // la búsqueda llega con el índice del paso (d.act.steps); el cambio de idioma, con la tarjeta y sin animar
  document.addEventListener('tour:go', (e) => {
    const k = meta.findIndex((c) => c.step === (e as CustomEvent<number>).detail);
    if (k >= 0) go(k);
  });
  document.addEventListener('tour:card', (e) => {
    const k = (e as CustomEvent<number>).detail;
    if (k >= 0 && k < N) go(k, { instant: true });
  });
  // el idioma cambió aquí mismo (los textos del dibujo ya son los nuevos): el paso vuelve a empezar con ellos,
  // en el mismo lugar y sin mover la cámara ni la fila
  document.addEventListener('lang:change', () => select(cur, true));
  // otro tamaño de ventana: la cámara y la fila vuelven a su lugar sin animar
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => camera(planos[view], meta[cur].zone, false)).observe(stage);
    let railWidth = 0;
    new ResizeObserver(() => {
      if (rail.clientWidth === railWidth) return;
      railWidth = rail.clientWidth;
      glide(at.copy, at.k, false);
    }).observe(rail);
  }

  planos[view].classList.add('is-on');
  camera(planos[view], '', false);
  glide(1, 0, false);
  select(0, true);
}
