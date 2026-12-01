/* Hyro Visuals — lógica de la web */
(function () {
  'use strict';

  /* ===== Configuración: enlaces a la app (React) que vive en las mismas rutas del sitio ===== */
  const CONFIG = {
    // checkout propio (pide la sesión si falta): cada plan va con su id de Supabase
    checkout: id => '/checkout?plan=' + encodeURIComponent(id),
    auth: { login: '/login', signup: '/register' } // Iniciar sesión y Crear cuenta
  };

  /* ===== Datos reales =====
     src/landing/data.ts (Supabase) los entrega por window.HyroLanding cuando la web arranca:
     setPlans (todos los planes activos de la tabla plans, los que se crean en el panel admin), setReviews (reseñas
     publicadas) y subscribe (newsletter). Estos dos planes son el respaldo mientras llegan (o si no hay conexión):
     mantenerlos iguales a Supabase. El ticket y la lista de planes se arman solos con los que haya. */
  const toPlan = (id, price, keys) => { const [int, dec] = Number(price).toFixed(2).split('.'); return { id, int, dec, keys }; };
  let PLANS = [toPlan('personal', 20, 1), toPlan('equipos', 50, 3)];
  const findPlan = id => PLANS.find(p => p.id === id) || PLANS[0];
  // nombre del plan: los conocidos traducidos; los nuevos del panel, con su nombre tal cual
  const planName = p => (I18N.js('plan') || {})[p.id] || p.id.charAt(0).toUpperCase() + p.id.slice(1);
  const keysText = (n, long) => { const w = I18N.js(long ? 'keyLong' : 'keyShort'); return n + ' ' + w[n === 1 ? 0 : 1]; };
  const planCode = p => (p.id.normalize('NFD').replace(/[^a-z]/gi, '').slice(0, 3) || 'PLN').toUpperCase();
  const api = { setPlans: () => {}, setReviews: () => {}, subscribe: null };
  const sep = () => '.';
  const money = p => (+p.int).toString() + sep() + p.dec;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const t = k => I18N.t(k);
  // Ejecuta una parte de la web sin que su error detenga a las demás (ver "Arranque").
  const safe = (name, fn) => { try { fn(); return true; } catch (err) { console.error('[Hyro] ' + name, err); return false; } };

  /* ---------- Íconos (Hugeicons en línea) ---------- */
  function icons(scope = document) {
    $$('svg[data-icon]', scope).forEach(svg => {
      if (svg.dataset.done) return;
      const d = window.HI && window.HI[svg.dataset.icon];
      if (!d) return;
      svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('aria-hidden', 'true');
      svg.innerHTML = d; svg.dataset.done = '1';
    });
  }
  safe('icons', icons);

  /* ---------- Tema ---------- */
  function readTheme() {
    const cs = getComputedStyle(root), v = n => cs.getPropertyValue(n).trim();
    HV.setTheme({ ink: v('--ink'), red: v('--red'), panel: v('--panel'), dim: v('--ink-3'), key: root.dataset.theme });
    const meta = $('meta[name="theme-color"]'); if (meta) meta.content = v('--bg');
  }
  safe('tema', readTheme);
  $('#themeBtn').addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    // el icono gira al cambiar, como en la barra del login
    const ic = $('#themeBtn .theme-i'); ic.classList.remove('is-swap'); void ic.offsetWidth; ic.classList.add('is-swap');
    try { localStorage.setItem('hyro.theme', root.dataset.theme); } catch (e) {}
    safe('tema', readTheme);
  });

  /* ---------- Idioma ---------- */
  safe('textos', () => I18N.collect());
  const listeners = [];
  const onLang = fn => { listeners.push(fn); };
  document.addEventListener('langchange', () => listeners.forEach(fn => safe('idioma', () => fn(I18N.lang))));
  // menú de idioma pegado al botón (igual que en el login): dos opciones, la activa lleva el check
  safe('idioma', () => {
    const pick = $('#langPick'), btn = $('#langBtn'), pop = $('#langPop');
    const mark = l => $$('.lp-opt', pop).forEach(o => o.setAttribute('aria-checked', String(o.dataset.lang === l)));
    const setOpen = open => {
      btn.setAttribute('aria-expanded', String(open));
      if (open) { mark(I18N.lang); pop.hidden = false; requestAnimationFrame(() => pop.classList.add('is-open')); }
      else { pop.classList.remove('is-open'); pop.hidden = true; }
    };
    btn.addEventListener('click', () => setOpen(pop.hidden));
    $$('.lp-opt', pop).forEach(o => o.addEventListener('click', () => { setOpen(false); if (o.dataset.lang !== I18N.lang) I18N.apply(o.dataset.lang); btn.focus(); }));
    addEventListener('pointerdown', e => { if (!pop.hidden && !pick.contains(e.target)) setOpen(false); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { setOpen(false); btn.focus(); } });
  });
  onLang(l => { $('#langLabel').textContent = l.toUpperCase(); });

  /* ---------- Bucle de animación ----------
     Un error en un cuadro (un navegador que no soporta algo) no puede detener el bucle: se registra, se quita
     esa animación y, si la intro sigue en pantalla, se termina para mostrar la web. */
  const frameHooks = [];
  let frameErr = false;
  function loop(now) {
    try { HV.frame(now); } catch (err) { if (!frameErr) { frameErr = true; console.error('[Hyro] visuales', err); } }
    for (let i = 0; i < frameHooks.length; i++) {
      try { frameHooks[i](now); } catch (err) { console.error('[Hyro] animación', err); frameHooks.splice(i--, 1); endIntro(); }
    }
    requestAnimationFrame(loop);
  }

  /* Quita la intro de golpe y deja la web lista (si la intro falla o no puede correr). */
  function endIntro() {
    const el = $('#intro'); if (el) el.remove();
    root.classList.remove('is-intro'); root.classList.add('is-ready');
    HV.paused = false;
  }

  /* ---------- Intro: onda circular que se expande ---------- */
  function intro() {
    const el = $('#intro');
    if (!root.classList.contains('is-intro') || !el) { root.classList.add('is-ready'); el && el.remove(); return; }
    const cv = $('#introCanvas'), c = cv.getContext('2d'), pct = $('#introPct'), meta = $('.intro-meta', el);
    const cs = getComputedStyle(root), red = cs.getPropertyValue('--red').trim(), bg = cs.getPropertyValue('--intro-bg').trim();
    const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
    const mixC = (a, b, t) => { const x = hexRgb(a), y = hexRgb(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`; };
    const redLight = mixC(red, '#ffffff', .28), redDeep = mixC(red, '#000000', .18);
    let W = 0, H = 0, dpr = 1, pts = [];
    const fract = x => x - Math.floor(x);
    const h1 = n => fract(Math.sin(n * 91.345 + 7.13) * 43758.5453);
    const smooth = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h1(i) * (1 - u) + h1(i + 1) * u; };
    function build() {
      // Silueta de onda: envolvente por frases + detalle suavizado entre vecinos (como la vista general de una pista).
      const step = W < 640 ? 4 : 6, n = Math.ceil(W / step) + 2, raw = [];
      for (let i = 0; i < n; i++) raw.push(h1(i * 1.37));
      pts = raw.map((r, i) => {
        const d = (raw[Math.max(0, i - 1)] + 2 * r + raw[Math.min(n - 1, i + 1)]) / 4;
        const env = .3 + .7 * Math.pow(smooth(i / 34), 1.3) + smooth(i / 8 + 50) * .18;
        return { x: i * step, a: Math.min(1, env * (.3 + .7 * d)), b: .9 + .1 * h1(i * 5.1), ph: h1(i * 7.7) * 6.283 };
      });
    }
    // Resolución moderada: la forma es suave, así que no necesita DPR alto (mucho menos trabajo por cuadro).
    let waveFill = red;
    const size = () => {
      dpr = Math.min(1.25, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); build();
      const g = c.createLinearGradient(0, H * .3, 0, H * .7);
      g.addColorStop(0, redLight); g.addColorStop(.5, red); g.addColorStop(1, redDeep); waveFill = g;
    };
    size(); addEventListener('resize', size);
    const LOAD = 1000, REVEAL = 1000;
    let t0 = 0, revealAt = 0, skip = false;
    HV.paused = true; // los visuales de la web no se dibujan mientras están totalmente cubiertos
    el.addEventListener('click', () => { skip = true; });
    const easeOut = p => 1 - Math.pow(1 - p, 3);
    const easeIn = p => p * p * p;
    const A = HA.S;

    // Traza la silueta de la onda: contorno superior de izquierda a derecha e inferior de regreso.
    function shape(tt, spread, grow, extra) {
      const cy = H / 2, maxA = Math.min(H * .2, 160), t = tt / 1000, mid = W / 2;
      const amp = p => {
        const dist = Math.abs(p.x - mid) / mid, edge = Math.max(0, Math.min(1, (spread - dist) * 6));
        const live = .82 + .18 * Math.sin(t * 8 + p.ph) + A.kick * .16;
        return maxA * p.a * live * edge * grow + extra;
      };
      c.beginPath(); c.moveTo(0, cy);
      for (const p of pts) c.lineTo(p.x, cy - amp(p));
      c.lineTo(W, cy);
      for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; c.lineTo(p.x, cy + amp(p) * p.b); }
      c.closePath();
    }
    let lastPct = '';
    frameHooks.push(function step(now) {
      if (!el.isConnected) return;
      if (!t0) t0 = now; // el reloj arranca en el primer cuadro real, no durante la carga de la página
      const tt = now - t0;
      if (!revealAt && (tt > LOAD || skip)) {
        revealAt = now; el.style.background = 'transparent'; HV.paused = false; pct.textContent = '100';
        root.classList.add('is-ready', 'hl-anim'); // el título entra mientras la onda se abre, sin esperar al final
        setTimeout(() => root.classList.remove('hl-anim'), 1800);
      }
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!revealAt) {
        // 1 · Carga: la onda rellena se dibuja desde el centro hacia los lados.
        const p = Math.min(1, tt / LOAD), e = easeOut(p), txt = String(Math.round(e * 100)).padStart(3, '0');
        if (txt !== lastPct) { pct.textContent = txt; lastPct = txt; }
        c.clearRect(0, 0, W, H);
        shape(tt, Math.min(1.1, e * 1.2), 1, 0); c.fillStyle = waveFill; c.fill();
      } else {
        // 2 · Revelado: la cubierta se vuelve roja y la onda crece como máscara; dentro de su forma aparece la web.
        const p = Math.min(1, (now - revealAt) / REVEAL), e = easeIn(p), k = easeOut(p);
        meta.style.opacity = String(1 - k);
        c.fillStyle = p < .2 ? mixC(bg, red, p / .2) : red; c.fillRect(0, 0, W, H);
        shape(tt, 1.1, 1 + k * 3.2, e * (H / 2 + 60));
        c.globalCompositeOperation = 'destination-out'; c.fill();
        c.globalCompositeOperation = 'source-over';
        if (p >= 1) {
          root.classList.remove('is-intro'); root.classList.add('is-ready');
          removeEventListener('resize', size); el.remove();
          frameHooks.splice(frameHooks.indexOf(step), 1);
        }
      }
    });
  }

  /* ---------- Posición al recargar y enlaces internos sin "#" en la URL ---------- */
  function scrollMemory() {
    const KEY = 'hyro-web-scroll';
    try { history.scrollRestoration = 'manual'; } catch (e) {}
    const navOff = () => (parseFloat(getComputedStyle(root).getPropertyValue('--nav-h')) || 60) + 8;
    const save = () => {
      let id = '', off = 0;
      for (const s of $$('main > section, #footer')) {
        const r = s.getBoundingClientRect();
        if (r.top <= 140 && r.bottom > 140) { id = s.id; off = -r.top; break; }
      }
      try { sessionStorage.setItem(KEY, JSON.stringify({ y: scrollY, id, off, path: location.pathname })); } catch (e) {}
    };
    let timer = 0;
    addEventListener('scroll', () => { clearTimeout(timer); timer = setTimeout(save, 120); }, { passive: true });
    addEventListener('pagehide', save);

    // Al recargar (o volver atrás) se regresa a la misma sección; con un enlace nuevo a #seccion, a esa sección.
    let data = null; try { data = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) {}
    const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    const kind = nav ? nav.type : 'navigate';
    const hashEl = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    const target = () => {
      if ((kind === 'reload' || kind === 'back_forward') && data && data.path === location.pathname) {
        const el = data.id && document.getElementById(data.id);
        return el ? el.getBoundingClientRect().top + scrollY + data.off : data.y;
      }
      if (hashEl) return hashEl.getBoundingClientRect().top + scrollY - navOff();
      return 0;
    };
    let userMoved = false;
    ['wheel', 'touchstart', 'keydown'].forEach(ev => addEventListener(ev, () => { userMoved = true; }, { once: true, passive: true }));
    // behavior 'instant' no existe en Safari antiguo (lanza un error): ahí se usa scrollTo(x, y), que también es inmediato
    const jump = top => { try { scrollTo({ top, behavior: 'instant' }); } catch (e) { scrollTo(0, top); } };
    const apply = () => { if (!userMoved) jump(Math.max(0, Math.round(target()))); };
    apply(); requestAnimationFrame(apply);
    document.fonts && document.fonts.ready.then(() => requestAnimationFrame(apply));
    setTimeout(apply, 400);
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);

    // Los enlaces internos hacen scroll suave sin escribir "#seccion" en la URL (así recargar no salta a otra parte).
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href^="#"]');
      if (!a || a.classList.contains('skip') || e.defaultPrevented) return;
      const id = a.getAttribute('href').slice(1);
      e.preventDefault();
      if (!id) return;
      const el = document.getElementById(id); if (!el) return;
      scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - (id === 'inicio' ? 0 : navOff())), behavior: reduce ? 'auto' : 'smooth' });
    });
  }

  /* ---------- Navegación ---------- */
  function nav() {
    const navEl = $('#nav'), btn = $('#menuBtn');
    const onScroll = () => navEl.classList.toggle('is-scrolled', scrollY > 40);
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
    const close = () => { navEl.classList.remove('is-open'); btn.setAttribute('aria-expanded', 'false'); };
    btn.addEventListener('click', () => {
      const open = !navEl.classList.contains('is-open');
      navEl.classList.toggle('is-open', open); btn.setAttribute('aria-expanded', String(open));
    });
    $$('#mobileMenu a').forEach(a => a.addEventListener('click', close));
    addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    const links = $$('.nav-links a');
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      links.forEach(a => a.classList.toggle('is-active', a.getAttribute('href') === '#' + e.target.id));
    }), { rootMargin: '-45% 0px -50% 0px' });
    ['inicio', 'funciones', 'accion', 'resenas', 'preguntas', 'comprar'].forEach(id => { const s = document.getElementById(id); s && io.observe(s); });
  }

  /* ---------- Hero: combinaciones de gráficas reales del programa ---------- */
  // Cuadrícula de dos filas que se turna entre las combinaciones de hero-combos.js. Cada gráfica es la del programa,
  // grabada con la canción de referencia (tools/visual-capture). Cada combinación es UN video con todas sus gráficas.
  // En Cuadrícula ese video se ve tal cual, llenando el marco, y los recuadros son marcos transparentes encima (sin
  // copiar nada cuadro a cuadro: en Chrome copiar video a un canvas puede ser muy lento). En Franja e Individual, donde
  // las gráficas cambian de lugar, cada recuadro dibuja su pedazo en un canvas. Cada combinación dura 2 compases y
  // sigue la canción donde la dejó la anterior. Al cambiar,
  // las gráficas que se repiten se transforman hacia su nuevo lugar y las demás se disuelven. Modos (control debajo):
  // Cuadrícula, Franja (las mismas gráficas a la par en una fila) e Individual (separadas como tarjetas); los tres usan
  // las mismas grabaciones, solo las reacomodan sin cambiar la proporción de ninguna.
  function hero() {
    const stage = $('#stage'), screen = $('#stageScreen');
    if (!stage || !screen) return;
    import('/landing/js/hero-combos.js?v=9')
      .then(combos => safe('gráficas del inicio', () => heroGrid(stage, screen, combos)))
      .catch(err => console.warn('[Hyro] gráficas del inicio', err));
  }

  function heroGrid(stage, screen, { COMBOS, STAGE, BARS, slots, FIRST = 0, comboVideo }) {
    const BEAT = 60 / 95, LEN = BARS * 4 * BEAT, FADE = .9;
    const webm = !!document.createElement('video').canPlayType('video/webm; codecs="vp9"');
    const visTheme = () => (root.dataset.theme === 'light' ? 'light' : 'dark');
    const now = () => performance.now() / 1000;
    const play = v => { const p = v.play(); p && p.catch(() => {}); };

    // Cada combinación se arma una sola vez por tema (se piden la que se ve y la siguiente): su video, escondido, y un
    // canvas por gráfica
    const sets = {};
    function build(i, theme) {
      const key = theme + ':' + i;
      if (sets[key]) return sets[key];
      const video = document.createElement('video');
      video.className = 'combo-src';
      video.muted = true; video.playsInline = true; video.preload = 'auto';
      ['muted', 'playsinline'].forEach(a => video.setAttribute(a, ''));
      video.setAttribute('aria-hidden', 'true');
      video.src = comboVideo(i, theme, webm);
      screen.appendChild(video);
      const tiles = slots(i).map(s => {
        const el = document.createElement('div');
        el.className = 'tile' + (s.end ? ' is-end' : '') + (s.bottom ? ' is-bottom' : '');
        el.dataset.theme = theme;
        const cv = document.createElement('canvas');
        const name = document.createElement('span');
        name.className = 'tile-name mono'; name.dataset.name = s.module; name.textContent = I18N.heroName(s.module);
        el.append(cv, name);
        screen.appendChild(el);
        return { el, slot: s, cv, ctx: cv.getContext('2d') };
      });
      const set = sets[key] = { i, theme, tiles, video, done: false, drawn: -1 };
      arrange(set, false);
      set.ready = new Promise(ok => {
        video.addEventListener('loadeddata', () => ok(true), { once: true });
        video.addEventListener('error', () => { console.warn('[Hyro] video del inicio', video.src, video.error); ok(false); }, { once: true });
      }).then(() => { set.done = true; draw(set, true); return set; });
      // al mover el video (al entrar, al volver a empezar, sin movimiento) se vuelve a dibujar ese cuadro
      video.addEventListener('seeked', () => draw(set, true));
      return set;
    }
    onLang(() => $$('.tile-name', screen).forEach(n => { n.textContent = I18N.heroName(n.dataset.name); }));

    // Cada recuadro dibuja su pedazo del video, solo cuando hay un cuadro nuevo (o cambió de tamaño)
    function draw(set, force = false) {
      const v = set.video;
      if (mode === 'grid' && !moving) return; // en Cuadrícula se ve el video mismo
      if (v.readyState < 2 || !v.videoWidth) return;
      if (!force && !set.dirty && v.currentTime === set.drawn) return;
      set.drawn = v.currentTime; set.dirty = false;
      const kx = v.videoWidth / STAGE.w, ky = v.videoHeight / STAGE.h, dpr = Math.min(devicePixelRatio || 1, 2);
      for (const t of set.tiles) {
        const cw = t.el.clientWidth, ch = t.el.clientHeight;
        if (cw < 2 || ch < 2) continue;
        const w = Math.round(cw * dpr), h = Math.round(ch * dpr), s = t.slot;
        if (t.cv.width !== w || t.cv.height !== h) { t.cv.width = w; t.cv.height = h; }
        t.ctx.drawImage(v, s.x * kx, s.y * ky, s.w * kx, s.h * ky, 0, 0, w, h);
      }
    }
    function startVideos(set, t0) {
      const v = set.video;
      try { v.currentTime = Math.max(0, reduce ? 1.2 : now() - t0); } catch (e) { /* aún sin datos */ }
      if (reduce) v.pause(); else play(v);
    }

    // Lugares de una combinación en cada modo, en unidades de STAGE (1240 de ancho). Ninguna gráfica cambia su
    // proporción: Franja las pone a la par en una fila y Individual las separa como tarjetas del mismo alto.
    let mode = 'grid';
    const ratio = s => s.w / s.h;
    function layoutOf(set, m = mode) {
      const ss = set.tiles.map(t => t.slot);
      if (m === 'strip') {
        const h = STAGE.w / ss.reduce((a, s) => a + ratio(s), 0);
        let x = 0;
        return { h, list: ss.map((s, i) => { const last = i === ss.length - 1, w = last ? STAGE.w - x : ratio(s) * h, r = { x, y: 0, w, h, end: last, bottom: true }; x += w; return r; }) };
      }
      if (m === 'single') {
        const rows = [];
        ss.forEach((s, i) => { let row = rows.find(r => r.y === s.y); if (!row) rows.push(row = { y: s.y, items: [] }); row.items.push(i); });
        const gap = 18, pad = 30, AW = STAGE.w - pad * 2, AH = STAGE.h - pad * 2;
        let h = (AH - gap * (rows.length - 1)) / rows.length;
        rows.forEach(r => { h = Math.min(h, (AW - gap * (r.items.length - 1)) / r.items.reduce((a, i) => a + ratio(ss[i]), 0)); });
        const list = [], top = (STAGE.h - (h * rows.length + gap * (rows.length - 1))) / 2;
        rows.forEach((r, ri) => {
          const width = r.items.reduce((a, i) => a + ratio(ss[i]) * h, 0) + gap * (r.items.length - 1);
          let x = (STAGE.w - width) / 2;
          r.items.forEach(i => { const w = ratio(ss[i]) * h; list[i] = { x, y: top + ri * (h + gap), w, h }; x += w + gap; });
        });
        return { h: STAGE.h, list };
      }
      return { h: STAGE.h, list: ss };
    }
    // Lo lleva a su lugar en píxeles (con animación si animate) y ajusta el alto del recuadro
    // Cada gráfica pasa de una vez a su lugar y tamaño finales, y solo se anima un transform (mover y escalar desde
    // donde estaba). Así el cambio de modo no recalcula la página ni vuelve a crear los canvas en cada cuadro.
    function arrange(set, animate = true) {
      const k = screen.clientWidth / STAGE.w, { list } = layoutOf(set);
      // primero se lee dónde está cada una, después se escribe todo (una sola vez recalcula la página)
      const moves = set.tiles.map((t, i) => {
        const r = list[i], el = t.el, from = animate && el.classList.contains('is-on') ? rectOf(el) : null;
        return { el, r, from, to: { x: r.x * k, y: r.y * k, w: r.w * k, h: r.h * k }, i };
      });
      moves.forEach(({ el, r, from, to }) => {
        el.style.transition = 'none';
        Object.assign(el.style, { left: to.x + 'px', top: to.y + 'px', width: to.w + 'px', height: to.h + 'px' });
        el.classList.toggle('is-end', !!r.end);
        el.classList.toggle('is-bottom', !!r.bottom);
        el.style.transform = from && from.w && from.h ? place(to, from) : '';
      });
      set.dirty = true;
      void screen.offsetWidth;
      moves.forEach(({ el, from, i }) => {
        el.style.transition = '';
        if (from && from.w && from.h) { el.style.transitionDelay = (i * .035) + 's'; el.style.transform = ''; }
      });
    }
    const fitScreen = (set, animate = true) => {
      if (!animate) screen.style.transition = 'none';
      screen.style.height = layoutOf(set).h * screen.clientWidth / STAGE.w + 'px';
      if (!animate) { void screen.offsetWidth; screen.style.transition = ''; }
    };
    // Lleva un elemento de su lugar (a) a parecer que está en otro (b): para transformar las que se repiten
    function place(a, b) {
      return `translate(${b.x - a.x}px, ${b.y - a.y}px) scale(${b.w / a.w}, ${b.h / a.h})`;
    }
    const rectOf = el => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });

    let cur = null, curT0 = 0, prev = null, prevT0 = 0, prevTimer = 0;
    function swap(next, t0, first = false) {
      // la que sale sigue su canción con el reloj que tenía
      const old = cur, oldT0 = curT0;
      cur = next; curT0 = t0;
      stage.dataset.vis = next.theme;
      startVideos(next, t0);
      next.video.classList.add('is-on');
      arrange(next, false);
      fitScreen(next, !first);
      // pares: la misma gráfica en la combinación que sale y en la que entra
      const pairs = new Map(), left = old && old !== next ? [...old.tiles] : [];
      next.tiles.forEach(t => {
        const k = left.findIndex(o => o.slot.module === t.slot.module);
        if (k >= 0) pairs.set(t, left.splice(k, 1)[0]);
      });
      next.tiles.forEach((t, i) => {
        const el = t.el, o = pairs.get(t);
        el.classList.remove('is-out', 'is-on');
        el.style.transition = 'none';
        el.style.zIndex = 2;
        el.style.transform = o ? place(rectOf(el), rectOf(o.el)) : '';
        void el.offsetWidth;
        el.style.transition = '';
        // la primera vez entran una por una a semicorcheas; después todas juntas, con un leve escalonado
        el.style.transitionDelay = (first ? i * BEAT / 4 : o ? 0 : i * .05) + 's';
        el.style.transform = '';
        el.classList.add('is-on');
      });
      if (!old || old === next) return;
      if (prev && prev !== next) { prev.tiles.forEach(o => { o.el.classList.remove('is-out'); o.el.style.transform = ''; }); prev.video.pause(); prev.video.classList.remove('is-on'); }
      prev = old; prevT0 = oldT0;
      old.video.classList.remove('is-on'); // se desvanece mientras entra la nueva
      old.tiles.forEach(o => {
        const partner = [...pairs].find(([, p]) => p === o);
        o.el.style.zIndex = 1;
        o.el.style.transitionDelay = '0s';
        o.el.style.transform = partner ? place(rectOf(o.el), rectOf(partner[0].el)) : '';
        o.el.classList.remove('is-on');
        o.el.classList.add('is-out');
      });
      clearTimeout(prevTimer);
      prevTimer = setTimeout(() => {
        if (prev !== old) return;
        old.tiles.forEach(o => { o.el.classList.remove('is-out'); o.el.style.transform = ''; });
        old.video.pause();
        prev = null;
      }, (FADE + .5) * 1000);
    }
    const nextOf = set => build((set.i + 1) % COMBOS.length, visTheme());
    let visible = true, pausedAt = 0, lastPaint = 0;
    function tick() {
      requestAnimationFrame(tick);
      if (!cur || !visible || document.hidden || HV.paused) return;
      const t = now();
      if (!reduce && t - curT0 >= LEN) {
        const next = nextOf(cur);
        if (next.done) { swap(next, curT0 + LEN); nextOf(next); }
        else { curT0 += LEN; startVideos(cur, curT0); } // vuelve a empezar mientras llega la siguiente
      }
      // las grabaciones se redibujan a 30 cuadros por segundo: la mitad de trabajo y casi igual a la vista
      // (los videos y las transiciones de CSS siguen a la velocidad de la pantalla)
      if (t - lastPaint < 1 / 30 - .004) return;
      lastPaint = t;
      draw(cur);
      if (prev) draw(prev);
    }

    // Pausa de verdad cuando no se ve: al volver sigue donde quedó
    const pause = () => { if (pausedAt) return; pausedAt = now(); [cur, prev].forEach(s => s && s.video.pause()); };
    const resume = () => {
      if (!pausedAt) return;
      const gap = now() - pausedAt; pausedAt = 0;
      curT0 += gap; prevT0 += gap;
      if (cur) startVideos(cur, curT0);
      if (prev) startVideos(prev, prevT0);
    };
    const sync = () => (visible && !document.hidden ? resume() : pause());
    new IntersectionObserver(es => { visible = es[0].isIntersecting; sync(); }).observe(stage);
    document.addEventListener('visibilitychange', sync);

    // El otro tema de la combinación en pantalla se prepara antes de que se pida, para que el cambio de tema sea
    // inmediato: al acercarse al botón de tema y, una vez, cuando la página ya está tranquila (no con «ahorro de datos»)
    const otherTheme = () => (visTheme() === 'light' ? 'dark' : 'light');
    const prepareOther = () => { if (cur) build(cur.i, otherTheme()); };
    const themeBtn = $('#themeBtn');
    if (themeBtn) ['pointerenter', 'touchstart', 'focus'].forEach(ev => themeBtn.addEventListener(ev, prepareOther, { passive: true }));
    const saveData = !!(navigator.connection && navigator.connection.saveData);
    const idle = window.requestIdleCallback || (fn => setTimeout(fn, 1));
    // Al cambiar de tema, la misma combinación del otro tema se disuelve encima cuando llega (sigue la canción)
    new MutationObserver(() => {
      if (!cur) return;
      const th = visTheme(), same = build(cur.i, th);
      nextOf(same);
      same.ready.then(() => { if (cur && cur.i === same.i && cur.theme !== th && visTheme() === th) swap(same, curT0); });
    }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

    // Control de modos: las gráficas se mueven a su nuevo lugar y siguen turnándose
    const seg = $('#stageSeg'), thumb = null; // la barra marca el modo con el color del texto, sin pastilla que se mueva
    const moveThumb = () => {
      const on = seg && $('button[aria-selected="true"]', seg);
      if (on && thumb) { thumb.style.left = on.offsetLeft + 'px'; thumb.style.width = on.offsetWidth + 'px'; }
    };
    // Mientras las gráficas se acomodan, cada recuadro dibuja su pedazo; al quedar en Cuadrícula se vuelve a ver el
    // video entero (mismo cuadro, sin salto) y se deja de copiar
    let moving = false, movingTimer = 0;
    function setMode(m) {
      mode = m;
      clearTimeout(movingTimer);
      moving = true;
      stage.classList.add('is-moving');
      stage.dataset.mode = m;
      if (seg) $$('button', seg).forEach(b => b.setAttribute('aria-selected', String(b.dataset.mode === m)));
      moveThumb();
      [cur, prev].forEach(s => s && arrange(s));
      if (cur) { draw(cur, true); fitScreen(cur); }
      movingTimer = setTimeout(() => {
        stage.classList.add('is-still');
        moving = false;
        stage.classList.remove('is-moving');
        void stage.offsetWidth;
        stage.classList.remove('is-still');
      }, 1300);
    }
    if (seg) {
      $$('button', seg).forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
      onLang(() => requestAnimationFrame(moveThumb));
      moveThumb();
    }
    stage.dataset.mode = mode;
    // al cambiar el ancho se reacomoda sin animación (solo cuenta el ancho: el alto lo cambia el modo)
    let lastW = 0;
    new ResizeObserver(() => {
      const w = screen.clientWidth;
      if (!w || w === lastW) return;
      lastW = w;
      Object.values(sets).forEach(s => arrange(s, false));
      if (cur) fitScreen(cur, false);
      moveThumb();
    }).observe(stage);

    // Entrada: cuando terminó la intro y llegó la primera combinación
    const first = build(FIRST, visTheme());
    nextOf(first);
    const whenReady = fn => {
      if (root.classList.contains('is-ready')) return fn();
      const mo = new MutationObserver(() => { if (root.classList.contains('is-ready')) { mo.disconnect(); fn(); } });
      mo.observe(root, { attributes: true, attributeFilter: ['class'] });
    };
    first.ready.then(() => whenReady(() => {
      swap(first, now(), true); requestAnimationFrame(tick);
      if (!saveData) setTimeout(() => idle(prepareOther, { timeout: 3000 }), 4000);
    }));
  }

  /* ---------- Funciones ---------- */
  function features() {
    // 01 · 30+ espectros: las 10 mejores gráficas del inicio, tomadas de los mismos videos de sus combinaciones, una a la
    // vez y llenando la tarjeta. Se ve el video mismo, agrandado y corrido con CSS para que solo asome esa gráfica (sin
    // copiarlo a un canvas). Pasan solas mientras se ve la tarjeta (clic: la siguiente); se piden al acercarse y siguen el
    // tema. Debajo corren los nombres de las 40 del programa (js/gallery.js) y el enlace lleva a Gráficas.
    const SPEC = ['dna', 'membrane', 'synapse', 'particles', 'pixelorb', 'threads', 'prism', 'phasecore', 'rgbwaves', 'ephemeris'];
    const SPEC_STEP = 4000;
    const specBox = $('#specScreen'), name = $('#specName'), track = $('#marquee');
    const specVid = document.createElement('video');
    specVid.className = 'spec-video';
    specVid.muted = true; specVid.loop = true; specVid.playsInline = true; specVid.preload = 'auto';
    ['muted', 'loop', 'playsinline'].forEach(a => specVid.setAttribute(a, ''));
    specVid.setAttribute('aria-hidden', 'true');
    specBox.append(specVid);
    let si = 0, specTimer = 0, specVisible = false, specNear = false, specToken = 0, specSlot = null, specLib = null;
    const specWebm = !!specVid.canPlayType('video/webm; codecs="vp9"');
    const specTheme = () => (root.dataset.theme === 'light' ? 'light' : 'dark');
    const specLoad = () => (specLib = specLib || import('/landing/js/hero-combos.js?v=9'));
    const playSpec = () => { if (specSlot && specVisible && !reduce && !document.hidden) { const p = specVid.play(); if (p) p.catch(() => {}); } else specVid.pause(); };
    // Agranda el video y lo corre para que el lugar de la gráfica llene la tarjeta (centrado; lo que sobra queda fuera)
    function specFit() {
      if (!specSlot) return;
      const s = specSlot, w = specBox.clientWidth, h = specBox.clientHeight;
      if (w < 2 || h < 2) return;
      const k = Math.max(w / s.w, h / s.h);
      Object.assign(specVid.style, {
        width: s.W * k + 'px', height: s.H * k + 'px',
        left: (w - s.w * k) / 2 - s.x * k + 'px', top: (h - s.h * k) / 2 - s.y * k + 'px'
      });
    }
    new ResizeObserver(specFit).observe(specBox);
    // La gráfica en pantalla: su combinación (el video, si cambia) y su lugar en él
    async function specMedia() {
      if (!specNear) return;
      const t = ++specToken;
      const combos = await specLoad();
      const found = combos.findSlot(SPEC[si]);
      if (t !== specToken || !found) return;
      const src = combos.comboVideo(found.index, specTheme(), specWebm);
      if (specVid.dataset.src !== src) {
        specVid.dataset.src = src; specVid.src = src;
        await new Promise(ok => { specVid.addEventListener('loadeddata', ok, { once: true }); specVid.addEventListener('error', ok, { once: true }); });
        if (t !== specToken) return;
        if (reduce) { try { specVid.currentTime = 1.2; } catch (e) {} }
      }
      specSlot = { ...found.slot, W: combos.STAGE.w, H: combos.STAGE.h };
      specFit();
      specVid.classList.add('is-on');
      playSpec();
    }
    function buildMarquee() {
      import('/landing/js/gallery.js?v=3').then(({ GRAPHS }) => {
        const items = GRAPHS.map(g => `<span data-id="${g[0]}">${I18N.lang === 'en' ? g[3] : g[2]}</span>`).join('');
        track.innerHTML = items + items;
        $$('span', track).forEach(s => s.classList.toggle('is-on', s.dataset.id === SPEC[si]));
      }).catch(() => {});
    }
    function showSpec(i) {
      si = (i + SPEC.length) % SPEC.length;
      const id = SPEC[si];
      name.textContent = I18N.heroName(id);
      $$('span', track).forEach(s => s.classList.toggle('is-on', s.dataset.id === id));
      specMedia();
    }
    function restartSpec() { clearInterval(specTimer); if (!reduce) specTimer = setInterval(() => { if (specVisible && !document.hidden) showSpec(si + 1); }, SPEC_STEP); }
    $('#specDemo').addEventListener('click', () => { showSpec(si + 1); restartSpec(); });
    new IntersectionObserver(es => { specVisible = es[0].isIntersecting; playSpec(); }).observe($('#specDemo'));
    new IntersectionObserver(es => { if (es[0].isIntersecting && !specNear) { specNear = true; specMedia(); } }, { rootMargin: '500px 0px' }).observe($('#specDemo'));
    document.addEventListener('visibilitychange', playSpec);
    new MutationObserver(specMedia).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    buildMarquee(); showSpec(0); restartSpec();
    onLang(() => { buildMarquee(); showSpec(si); });

    // 02 · Se adapta
    const adapt = $('#adapt'), tag = $('#adaptTag');
    let adVisible = false;
    new IntersectionObserver(es => { adVisible = es[0].isIntersecting; }).observe(adapt);
    const toggleFit = () => { const fit = !adapt.classList.contains('is-fit'); adapt.classList.toggle('is-fit', fit); tag.classList.toggle('is-on', fit); };
    if (reduce) toggleFit(); else setInterval(() => { if (adVisible && !document.hidden) toggleFit(); }, 2600);
    setTimeout(() => { if (!adapt.classList.contains('is-fit')) toggleFit(); }, 900);

    // 03 · Personalizable
    const combos = [
      { style: 'brutal', theme: 'brutal', pal: 'original', accent: null, sw: 'var(--red)' },
      { style: 'vintage', theme: 'vintage', pal: 'ember', accent: '#b4532f', sw: '#ffa47c' },
      { style: 'cosmos', theme: 'cosmos', pal: 'violet', accent: '#a49bff', sw: '#c9b6ff' },
      { style: 'blueprint', theme: 'blueprint', pal: 'ice', accent: '#62dbef', sw: '#62dbef' },
      { style: 'arcade', theme: 'arcade', pal: 'rose', accent: '#ff7fb0', sw: '#f8b4c7' },
      { style: 'crt', theme: 'crt', pal: 'mint', accent: '#80e09a', sw: '#b5f3cc' }
    ];
    const cA = HV.create($('#customCanvas'), 'spectrum'), cB = HV.create($('#customCanvas2'), 'orbit');
    const chips = $('#customChips'), sws = $('#customSwatches'), ctag = $('#customTag');
    let ci = 0, cVisible = false, cPaused = 0;
    function buildChips() {
      chips.innerHTML = combos.map((c, i) => `<button type="button" class="chip" data-i="${i}">${I18N.themeName(c.theme)}</button>`).join('');
      sws.innerHTML = combos.map((c, i) => `<span class="sw" style="--c:${c.sw}" data-i="${i}" title="${I18N.paletteName(c.pal)}"></span>`).join('');
      $$('button', chips).forEach(b => b.addEventListener('click', () => { setCombo(+b.dataset.i); cPaused = performance.now() + 9000; }));
    }
    function setCombo(i) {
      ci = (i + combos.length) % combos.length; const c = combos[ci];
      [cA, cB].forEach(inst => { inst.opts.style = c.style; inst.opts.accent = c.accent; if (inst.st) inst.st = {}; });
      $$('.chip', chips).forEach(b => b.classList.toggle('on', +b.dataset.i === ci));
      $$('.sw', sws).forEach(s => s.classList.toggle('on', +s.dataset.i === ci));
      ctag.textContent = I18N.themeName(c.theme) + ' · ' + I18N.paletteName(c.pal);
    }
    new IntersectionObserver(es => { cVisible = es[0].isIntersecting; }).observe(chips);
    buildChips(); setCombo(0);
    if (!reduce) setInterval(() => { if (cVisible && !document.hidden && performance.now() > cPaused) setCombo(ci + 1); }, 1900);
    onLang(() => { buildChips(); setCombo(ci); });

    // 04 · Windows y Mac
    $$('.demo-os canvas[data-vis]').forEach(cv => HV.create(cv, cv.dataset.vis));
  }

  /* ---------- Míralo en acción (recorrido por la app) ---------- */
  function tour() {
    const tourEl = $('#tour'), view = $('#tourView'), mk = $('#mk'), strip = $('#mkStrip');
    const cursor = $('#mkCursor'), focus = $('#mkFocus'), dd = $('#mkDD'), hots = $('#mkHots');
    const cardsEl = $('#tourCards');
    const WEIGHTS = { spectrum: 2.4, phase: 1, dynamics: 1.5, pixels: 1, particles: 1, spectrogram: 1.6, mascot: 1, mesh: 1, orbit: 1 };
    const DEFAULT = ['spectrum', 'phase', 'dynamics', 'pixels', 'particles', 'spectrogram', 'mascot', 'mesh'];
    const FULL = [0, 0, 1600, 900];
    let order = DEFAULT.slice();
    const cells = {};

    /* Construcción del mock */
    function ensureCell(id) {
      if (cells[id]) return cells[id];
      const el = document.createElement('div'); el.className = 'mk-cell'; el.dataset.id = id;
      const cv = document.createElement('canvas'); el.appendChild(cv); strip.appendChild(el);
      cells[id] = { el, inst: HV.create(cv, id, { zoomAware: true }) };
      return cells[id];
    }
    function stripLefts(list) {
      const total = list.reduce((a, id) => a + WEIGHTS[id], 0); let x = 0; const out = {};
      list.forEach(id => { const w = 1600 * WEIGHTS[id] / total; out[id] = [x, w]; x += w; });
      return out;
    }
    function layoutStrip() {
      const pos = stripLefts(order);
      Object.keys(cells).forEach(id => { if (!pos[id]) cells[id].el.style.display = 'none'; });
      order.forEach(id => { const c = ensureCell(id); c.el.style.display = ''; c.el.style.left = pos[id][0] + 'px'; c.el.style.width = pos[id][1] + 'px'; });
    }
    DEFAULT.concat('orbit').forEach(ensureCell);
    layoutStrip();

    const themeChips = $('#mkThemeChips'), palChips = $('#mkPaletteChips'), list = $('#mkList');
    function buildPanel() {
      themeChips.innerHTML = I18N.THEMES.map(th => `<span class="mk-chip${th[0] === 'brutal' ? ' on' : ''}" data-id="${th[0]}">${I18N.themeName(th[0])}</span>`).join('');
      palChips.innerHTML = I18N.PALETTES.map(p => `<span class="mk-chip${p[0] === 'original' ? ' on' : ''}" data-id="${p[0]}">${I18N.paletteName(p[0])}</span>`).join('');
      list.innerHTML = I18N.MODULES.map(m => `<span class="mk-item${DEFAULT.includes(m[0]) ? ' on' : ''}" data-id="${m[0]}"><span class="mk-cb"><svg data-icon="tick"></svg></span><span>${I18N.moduleName(m[0])}</span><span class="mk-arr">↑↓</span></span>`).join('');
      icons(list);
    }
    buildPanel();

    /* Utilidades de posición, cámara y cursor */
    function box(el) { let x = 0, y = 0, e = el; while (e && e !== mk) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; } return [x, y, el.offsetWidth, el.offsetHeight]; }
    function union(...rs) { const x = Math.min(...rs.map(r => r[0])), y = Math.min(...rs.map(r => r[1])); return [x, y, Math.max(...rs.map(r => r[0] + r[2])) - x, Math.max(...rs.map(r => r[1] + r[3])) - y]; }
    let curCam = FULL;
    function cam(rect, focusRect) {
      curCam = rect;
      let [x, y, w, h] = rect;
      const vw = view.clientWidth, vh = view.clientHeight, mobile = vw < 640;
      const pad = mobile ? 8 : 34, s = Math.min((vw - pad * 2) / w, (vh - pad * 2) / h, mobile ? 1 : 1.6);
      let tx = vw / 2 - (x + w / 2) * s, ty = vh / 2 - (y + h / 2) * s;
      const WW = 1600 * s, WH = 900 * s, sx = vw * .18, sy = vh * .22;
      tx = WW > vw ? clamp(tx, vw - WW - sx, sx) : (vw - WW) / 2;
      ty = WH > vh ? clamp(ty, vh - WH - sy, sy) : (vh - WH) / 2;
      mk.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    }
    function hl(rect) {
      if (!rect) { focus.classList.remove('is-on'); return; }
      const p = 6; focus.style.left = (rect[0] - p) + 'px'; focus.style.top = (rect[1] - p) + 'px';
      focus.style.width = (rect[2] + p * 2) + 'px'; focus.style.height = (rect[3] + p * 2) + 'px'; focus.classList.add('is-on');
      // La cámara siempre encuadra el área resaltada completa (nunca queda cortada en la vista).
      const m = 12, need = [Math.max(0, rect[0] - m), Math.max(0, rect[1] - m), rect[2] + m * 2, rect[3] + m * 2];
      const [cx, cy, cw, ch] = curCam;
      if (need[0] < cx || need[1] < cy || need[0] + need[2] > cx + cw || need[1] + need[3] > cy + ch) cam(union(curCam, need));
    }
    let run = 0; const ABORT = {};
    const wait = ms => new Promise((res, rej) => { const id = run; setTimeout(() => (id === run ? res() : rej(ABORT)), ms); });
    let cur = { x: 820, y: 620 };
    function place(x, y, dur) { cursor.style.setProperty('--cd', dur + 'ms'); cursor.style.transform = `translate(${x - 5.4}px, ${y - 3.3}px)`; cur = { x, y }; }
    async function moveTo(x, y, dur) { dur = dur ?? clamp(Math.hypot(x - cur.x, y - cur.y) * .9, 380, 1000); place(x, y, dur); await wait(dur); }
    async function moveToEl(el, ox = .5, oy = .55, dur) { const [x, y, w, h] = box(el); await moveTo(x + w * ox, y + h * oy, dur); }
    async function click(el) {
      cursor.classList.add('is-down'); el && el.classList.add('is-press'); await wait(110);
      cursor.classList.remove('is-down', 'is-click'); el && el.classList.remove('is-press'); void cursor.offsetWidth; cursor.classList.add('is-click');
      await wait(170);
    }

    /* Estado del mock */
    const chipOf = (wrap, id) => $(`.mk-chip[data-id="${id}"]`, wrap);
    function setStyle(id) {
      $$('.mk-chip', themeChips).forEach(c => c.classList.toggle('on', c.dataset.id === id));
      const style = ['vintage', 'cosmos', 'blueprint', 'crt', 'arcade'].includes(id) ? id : 'brutal';
      Object.values(cells).forEach(c => { c.inst.opts.style = style; });
    }
    function setPalette(id) {
      $$('.mk-chip', palChips).forEach(c => c.classList.toggle('on', c.dataset.id === id));
      const p = I18N.PALETTES.find(x => x[0] === id), col = p && p[3];
      Object.values(cells).forEach(c => { c.inst.opts.accent = col; });
      $('#mkSw1').style.background = col || ''; $('#mkHex1').textContent = col || getComputedStyle(root).getPropertyValue('--red').trim();
    }
    function setSource(src) {
      $$('.mk-dd-i', dd).forEach(i => i.classList.toggle('is-sel', i.dataset.src === src));
      $('#mkStatusTxt').textContent = src ? t('mk.src1') : t('mk.nosrc');
      $('#mkStatus').style.opacity = src ? '1' : '.55';
    }
    let sourceState = 'system';
    function setGain(g) { Object.values(cells).forEach(c => { c.inst.opts.gain = g; }); }
    function setSens(pct, label) { const sl = $('#mkSens'); $('b', sl).style.width = pct + '%'; $('i', sl).style.left = pct + '%'; $('#mkSensVal').textContent = label; }
    function resetMock() {
      Object.values(cells).forEach(c => { c.el.style.transition = 'none'; c.el.classList.remove('is-drag', 'is-new'); c.el.style.transform = ''; });
      order = DEFAULT.slice(); layoutStrip();
      void strip.offsetWidth;
      Object.values(cells).forEach(c => { c.el.style.transition = ''; });
      mk.classList.remove('is-hover');
      $$('.is-hot, .is-open, .is-hover, .is-press, .is-flash', mk).forEach(e => e.classList.remove('is-hot', 'is-open', 'is-hover', 'is-press', 'is-flash'));
      dd.classList.remove('is-open');
      setStyle('brutal'); setPalette('original'); setGain(1);
      const sl = $('#mkSens'); $$('b, i', sl).forEach(e => { e.style.transition = 'none'; }); setSens(58, '+4.0 dB'); void sl.offsetWidth; $$('b, i', sl).forEach(e => { e.style.transition = ''; });
      $$('.mk-item', list).forEach(i => i.classList.toggle('on', DEFAULT.includes(i.dataset.id)));
      const np = $('#mkNewPreset'); np.hidden = true; np.classList.remove('is-new');
      $('#mkToast').classList.remove('is-show');
      sourceState = 'system'; setSource('system');
      cursor.classList.remove('is-down', 'is-click');
    }

    /* Guiones de cada paso */
    const SCRIPTS = {
      async overview() {
        cam(FULL); hl(null);
        await moveTo(1120, 560, 900); await wait(300);
        await moveTo(620, 110, 1000); mk.classList.add('is-hover'); await wait(900);
        mk.classList.remove('is-hover'); await moveTo(900, 470, 900);
      },
      async strip() {
        cam([640, 0, 960, 196], [1200, 0, 400, 180]); hl(box(strip));
        await moveTo(820, 120, 900); mk.classList.add('is-hover'); await wait(650);
        const cz = $('#mkCustomize'); await moveToEl(cz); cz.classList.add('is-hot'); await wait(250); await click(cz); await wait(900);
      },
      async reorder() {
        const from = 'mascot', toIndex = 3, src = cells[from].el;
        const next = order.filter(id => id !== from); next.splice(toIndex, 0, from);
        const before = box(src), after = stripLefts(next)[from], dx = after[0] - before[0];
        cam([after[0] - 60, 0, before[0] + before[2] - after[0] + 120, 196], [after[0], 0, before[0] + before[2] - after[0], 180]);
        hl(box(strip));
        await moveTo(before[0] + before[2] / 2, 96, 900);
        cursor.classList.add('is-down'); src.classList.add('is-drag'); await wait(180);
        src.style.transform = `translate(${dx}px, -8px)`; place(before[0] + before[2] / 2 + dx, 88, 900); await wait(950);
        src.style.transition = 'none'; src.style.left = after[0] + 'px'; src.style.transform = 'translate(0, -8px)';
        order = next; layoutStrip(); void src.offsetWidth; src.style.transition = '';
        src.classList.remove('is-drag'); src.style.transform = ''; cursor.classList.remove('is-down');
        await wait(900);
      },
      async source() {
        const btn = $('#mkSource');
        setSource(null); sourceState = null;
        cam(union([0, 180, 760, 56], box(dd)), box(btn)); hl(box(btn));
        await moveToEl(btn); await click(btn); btn.classList.add('is-open'); dd.classList.add('is-open');
        await wait(450);
        const items = $$('.mk-dd-i', dd), pick = items[0];
        for (const it of [items[1], items[2], pick]) { items.forEach(i => i.classList.remove('is-hover')); await moveToEl(it, .32, .55, 420); it.classList.add('is-hover'); await wait(220); }
        hl(box(pick));
        await click(pick); setSource('system'); sourceState = 'system'; await wait(500);
        dd.classList.remove('is-open'); btn.classList.remove('is-open'); hl(box($('#mkStatus')));
        await moveToEl($('#mkStatus'), .5, 1.6, 700); await wait(900);
      },
      async themes() {
        const sec = $('#mkThemes');
        cam(union([0, 0, 900, 180], box(sec)), box(sec)); hl(box(sec));
        for (const id of ['vintage', 'arcade', 'cosmos', 'brutal']) {
          const chip = chipOf(themeChips, id); await moveToEl(chip); await click(chip); setStyle(id); await wait(id === 'brutal' ? 600 : 1000);
        }
      },
      async palette() {
        const sec = $('#mkPalette');
        cam(union([0, 0, 900, 180], box(sec)), box(sec)); hl(box(sec));
        for (const id of ['violet', 'ice', 'amber', 'original']) {
          const chip = chipOf(palChips, id); await moveToEl(chip); await click(chip); setPalette(id); await wait(id === 'original' ? 600 : 950);
        }
      },
      async modules() {
        const item = $('.mk-item[data-id="orbit"]', list);
        cam(box(list), box(item)); hl(box(item));
        await moveToEl($('.mk-cb', item), .5, .5); await click(item); item.classList.add('on', 'is-flash'); await wait(500);
        const c = ensureCell('orbit'); c.el.style.transition = 'none'; c.el.classList.add('is-new');
        order = DEFAULT.concat('orbit'); layoutStrip(); void c.el.offsetWidth; c.el.style.transition = '';
        const r = box(c.el);
        cam([700, 0, 900, 196], r); hl(r);
        await moveTo(r[0] + r[2] / 2, 210, 1000);
        c.el.classList.remove('is-new'); await wait(1500);
      },
      async sliders() {
        const sl = $('#mkSens'), knob = $('i', sl), track = $('.mk-track', sl);
        cam(box($('#mkSliders')), box(sl)); hl(box(sl));
        await moveToEl(knob, .5, .5); cursor.classList.add('is-down'); await wait(160);
        const tb = box(track), tx = tb[0] + tb[2] * .94, ty = tb[1] + 1;
        setSens(94, '+4.0 dB'); place(tx, ty, 1000);
        const t0 = performance.now();
        await new Promise(res => { const id = run; (function tick() { if (id !== run) return res(); const p = Math.min(1, (performance.now() - t0) / 1000); $('#mkSensVal').textContent = '+' + (4 + 7.5 * p).toFixed(1) + ' dB'; setGain(1 + 1.6 * p); p < 1 ? requestAnimationFrame(tick) : res(); })(); });
        cursor.classList.remove('is-down'); await wait(350);
        cam([0, 0, 1100, 196]); hl(box(strip)); await moveTo(560, 240, 900); await wait(1500);
      },
      async presets() {
        const bar = $('#mkPresets'), save = $('#mkSave'), ex = $('#mkExport'), toast = $('#mkToast'), np = $('#mkNewPreset');
        const b = box(bar);
        cam([b[0], b[1] - 40, 1120, b[3] + 60], box(save)); hl([b[0] + 8, b[1] + 8, 1080, b[3] - 16]);
        await moveToEl(save); await click(save); np.hidden = false; np.classList.add('is-new'); await wait(900);
        await moveToEl(ex); await click(ex);
        const eb = box(ex); toast.style.left = (eb[0] + eb[2] + 110) + 'px'; toast.style.right = 'auto';
        toast.classList.add('is-show'); await wait(1600);
      }
    };
    const DUR = { overview: 6200, strip: 6000, reorder: 5600, source: 7200, themes: 14250, palette: 8000, modules: 6600, sliders: 7000, presets: 6400 };
    // Pasos con video real: reemplazan a su animación. Para agregar otro, súmalo aquí y pon su duración en DUR.
    // src: 4K para pantallas grandes (máx. 25 MB por archivo en Cloudflare Pages); small: 1080p para celular y tablet.
    const VIDEOS = {
      themes: { src: '/landing/video/tematica-dm-4k.mp4', small: '/landing/video/tematica-dm-1080.mp4', poster: '/landing/video/tematica-dm-4k.webp', ratio: '3840 / 1356' }
    };

    /* Tarjetas y puntos numerados */
    const steps = I18N.STEPS;
    function buildCards() {
      cardsEl.innerHTML = steps.map((s, i) => {
        const [title, d] = s[I18N.lang];
        return `<button class="t-card" type="button" role="tab" aria-selected="false" data-i="${i}" style="--dur:${DUR[s.id]}ms"><span class="t-num">${String(i).padStart(2, '0')}</span><span class="t-title">${title}</span><span class="t-desc">${d}</span><span class="t-prog"></span></button>`;
      }).join('');
      $$('.t-card', cardsEl).forEach(b => b.addEventListener('click', () => go(+b.dataset.i, true)));
      markCards();
    }
    function placeHots() {
      const anchor = {
        strip: () => [14, 140], reorder: () => { const b = box(cells.mascot.el); return [b[0] + 12, 140]; },
        source: () => { const b = box($('#mkSource')); return [b[0] + b[2] + 8, 196]; }, themes: () => { const b = box($('#mkThemes')); return [b[0] + 92, b[1] - 2]; },
        palette: () => { const b = box($('#mkPalette')); return [b[0] + 70, b[1] - 2]; }, modules: () => { const b = box(list); return [b[0] + 150, b[1] - 34]; },
        sliders: () => { const b = box($('#mkSliders')); return [b[0] + b[2] - 40, b[1] - 12]; }, presets: () => { const b = box($('#mkSave')); return [b[0] + 30, b[1] - 18]; }
      };
      hots.innerHTML = steps.map((s, i) => i ? `<button class="hot" type="button" data-i="${i}" aria-label="${s[I18N.lang][0]}">_${String(i).padStart(2, '0')}</button>` : '').join('');
      $$('.hot', hots).forEach(h => {
        const id = steps[+h.dataset.i].id, [x, y] = anchor[id]();
        h.style.left = x + 'px'; h.style.top = y + 'px';
        h.addEventListener('click', () => go(+h.dataset.i, true));
      });
      markCards();
    }
    let current = -1, auto = !reduce, visible = false, started = false, advanceTimer = 0;
    function markCards() {
      $$('.t-card', cardsEl).forEach(b => { const on = +b.dataset.i === current; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', String(on)); });
      $$('.hot', hots).forEach(h => h.classList.toggle('is-active', +h.dataset.i === current));
    }
    function scrollCard() {
      const card = $(`.t-card[data-i="${current}"]`, cardsEl); if (!card) return;
      setTimeout(() => { cardsEl.scrollTo({ left: Math.max(0, card.offsetLeft - cardsEl.offsetLeft - 60), behavior: reduce ? 'auto' : 'smooth' }); }, 60);
    }

    /* Video del paso actual: va sin sonido, se pausa fuera de vista y la barra sigue su tiempo real */
    const vidWrap = $('#tourVideoWrap'), vid = $('#tourVideo');
    let vidAllowed = !reduce, vidRaf = 0;
    const videoOf = id => (VIDEOS[id] && !VIDEOS[id].failed ? VIDEOS[id] : null);
    const vidOn = () => vidWrap.classList.contains('is-on');
    function clearProg() { cancelAnimationFrame(vidRaf); $$('.t-prog', cardsEl).forEach(p => p.removeAttribute('style')); }
    function tickProg() {
      if (!vidOn()) return;
      const p = $('.t-card.is-active .t-prog', cardsEl);
      if (p) { p.style.animation = 'none'; p.style.transform = `scaleX(${vid.currentTime / (vid.duration || 1)})`; }
      vidRaf = requestAnimationFrame(tickProg);
    }
    function syncVideo() {
      if (!vidOn()) return;
      if (!visible || document.hidden || !vidAllowed) { vid.pause(); return; }
      const myRun = run, playing = vid.play();
      if (playing) playing.catch(e => {
        // Sin permiso de reproducción (p. ej. ahorro de batería en iPhone): queda la imagen fija y el recorrido sigue.
        if (e.name !== 'NotAllowedError' || myRun !== run || !auto) return;
        clearTimeout(advanceTimer);
        advanceTimer = setTimeout(() => { if (myRun === run && auto && visible && !document.hidden) go(current + 1); }, DUR[steps[current].id]);
      });
    }
    function showVideo(v) {
      const saveData = navigator.connection && navigator.connection.saveData;
      const src = matchMedia('(min-width: 1024px)').matches && !saveData ? v.src : v.small;
      if (vid.getAttribute('src') !== src) { vid.poster = v.poster; vid.src = src; }
      else if (vid.readyState > 0) vid.currentTime = 0;
      view.style.setProperty('--vid-ar', v.ratio);
      view.classList.add('has-video');
      vidWrap.classList.add('is-on'); tickProg(); syncVideo();
    }
    function hideVideo() { vidWrap.classList.remove('is-on'); view.classList.remove('has-video'); vid.pause(); }
    vid.addEventListener('ended', () => {
      if (auto && visible && !document.hidden) { go(current + 1); return; }
      vid.currentTime = 0; syncVideo();
    });
    vid.addEventListener('error', () => {
      // Si el video no carga, el paso vuelve a su animación.
      const id = steps[current].id;
      if (!VIDEOS[id] || ![VIDEOS[id].src, VIDEOS[id].small].includes(vid.getAttribute('src'))) return;
      VIDEOS[id].failed = true; vid.removeAttribute('src'); go(current);
    });
    document.addEventListener('visibilitychange', syncVideo);

    function go(i, user) {
      if (user) { auto = false; vidAllowed = true; tourEl.classList.remove('is-auto'); }
      // Un cambio de tamaño o volver a la sección no reinicia el video: solo lo reanuda.
      else if (i === current && vidOn() && videoOf(steps[current].id)) { syncVideo(); return; }
      clearTimeout(advanceTimer); clearProg();
      current = (i + steps.length) % steps.length; run++;
      const card = $(`.t-card[data-i="${current}"]`, cardsEl);
      if (card) { card.classList.remove('is-active'); void card.offsetWidth; }
      markCards(); scrollCard();
      const id = steps[current].id, myRun = run, t0 = performance.now();
      resetMock();
      const video = videoOf(id);
      if (video) { showVideo(video); return; }
      hideVideo();
      SCRIPTS[id]().catch(e => { if (e !== ABORT) console.error(e); }).then(() => {
        if (myRun !== run || !auto) return;
        const rest = Math.max(700, DUR[id] - (performance.now() - t0));
        advanceTimer = setTimeout(() => { if (myRun === run && auto && visible && !document.hidden) go(current + 1); }, rest);
      });
    }
    $('#tourPrev').addEventListener('click', () => go(current - 1, true));
    document.addEventListener('tour:go', e => setTimeout(() => go(+e.detail, true), 450));
    $('#tourNext').addEventListener('click', () => go(current + 1, true));
    cardsEl.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); go(current + (e.key === 'ArrowRight' ? 1 : -1), true); $(`.t-card[data-i="${current}"]`, cardsEl).focus(); }
    });
    new IntersectionObserver(es => {
      visible = es[0].isIntersecting;
      if (visible && !started) { started = true; if (auto) tourEl.classList.add('is-auto'); go(0); }
      else if (visible && auto && current >= 0) go(current);
      syncVideo();
    }, { threshold: .35 }).observe(view);
    new ResizeObserver(() => { if (current >= 0) { mk.style.transition = 'none'; go(current); requestAnimationFrame(() => { mk.style.transition = ''; }); } else cam(FULL); }).observe(view);
    buildCards(); placeHots(); cam(FULL); place(820, 620, 0);
    onLang(() => {
      buildPanel(); buildCards(); scrollCard();
      $('#mkStatusTxt').textContent = sourceState ? t('mk.src1') : t('mk.nosrc');
      requestAnimationFrame(placeHots);
    });
    document.fonts && document.fonts.ready.then(placeHots);
  }

  /* ---------- Preguntas ---------- */
  function faq() {
    const items = $$('.faq-item');
    items.forEach((item, i) => {
      const q = $('.faq-q', item), a = $('.faq-a', item);
      const qid = 'faq-q' + (i + 1), aid = 'faq-a' + (i + 1);
      q.id = qid; q.setAttribute('aria-controls', aid); a.id = aid; a.setAttribute('role', 'region'); a.setAttribute('aria-labelledby', qid);
      q.addEventListener('click', () => {
        const open = !item.classList.contains('is-open');
        items.forEach(o => { o.classList.remove('is-open'); $('.faq-q', o).setAttribute('aria-expanded', 'false'); });
        item.classList.toggle('is-open', open); q.setAttribute('aria-expanded', String(open));
      });
    });
    if (items[0]) $('.faq-q', items[0]).click();
  }

  /* ---------- Compra (factura) ---------- */
  function pricing() {
    const ticket = $('#ticket'), intEl = $('#tkInt'), perf = $('#tkPerf');
    const choices = $('#buyPlans');
    let plan = PLANS[0].id;

    // una columna de dígitos por cifra del precio (se rehace si el precio cambia de 2 a 3 cifras)
    const buildDigits = n => { intEl.innerHTML = Array.from({ length: n }, () => `<span class="dg"><span class="dg-col">${'0123456789'.split('').map(d => `<span>${d}</span>`).join('')}</span></span>`).join(''); };
    buildDigits(PLANS[0].int.length);
    function digits(str, instant) {
      if ($$('.dg-col', intEl).length !== str.length) { buildDigits(str.length); instant = true; }
      $$('.dg-col', intEl).forEach((col, i) => {
        if (instant) col.style.transition = 'none';
        col.style.transform = `translateY(${-1 * +str[i]}em)`;
        if (instant) { void col.offsetWidth; col.style.transition = ''; }
      });
      intEl.setAttribute('aria-label', str);
    }
    function barcode(seedStr) {
      const svg = $('#barcode'); let seed = 0; for (const ch of seedStr) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
      const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
      let x = 0, out = '';
      while (x < 296) { const w = 1 + Math.floor(rnd() * 3), gap = 1 + Math.floor(rnd() * 2.4); out += `<rect x="${x}" y="0" width="${w}" height="40"/>`; x += w + gap; }
      svg.setAttribute('viewBox', `0 0 ${x} 40`); svg.setAttribute('fill', 'currentColor'); svg.innerHTML = out;
    }
    function dateStr() {
      const d = new Date(), m = I18N.js('months')[d.getMonth()];
      return String(d.getDate()).padStart(2, '0') + ' ' + m + ' ' + d.getFullYear();
    }
    function notch() { ticket.style.setProperty('--notch-y', (perf.offsetTop + .5) + 'px'); }

    // las licencias (tarjetas a la izquierda del ticket) salen de PLANS: una por plan del panel
    function buildPlans() {
      choices.textContent = '';
      PLANS.forEach(p => {
        const l = document.createElement('label');
        l.className = 'bp';
        // check (icono de Hugeicons), nombre, claves y precio
        l.innerHTML = '<input type="radio" name="plan"><span class="bp-top"><span class="bp-check"><svg data-icon="check"></svg></span><small class="bp-keys"></small></span><b class="bp-name"></b><span class="bp-price display"></span>';
        const r = $('input', l); r.value = p.id;
        $('.bp-name', l).textContent = planName(p);
        $('.bp-keys', l).textContent = keysText(p.keys, false);
        $('.bp-price', l).textContent = '$' + money(p);
        icons(l);
        r.addEventListener('change', () => { plan = p.id; render(); });
        choices.appendChild(l);
      });
      ticket.dataset.plans = PLANS.length;
      if (!PLANS.some(p => p.id === plan)) plan = PLANS[0].id;
    }

    function render(instant) {
      const p = findPlan(plan), yy = String(new Date().getFullYear()).slice(2), code = planCode(p);
      plan = p.id;
      ticket.dataset.plan = plan;
      $$('input[name="plan"]', choices).forEach(r => { r.checked = r.value === plan; });
      $('#tkPlan').textContent = planName(p);
      digits(p.int, instant);
      $('#tkDec').textContent = sep() + p.dec;
      $('#tkNo').textContent = `${I18N.js('invoiceNo')} HV-${yy}-${code}-0${p.keys}`;
      $('#tkDate').textContent = dateStr();
      $('#tkKeysN').textContent = String(p.keys).padStart(2, '0');
      $('#barcodeTxt').textContent = `HV-${code}-${p.keys}K-${new Date().getFullYear()}`;
      barcode(code + p.keys);
      const buy = $('#buyBtn');
      buy.href = CONFIG.checkout(plan); buy.dataset.plan = plan;
      notch();
    }
    buildPlans();
    render(true);
    onLang(() => { buildPlans(); render(true); });

    // al comprar: el botón se queda en rojo con «Preparando tu compra…» mientras abre el checkout
    const buyBtn = $('#buyBtn');
    buyBtn.addEventListener('click', e => {
      if (buyBtn.classList.contains('is-loading')) { e.preventDefault(); return; }
      const label = $('.tk-cta-label', buyBtn);
      buyBtn.dataset.label = label.textContent;
      buyBtn.classList.add('is-loading'); buyBtn.setAttribute('aria-busy', 'true');
      label.textContent = I18N.js('preparing');
    });
    // al volver con el botón «atrás» (página guardada en memoria), el botón vuelve a su estado normal
    addEventListener('pageshow', () => {
      if (!buyBtn.classList.contains('is-loading')) return;
      buyBtn.classList.remove('is-loading'); buyBtn.removeAttribute('aria-busy');
      $('.tk-cta-label', buyBtn).textContent = buyBtn.dataset.label;
    });
    addEventListener('resize', notch);
    document.fonts && document.fonts.ready.then(notch);

    // planes reales del panel: [{ id, price, keys }, ...] del más barato al más caro
    api.setPlans = list => {
      const next = (list || []).filter(p => p && p.id && p.price > 0).map(p => toPlan(p.id, p.price, p.keys || 1));
      if (!next.length) return;
      PLANS = next;
      buildPlans();
      render(true);
    };
  }

  /* ---------- Newsletter ---------- */
  function newsletter() {
    const form = $('#newsForm'), input = $('#newsEmail'), msg = $('#newsMsg'), btn = $('button[type="submit"]', form);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const email = input.value.trim().toLowerCase();
      msg.classList.remove('err');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { msg.textContent = t('news.err'); msg.classList.add('err'); input.focus(); return; }
      // autorización expresa para los correos (casilla aparte, sin marcar); queda registrada en legal_consents
      const consent = $('#newsConsent');
      if (!consent.checked) { msg.textContent = t('news.consent'); msg.classList.add('err'); consent.focus(); return; }
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        // se guarda en Supabase (tabla newsletter_subscribers); sin conexión se avisa del error, nunca un falso «listo»
        if (!api.subscribe) throw new Error('newsletter sin conexión');
        await api.subscribe(email, I18N.lang);
        msg.textContent = t('news.ok'); form.reset();
      } catch (err) { console.error('[Hyro] newsletter', err); msg.textContent = t('news.fail'); msg.classList.add('err'); }
      btn.disabled = false;
    });
  }

  /* ---------- Títulos que suben al entrar ---------- */
  function reveals() {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .25 });
    $$('.reveal').forEach(el => io.observe(el));
  }

  /* ---------- Mascota del footer ---------- */
  function footer() { const cv = $('#mascotCanvas'); if (cv) HV.create(cv, 'mascot', { style: 'night' }); }

  /* ---------- Tarjetas flotantes del inicio (visuales en vivo + leve paralaje) ---------- */
  function heroFloats() {
    const floats = $$('.hero-float'), hero = $('#inicio');
    floats.forEach(f => { const cv = $('canvas[data-vis]', f); if (cv) HV.create(cv, cv.dataset.vis); });
    if (reduce || !floats.length) return;
    let raf = 0, mx = 0, my = 0;
    hero.addEventListener('pointermove', e => {
      const r = hero.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - .5; my = (e.clientY - r.top) / r.height - .5;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => floats.forEach(f => {
        const d = +f.dataset.depth || 12;
        f.style.setProperty('--px', (mx * d).toFixed(1) + 'px'); f.style.setProperty('--py', (my * d * .7).toFixed(1) + 'px');
      }));
    });
    hero.addEventListener('pointerleave', () => floats.forEach(f => { f.style.setProperty('--px', '0px'); f.style.setProperty('--py', '0px'); }));
  }

  /* ---------- Las líneas de fondo empiezan después del inicio ---------- */
  function rails() {
    const hero = $('#inicio');
    // solo se escribe una variable si cambió: cada escritura en la raíz hace recalcular toda la página
    const last = {};
    const setVar = (k, v) => { if (last[k] !== v) { last[k] = v; root.style.setProperty(k, v); } };
    const set = () => {
      const stage = $('#stage'), top = stage.getBoundingClientRect().top + scrollY;
      setVar('--rails-top', Math.round(top - 140) + 'px');
      setVar('--rails-fade', '260px');
      // y se desvanecen antes de las preguntas (no aparecen ahí ni en la compra), igual que al empezar
      const buy = $('#preguntas'), end = buy.getBoundingClientRect().top + scrollY - (top - 140);
      setVar('--rails-end', Math.round(end) + 'px');
      // columnas iguales que calzan con los cuadros: 1/3 del contenido (1/2 en el celular), desde su borde.
      // Se mide el contenedor (.wrap), que no tiene animación de entrada como la demo
      const box = ($('#inicio .wrap') || stage).getBoundingClientRect(), cols = innerWidth <= 640 ? 2 : 3, tile = box.width / cols;
      setVar('--rails-tile', tile + 'px');
      setVar('--rails-x', (((box.left % tile) + tile) % tile) + 'px');
    };
    // Al cambiar el tamaño se recalcula una vez, cuando ya se quedó quieto: mientras las gráficas del inicio cambian de
    // modo (el recuadro crece o se achica en cada cuadro) medir en cada cuadro trababa la animación.
    let settle = 0;
    const later = () => { clearTimeout(settle); settle = setTimeout(set, 150); };
    set(); new ResizeObserver(later).observe(hero); new ResizeObserver(later).observe($('main'));
    // también cuando aparece la barra de desplazamiento (al terminar la intro) y cambia el ancho de la página
    let lastW = document.documentElement.clientWidth;
    new ResizeObserver(() => { const w = document.documentElement.clientWidth; if (w !== lastW) { lastW = w; later(); } }).observe(document.documentElement);
    addEventListener('load', set);
  }

  /* ---------- Textos con scroll infinito (ticker y cintas) ---------- */
  function marquees() {
    const fill = (el, items, star, times) => {
      if (!el || !items) return;
      const unit = items.map(txt => `<span>${txt}${star ? '<i class="star"></i>' : ''}</span>`).join('');
      const group = unit.repeat(times);
      el.innerHTML = group + group;
    };
    const render = () => {
      fill($('#tickerTrack'), I18N.js('ticker'), false, 3);
      $$('[data-ribbon]').forEach(el => fill(el, I18N.js(el.dataset.ribbon === 'a' ? 'ribbonA' : 'ribbonB'), false, 6));
    };
    render(); onLang(render);
  }

  /* ---------- Reseñas: dos filas en movimiento que se detienen al pasar el cursor ---------- */
  /* Reseñas reales: las que dejan los clientes con compra pagada desde su biblioteca (Supabase, función
     public_reviews; las que oculta un admin no llegan). Con pocas se muestran quietas; desde 4, en cinta infinita. */
  function reviews() {
    const box = $('#reviews'), track = $('#reviews .rv-track');
    if (!box || !track) return;
    const path = window.HI && HI.star ? HI.star : '';
    const stars = n => Array.from({ length: 5 }, (_, i) => `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"${i < n ? '' : ' class="off"'}>${path}</svg>`).join('');
    // el texto lo escriben los clientes: siempre se escapa antes de ponerlo en el HTML
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const initials = name => (name || 'H').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
    const card = r => `<article class="rv"><div class="rv-stars" role="img" aria-label="${r.rating}/5">${stars(r.rating)}</div><p class="rv-q">“${esc(r.text)}”</p><div class="rv-who"><span class="rv-av">${r.avatarUrl ? `<img src="${esc(r.avatarUrl)}" alt="" loading="lazy" decoding="async">` : esc(initials(r.name))}</span><span><b>${esc(r.name || t('rv.anon'))}</b><small>${t('rv.verified')}</small></span></div></article>`;
    let list = null, failed = false; // null: todavía no llegan
    const render = () => {
      const few = !list || list.length < 4;
      box.classList.toggle('is-static', few);
      if (!list || !list.length) { track.innerHTML = list || failed ? `<p class="rv-empty">${t(failed ? 'rv.error' : 'rv.empty')}</p>` : ''; return; }
      const group = list.map(card).join('');
      // cinta infinita: se desplaza media pista, así que cada mitad debe ser más ancha que la pantalla
      const half = few ? group : group.repeat(Math.ceil(8 / list.length));
      track.innerHTML = few ? half : half + half;
    };
    render(); onLang(render);
    api.setReviews = next => { if (next) list = next; else failed = true; render(); };
  }

  /* ---------- Mascota que aparece por las orillas (izquierda / derecha) ---------- */
  function walker() {
    const cv = $('#walker'); if (!cv || reduce) return;
    const c = cv.getContext('2d'), img = new Image();
    img.src = '/landing/img/mascot-walk.webp';
    const CW = 176, CH = 184, LEG = 150, MID = 88, M = 14;
    const F = { side: 0, front: 1, calm: 2, heart: 3, listen: 4, danceL: 5, danceR: 6 };
    const rand = (a, b) => a + Math.random() * (b - a);
    let state = 'hidden', side = 'right', t0 = 0, stay = 4000, peek = false, mood = F.front, last = 0, phase = 0;
    let nextAt = performance.now() + 2400, coolUntil = 0, dancing = false;
    const vw = () => root.clientWidth;
    const restX = w => side === 'left' ? (peek ? -w * .38 : M) : (peek ? vw() - w * .62 : vw() - w - M);
    const outX = w => side === 'left' ? -w - 6 : vw() + 6;
    function appear(now, opts = {}) {
      if (state !== 'hidden' || now < coolUntil) return;
      side = side === 'left' ? 'right' : 'left';
      peek = false; // siempre se ve completa, sin quedar cortada por el borde
      mood = opts.dance ? F.danceL : [F.front, F.listen, F.heart][Math.floor(Math.random() * 3)];
      dancing = !!opts.dance; stay = rand(3600, 5600); state = 'enter'; t0 = now;
    }
    // Aparece al llegar a cada sección y, si no hay scroll, de vez en cuando.
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) appear(performance.now()); }), { threshold: .35 });
    ['funciones', 'accion', 'resenas', 'preguntas', 'comprar'].forEach(id => { const el = document.getElementById(id); el && io.observe(el); });
    new IntersectionObserver(es => { if (es[0].isIntersecting) { coolUntil = 0; if (state === 'hidden') appear(performance.now(), { dance: true }); else dancing = true; } else dancing = false; }, { threshold: .5 }).observe($('#footer'));

    function walk(w, h, dir) {
      const sc = h / CH, dw = CW * sc, ox = (w - dw) / 2, sn = Math.sin(phase), bob = -Math.abs(sn) * 3.2;
      c.save();
      if (dir < 0) { c.translate(w, 0); c.scale(-1, 1); }
      c.drawImage(img, 0, LEG, MID, CH - LEG, ox - sn * 3.5, LEG * sc - Math.max(0, -sn) * 3, MID * sc, (CH - LEG) * sc);
      c.drawImage(img, MID, LEG, CW - MID, CH - LEG, ox + MID * sc + sn * 3.5, LEG * sc - Math.max(0, sn) * 3, (CW - MID) * sc, (CH - LEG) * sc);
      c.translate(w / 2, LEG * sc); c.rotate(sn * .05); c.translate(-w / 2, -LEG * sc);
      c.drawImage(img, 0, 0, CW, LEG + 2, ox, bob, dw, (LEG + 2) * sc);
      c.restore();
    }
    function pose(w, h, f, now, hop = 0, flip = false) {
      const sc = h / CH, dw = CW * sc, ox = (w - dw) / 2, br = 1 + Math.sin(now / 420) * .012;
      c.save();
      if (flip) { c.translate(w, 0); c.scale(-1, 1); }
      c.translate(w / 2, h); c.scale(1, br); c.translate(-w / 2, -h);
      c.drawImage(img, f * CW, 0, CW, CH, ox, hop, dw, h);
      c.restore();
    }
    frameHooks.push(now => {
      if (!img.complete || !img.naturalWidth || root.classList.contains('is-intro')) return;
      const dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60; last = now;
      const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      if (state === 'hidden') {
        cv.style.visibility = 'hidden';
        if (now > nextAt) { appear(now); nextAt = now + rand(14000, 22000); }
        return;
      }
      cv.style.visibility = 'visible';
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
      const inward = side === 'left' ? 1 : -1, ENTER = 950, EXIT = 850;
      let x;
      if (state === 'enter') {
        const p = Math.min(1, (now - t0) / ENTER), e = 1 - Math.pow(1 - p, 2);
        x = outX(w) + (restX(w) - outX(w)) * e; phase += dt * 11; walk(w, h, inward);
        if (p >= 1) { state = 'idle'; t0 = now; }
      } else if (state === 'idle') {
        x = restX(w);
        const S = HA.S;
        if (dancing) pose(w, h, S.beatIndex % 2 ? F.danceL : F.danceR, now, -S.kick * 4);
        else {
          const blink = (now % 3100) < 150 && mood !== F.heart;
          pose(w, h, blink ? F.calm : mood, now, 0, peek && side === 'right');
        }
        if (!dancing && now - t0 > stay) { state = 'exit'; t0 = now; }
      } else {
        const p = Math.min(1, (now - t0) / EXIT), e = p * p;
        x = restX(w) + (outX(w) - restX(w)) * e; phase += dt * 11; walk(w, h, -inward);
        if (p >= 1) { state = 'hidden'; coolUntil = now + 5000; nextAt = Math.max(nextAt, now + rand(12000, 20000)); }
      }
      cv.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
    });
  }

  /* ---------- Búsqueda en la web (modal) ---------- */
  function search() {
    const modal = $('#search'), input = $('#searchInput'), list = $('#searchResults'), btn = $('#searchBtn');
    if (!modal) return;
    const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const esc = s => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const clean = s => (s || '').replace(/\s+/g, ' ').trim();
    let items = [], results = [], active = 0, lastFocus = null;
    const label = id => clean(($(`.nav-links a[href="#${id}"]`) || {}).textContent) || clean(($(`#${id} .eyebrow`) || {}).textContent) || id;
    function goTo(el) {
      if (!el) return;
      const y = el.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(root).getPropertyValue('--nav-h')) || 60) - 24;
      scrollTo({ top: Math.max(0, y), behavior: reduce ? 'auto' : 'smooth' });
    }
    function build() {
      items = [];
      ['funciones', 'accion', 'resenas', 'preguntas', 'comprar'].forEach(id => {
        const s = document.getElementById(id); if (!s) return;
        const h2 = $('h2', s), title = h2 ? clean($$('.line', h2).map(l => l.textContent).join(' ') || h2.textContent) : '';
        items.push({ t: title || label(id), d: clean(($('.sec-lead', s) || {}).textContent), tag: label(id), go: () => goTo(s) });
      });
      $$('.bento .cell').forEach(cell => items.push({ t: clean($('h3', cell).textContent), d: clean($('.cell-copy p', cell).textContent), tag: label('funciones'), go: () => goTo(cell) }));
      I18N.STEPS.forEach((st, i) => { const [t, d] = st[I18N.lang]; items.push({ t, d, tag: label('accion'), go: () => { goTo($('#tour')); document.dispatchEvent(new CustomEvent('tour:go', { detail: i })); } }); });
      $$('.faq-item').forEach(it => items.push({ t: clean($('.faq-t', it).textContent), d: clean($('.faq-a p', it).textContent), tag: label('preguntas'), go: () => { goTo(it); const q = $('.faq-q', it); if (q.getAttribute('aria-expanded') !== 'true') q.click(); } }));
      PLANS.forEach(p => items.push({ t: planName(p), d: keysText(p.keys, true) + ' · $' + money(p), tag: label('comprar'), go: () => { goTo($('#comprar')); const r = $$('#buyPlans input[name="plan"]').find(x => x.value === p.id); if (r) { r.checked = true; r.dispatchEvent(new Event('change')); } } }));
      // las 40 gráficas del programa (js/gallery.js): llevan al explorador de Gráficas con esa gráfica en grande
      (galleryList || []).forEach(g => items.push({ t: I18N.lang === 'en' ? g[3] : g[2], d: I18N.js('search.module'), tag: label('graficas'), go: () => { goTo($('#graficas')); document.dispatchEvent(new CustomEvent('gallery:show', { detail: g[0] })); } }));
      items.forEach(it => { it.nt = norm(it.t); it.n = norm(it.t + ' ' + it.d + ' ' + it.tag); });
    }
    function mark(text, terms) {
      let html = esc(text);
      terms.forEach(term => { if (term.length < 2) return; const i = norm(text).indexOf(term); if (i >= 0) html = esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + term.length)) + '</mark>' + esc(text.slice(i + term.length)); });
      return html;
    }
    function render() {
      const q = norm(input.value.trim()), terms = q.split(/\s+/).filter(Boolean);
      if (!terms.length) results = items.slice(0, 5).map(it => ({ it, s: 0 }));
      else results = items.map(it => {
        if (!terms.every(t => it.n.includes(t))) return null;
        let s = 0; terms.forEach(t => { if (it.nt.startsWith(t)) s += 6; else if (it.nt.includes(t)) s += 4; else s += 1; });
        return { it, s };
      }).filter(Boolean).sort((a, b) => b.s - a.s).slice(0, 8);
      active = Math.min(active, Math.max(0, results.length - 1));
      if (!results.length) { list.innerHTML = `<li class="sr-empty">${esc(I18N.js('search.empty'))} “${esc(input.value.trim())}”</li>`; return; }
      list.innerHTML = (terms.length ? '' : `<li class="sr-head" role="presentation">${esc(I18N.js('search.suggest'))}</li>`) + results.map((r, i) => {
        const d = r.it.d.length > 110 ? r.it.d.slice(0, 108) + '…' : r.it.d;
        return `<li class="sr-item${i === active ? ' is-active' : ''}" role="option" id="sr-${i}" aria-selected="${i === active}" data-i="${i}"><span class="sr-body"><b>${mark(r.it.t, terms)}</b>${d ? `<small>${esc(d)}</small>` : ''}</span><svg data-icon="enter" class="sr-enter"></svg></li>`;
      }).join('');
      icons(list);
      input.setAttribute('aria-activedescendant', 'sr-' + active);
    }
    function setActive(i) {
      if (!results.length) return;
      active = (i + results.length) % results.length;
      $$('.sr-item', list).forEach(li => { const on = +li.dataset.i === active; li.classList.toggle('is-active', on); li.setAttribute('aria-selected', String(on)); if (on) li.scrollIntoView({ block: 'nearest' }); });
      input.setAttribute('aria-activedescendant', 'sr-' + active);
    }
    function choose(i) { const r = results[i]; if (!r) return; close(); setTimeout(() => r.it.go(), 30); }
    function open() {
      if (!modal.hidden) return;
      lastFocus = document.activeElement; build(); active = 0; input.value = ''; render();
      modal.hidden = false; root.classList.add('is-search');
      requestAnimationFrame(() => { modal.classList.add('is-open'); input.focus(); });
    }
    function close() {
      if (modal.hidden) return;
      modal.classList.remove('is-open'); root.classList.remove('is-search');
      setTimeout(() => { modal.hidden = true; }, 180);
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
    btn.addEventListener('click', open);
    $$('[data-close]', modal).forEach(el => el.addEventListener('click', close));
    input.addEventListener('input', () => { active = 0; render(); });
    list.addEventListener('mousemove', e => { const li = e.target.closest('.sr-item'); if (li && +li.dataset.i !== active) setActive(+li.dataset.i); });
    list.addEventListener('click', e => { const li = e.target.closest('.sr-item'); if (li) choose(+li.dataset.i); });
    modal.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
      else if (e.key === 'Enter') { e.preventDefault(); choose(active); }
      else if (e.key === 'Tab') { e.preventDefault(); input.focus(); }
    });
    addEventListener('keydown', e => {
      const typing = /input|textarea|select/i.test((document.activeElement || {}).tagName || '');
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); modal.hidden ? open() : close(); }
    });
    onLang(() => { if (!modal.hidden) { build(); render(); } });
  }

  /* ---------- Iniciar sesión / Crear cuenta ---------- */
  function auth() {
    $$('[data-auth]').forEach(a => {
      const url = CONFIG.auth[a.dataset.auth];
      if (url) a.href = url;
      else a.addEventListener('click', e => { e.preventDefault(); console.info('[Hyro] Configura CONFIG.auth.' + a.dataset.auth + ' en assets/js/app.js'); });
    });
  }

  /* ---------- Gráficas: explorador de todas las del programa ----------
     Como el selector de gráficas del programa: los nombres (filtrados por tipo) y la gráfica en grande con lo que
     muestra. Al pasar el mouse por un nombre cambia al instante; si nadie la usa, va pasando sola mientras se ve la
     sección (elegir una con clic o teclado la detiene). En el celular los nombres son una fila que se desliza bajo la
     gráfica. Las fotos (public/landing/gallery) se piden al acercarse a la sección y siguen el tema. */
  function gallery() {
    const box = $('#galExplorer'), filters = $('#galFilters'), list = $('#galList');
    if (!box || !filters || !list) return;
    import('/landing/js/gallery.js?v=3')
      .then(data => safe('galería', () => galleryExplorer(box, filters, list, data)))
      .catch(err => console.warn('[Hyro] galería', err));
  }
  let galleryList = null; // las 40 gráficas, para la búsqueda
  function galleryExplorer(box, filters, list, { GRAPHS }) {
    galleryList = GRAPHS;
    const V = 3; // súbelo al volver a sacar las fotos: el navegador las guarda 4 horas
    const STEP = 3500; // cada cuánto pasa sola a la siguiente
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const theme = () => (root.dataset.theme === 'light' ? 'light' : 'dark');
    const src = id => `/landing/gallery/${id}-${theme()}.webp?v=${V}`;
    const en = () => I18N.lang === 'en';
    const imgs = $$('.gx-img', box), bar = $('.gx-bar', box);
    const idx = $('#galIdx'), total = $('#galTotal'), type = $('#galType'), name = $('#galName'), desc = $('#galDesc');
    box.style.setProperty('--gx-dur', STEP + 'ms');
    const items = GRAPHS.map(([id, cat, esName, enName, esDesc, enDesc]) => {
      const li = document.createElement('li');
      li.innerHTML = '<button type="button" class="gx-item" aria-current="false"><span class="gx-dot" aria-hidden="true"></span><span class="gx-label"></span></button>';
      list.appendChild(li);
      return { id, cat, li, btn: $('button', li), label: $('.gx-label', li), es: [esName, esDesc], en: [enName, enDesc] };
    });
    const byBtn = new Map(items.map(it => [it.btn, it]));
    let cat = 'all', current = null, near = false, front = 0, token = 0;
    const shown = () => items.filter(it => cat === 'all' || it.cat === cat);
    const neighbor = step => { const l = shown(), i = l.indexOf(current); return l[(i + step + l.length) % l.length]; };

    // La foto, con un fundido entre la que estaba y la nueva (solo cuando la sección ya está cerca)
    function photo() {
      if (!near || !current) return;
      const url = src(current.id);
      if (imgs[front].dataset.src === url) return;
      const t = ++token, back = imgs[1 - front];
      back.dataset.src = url; back.src = url;
      const done = () => {
        if (t !== token) return;
        back.classList.add('is-on'); imgs[front].classList.remove('is-on'); front = 1 - front;
      };
      (back.decode ? back.decode() : Promise.resolve()).then(done, done);
    }
    function caption() {
      if (!current) return;
      const [n, d] = en() ? current.en : current.es, l = shown();
      name.textContent = n; desc.textContent = d;
      imgs.forEach(im => { im.alt = n; });
      type.textContent = $(`button[data-cat="${current.cat}"] span`, filters).textContent;
      idx.textContent = String(l.indexOf(current) + 1).padStart(2, '0');
      total.textContent = String(l.length).padStart(2, '0');
    }
    function select(it, byHand = false) {
      if (!it) return;
      if (it !== current) {
        if (current) current.btn.setAttribute('aria-current', 'false');
        current = it;
        it.btn.setAttribute('aria-current', 'true');
        photo(); caption();
        // en el celular los nombres son una fila: la elegida queda a la vista sin mover la página
        if (list.scrollWidth > list.clientWidth + 4) {
          list.scrollTo({ left: it.li.offsetLeft - (list.clientWidth - it.li.offsetWidth) / 2, behavior: still ? 'auto' : 'smooth' });
        }
        const next = neighbor(1);
        if (near && next) new Image().src = src(next.id);
      }
      if (byHand) manual = true;
      schedule();
    }

    // Pasa sola mientras se ve la sección y nadie la está usando
    let timer = 0, manual = false, inside = false, inView = false;
    const auto = () => !still && !manual && !inside && inView && !document.hidden;
    function schedule() {
      clearTimeout(timer);
      bar.classList.remove('is-run');
      const on = auto();
      box.classList.toggle('is-auto', on);
      if (!on) return;
      void bar.offsetWidth; // vuelve a empezar la barrita
      bar.classList.add('is-run');
      timer = setTimeout(() => select(neighbor(1)), STEP);
    }

    // solo cuando el mouse se mueve de verdad: al desplazarse la página, el nombre que queda bajo el cursor no cuenta
    list.addEventListener('pointermove', e => { const b = e.target.closest('.gx-item'); if (b && e.pointerType === 'mouse') select(byBtn.get(b)); });
    list.addEventListener('click', e => { const b = e.target.closest('.gx-item'); if (b) select(byBtn.get(b), true); });
    list.addEventListener('focusin', e => { const b = e.target.closest('.gx-item'); if (b && b.matches(':focus-visible')) select(byBtn.get(b), true); });
    box.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { inside = true; schedule(); } });
    // al tocarla (celular) se detiene antes del toque, para que la fila de nombres no se mueva bajo el dedo
    box.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { manual = true; schedule(); } }, { passive: true });
    box.addEventListener('pointerleave', () => { if (inside) { inside = false; schedule(); } });
    filters.addEventListener('click', e => {
      const b = e.target.closest('button[data-cat]');
      if (!b) return;
      cat = b.dataset.cat;
      $$('button', filters).forEach(x => x.setAttribute('aria-selected', String(x === b)));
      items.forEach(it => { it.li.hidden = !(cat === 'all' || it.cat === cat); });
      list.scrollLeft = 0;
      const l = shown();
      select(l.includes(current) ? current : l[0]);
      caption();
    });

    const texts = () => {
      items.forEach(it => { it.label.textContent = (en() ? it.en : it.es)[0]; });
      $$('button', filters).forEach(b => {
        const count = $('small', b);
        if (count) count.textContent = b.dataset.cat === 'all' ? items.length : items.filter(it => it.cat === b.dataset.cat).length;
      });
      caption();
    };
    // la búsqueda pide una gráfica: se ve en grande (con «Todas» si estaba en otro tipo) y deja de pasar sola
    document.addEventListener('gallery:show', e => {
      const it = items.find(x => x.id === e.detail);
      if (!it) return;
      if (it.li.hidden) $('button[data-cat="all"]', filters).click();
      select(it, true);
    });
    // en el celular no hay filtros (CSS): si venía uno elegido, vuelve a «Todas»
    const phone = matchMedia('(max-width: 640px)');
    const noFilters = () => { if (phone.matches && cat !== 'all') $('button[data-cat="all"]', filters).click(); };
    phone.addEventListener('change', noFilters);
    texts();
    select(items[0]);
    onLang(texts);
    new IntersectionObserver(es => { if (es[0].isIntersecting && !near) { near = true; photo(); } }, { rootMargin: '600px 0px' }).observe(box);
    // pasa sola mientras la gráfica en grande se ve (la lista puede ser más alta que la pantalla)
    new IntersectionObserver(es => { inView = es[0].isIntersecting; schedule(); }, { threshold: .5 }).observe($('.gx-screen', box));
    document.addEventListener('visibilitychange', schedule);
    new MutationObserver(photo).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  }

  /* ---------- Arranque ----------
     Cada sección arranca por separado: si una falla en algún navegador, las demás y la intro siguen funcionando. */
  safe('idioma', () => { if (I18N.lang === 'en') I18N.apply('en'); else document.dispatchEvent(new CustomEvent('langchange', { detail: 'es' })); });
  safe('scrollMemory', scrollMemory);
  if (!safe('intro', intro)) endIntro();
  [nav, rails, marquees, reviews, auth, walker, search, heroFloats, hero, features, tour, gallery, faq, pricing, newsletter, reveals, footer].forEach(fn => safe(fn.name, fn));
  $('#langLabel').textContent = I18N.lang.toUpperCase();
  // punto de entrada de los datos reales (src/landing/data.ts)
  window.HyroLanding = api;
  document.dispatchEvent(new CustomEvent('hyro:landing-ready'));
  requestAnimationFrame(loop);
})();
