/* Hyro Visuals — lo poco que hace falta en el navegador.
   Cada parte arranca por separado: si una falla, las demás siguen funcionando. */
import { fetchAccount, fetchAnnouncements, fetchHiddenSections, fetchPlans, fetchReviews, hiddenCss, subscribe, type Announcement, type Plan, type Review } from '../lib/supabase-rest';
// @ts-ignore: reproductor en JS puro (copia de Hyro visual/web-loops/site/hvl-player.js)
import { mountAll } from '../lib/hvl-player.js';
import { planName, priceParts, invoiceNo, barcodeText, ticketDate, barcodePath } from '../lib/ticket';
import { richHtml } from '../lib/rich';
import { useDict } from '../i18n';
import { tour } from './tour';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => Array.from(r.querySelectorAll<T>(s));
const root = document.documentElement;
// el idioma puede cambiar sin recargar (swapLanguage): se lee cada vez
const lang = () => (root.lang === 'en' ? 'en' : 'es');
const safe = (name: string, fn: () => void) => {
  try { fn(); } catch (err) { console.error('[Hyro] ' + name, err); }
};

/* ---------- Idioma: cambia los textos aquí mismo, sin recargar ni moverse ----------
   ES (/) y EN (/en/) salen de las mismas plantillas: se trae la otra página y se copian, nodo por nodo, sus
   textos y los atributos que llevan texto. Lo que arman los scripts (planes, reseñas, búsqueda, recorrido,
   nombres de las gráficas) se vuelve a pintar con el evento lang:change, que lleva la otra página. */
const TEXT_ATTRS = ['aria-label', 'title', 'alt', 'placeholder', 'href', 'data-tip', 'data-names', 'data-empty', 'data-verified',
  'data-suggest', 'data-new', 'data-msg', 'data-lang', 'data-index', 'data-i18n', 'data-anon'];
// partes que arman los scripts: no se comparan (se repintan con lang:change)
const OWN_PARTS = '#searchResults, #reviews, #buyPlans, #announce, script, style, template, canvas, svg';
// Lo que no es texto de la página no cuenta al emparejar: scripts, estilos… y lo que agregan otros. En byhyro.com
// Cloudflare mete su script de estadísticas al abrir la página pero no al traerla con fetch: con una comparación
// estricta (misma cantidad de hijos) no se copiaba nada y el idioma no cambiaba.
const NOT_TEXT = new Set(['SCRIPT', 'STYLE', 'LINK', 'NOSCRIPT', 'TEMPLATE', 'IFRAME']);
const kids = (n: Node) => Array.from(n.childNodes).filter((c) => (c.nodeType === Node.TEXT_NODE
  ? !!c.nodeValue?.trim() : c.nodeType === Node.ELEMENT_NODE && !NOT_TEXT.has((c as Element).tagName)));
const key = (n: Node) => (n.nodeType === Node.TEXT_NODE ? '#text' : `${(n as Element).tagName}#${(n as Element).id}.${(n as Element).classList[0] ?? ''}`);
function syncNode(a: Node, b: Node, miss: { n: number }) {
  if (a.nodeType === Node.TEXT_NODE) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  const ea = a as Element, eb = b as Element;
  for (const name of TEXT_ATTRS) {
    // «Mi cuenta» lleva al panel del administrador si corresponde (lo decide account())
    // y los enlaces que dependen de la sesión (comprar, dejar reseña) los pone su script
    if (name === 'href' && ea.matches('.nav-account, .mm-account, #buyBtn, #reviewCta')) continue;
    const v = eb.getAttribute(name);
    if (v !== null && ea.getAttribute(name) !== v) ea.setAttribute(name, v);
  }
  if (ea.matches(OWN_PARTS)) return;
  // los hijos se emparejan en orden por etiqueta, id y primera clase; lo que sobre de un lado (algo que agregó
  // un script o una extensión) se salta sin perder el resto
  const kb = kids(b);
  let j = 0;
  for (const c of kids(a)) {
    let k = j;
    while (k < kb.length && key(kb[k]) !== key(c)) k++;
    if (k === kb.length) { miss.n++; continue; }
    syncNode(c, kb[k], miss);
    j = k + 1;
  }
}
function swapLanguage(doc: Document, href: string) {
  const miss = { n: 0 };
  syncNode(document.body, doc.body, miss);
  // si el título no quedó igual al de la otra página, algo no se pudo copiar: se abre la otra página (catch)
  const h1 = (d: Document) => d.querySelector('h1')?.textContent?.replace(/\s+/g, ' ').trim();
  if (h1(document) !== h1(doc)) throw new Error('no se pudieron copiar los textos');
  root.lang = doc.documentElement.lang;
  document.title = doc.title;
  for (const sel of ['meta[name="description"]', 'meta[property="og:title"]', 'meta[property="og:description"]', 'meta[property="og:url"]', 'meta[property="og:locale"]', 'link[rel="canonical"]']) {
    const from = doc.head.querySelector(sel), to = document.head.querySelector(sel);
    for (const name of ['content', 'href']) { const v = from?.getAttribute(name); if (to && v != null) to.setAttribute(name, v); }
  }
  history.replaceState(history.state, '', href + location.hash);
  document.dispatchEvent(new CustomEvent<Document>('lang:change', { detail: doc }));
  if (miss.n) console.info('[Hyro] idioma: partes sin pareja (se dejaron como estaban)', miss.n);
}

/* ---------- Navegación: barra al bajar, menú móvil, tema e idioma ---------- */
function nav() {
  const navEl = $('#nav')!;
  const onScroll = () => navEl.classList.toggle('is-scrolled', scrollY > 40);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const menuBtn = $('#menuBtn')!;
  const setMenu = (open: boolean) => { navEl.classList.toggle('is-open', open); menuBtn.setAttribute('aria-expanded', String(open)); };
  menuBtn.addEventListener('click', () => setMenu(!navEl.classList.contains('is-open')));
  $$('#mobileMenu a').forEach((a) => a.addEventListener('click', () => setMenu(false)));

  $('#themeBtn')!.addEventListener('click', () => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    root.dataset.theme = next;
    try { localStorage.setItem('hyro.theme', next); } catch {}
    document.dispatchEvent(new Event('theme:change'));
  });

  // botón de idioma: cada clic cambia al otro (ES ↔ EN) aquí mismo (swapLanguage): solo cambian los textos.
  // La otra página se trae al pasar el cursor por el botón, para que el cambio sea inmediato. El idioma elegido
  // se recuerda (boot.js lleva a /en/ si corresponde). Si algo falla, se abre la otra página como antes.
  const toggle = $<HTMLAnchorElement>('#langToggle')!;
  let other: Promise<Document> | null = null;
  const fetchOther = () => (other ??= fetch(toggle.getAttribute('href')!)
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); })
    .then((html) => new DOMParser().parseFromString(html, 'text/html')));
  const warm = () => { fetchOther().catch(() => { other = null; }); };
  toggle.addEventListener('pointerenter', warm);
  toggle.addEventListener('focus', warm);
  toggle.addEventListener('click', async (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // abrir en otra pestaña sigue funcionando
    e.preventDefault();
    const href = toggle.getAttribute('href')!;
    try { localStorage.setItem('hyro.lang', toggle.dataset.lang!); sessionStorage.setItem('hyro.lang.now', toggle.dataset.lang!); } catch {}
    try {
      swapLanguage(await fetchOther(), href);
      other = null; // ahora el botón apunta al idioma de antes
    } catch (err) {
      console.warn('[Hyro] idioma', err);
      try { sessionStorage.setItem('hyro.keep', JSON.stringify(here())); } catch {}
      location.href = href;
    }
  });
}

/* ---------- Inicio: gráficas en vivo (grabaciones .hvl de la app); algunos recuadros se turnan ---------- */
function stage() {
  const st = $('#stage')!;
  const pools: Record<string, string[]> = JSON.parse(st.dataset.pools!);
  // los nombres en el idioma de ahora (cambia sin recargar): se leen cada vez
  const names = (): Record<string, string> => JSON.parse(st.dataset.names!);
  const label = (tile: HTMLElement) => {
    const c = $<HTMLCanvasElement>('canvas', tile)!, n = names()[c.dataset.loop!];
    if (!n) return;
    c.setAttribute('aria-label', n);
    $('.tile-name', tile)!.textContent = n;
  };
  document.addEventListener('lang:change', () => $$('[data-slot]', st).forEach(label));
  const theme = () => (root.dataset.theme === 'light' ? 'light' : 'dark');
  // cada canvas reproduce la grabación de su gráfica y tema; al cambiar, el reproductor carga la nueva sin parpadeo
  const load = () => $$<HTMLCanvasElement>('canvas[data-loop]', st).forEach((c) => {
    const url = `/loops/${c.dataset.loop}-${theme()}.hvl`;
    if (c.dataset.hvl !== url) c.dataset.hvl = url;
  });
  load();
  document.addEventListener('theme:change', load);
  mountAll(st as unknown as Document);

  // cada 6 s, un recuadro (por turnos) pasa a la siguiente gráfica de su grupo; solo con el escenario a la vista
  let visible = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(st);
  const slots = Object.keys(pools), step: Record<string, number> = {};
  let turn = 0;
  setInterval(() => {
    if (!visible || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const slot = slots[turn++ % slots.length];
    step[slot] = ((step[slot] ?? 0) + 1) % pools[slot].length;
    const id = pools[slot][step[slot]];
    $$(`[data-slot="${slot}"]`, st).forEach((tile) => {
      $<HTMLCanvasElement>('canvas', tile)!.dataset.loop = id;
      label(tile);
    });
    load();
  }, 6000);
}

/* ---------- Gráficas: el salto desde la búsqueda ----------
   Las filas pasan solas (animación CSS que corre la fila la mitad: una copia). Para mostrar una gráfica se lleva
   su fila al punto en que ella queda al centro, se detiene un momento y se marca. */
function gallery() {
  const box = $('#gallery')!;
  /* Cada fila pasa sola con una animación CSS (corre la mitad: una copia). También se mueve a mano: arrastrando
     (mouse o dedo, con un poco de inercia al soltar) o con el desplazamiento horizontal del trackpad. Moverla a
     mano es correr el tiempo de esa animación, así nunca se acaba ni salta; al soltarla, sigue sola al rato.
     Se detiene mientras el cursor está encima. Sin movimiento (reduced motion) no hay animación: se desliza. */
  type Row = { el: HTMLElement; track: HTMLElement; rev: boolean; hover: boolean; drag: boolean; glide: number; hold: number };
  const rows: Row[] = $$('.gl-row', box).map((el) => ({
    el, track: $('.gl-track', el)!, rev: el.classList.contains('gl-rev'), hover: false, drag: false, glide: 0, hold: 0,
  }));
  const anim = (r: Row) => r.track.getAnimations()[0] as Animation | undefined;
  const sync = (r: Row) => {
    const a = anim(r);
    if (!a) return;
    const stop = r.hover || r.drag || r.glide > 0 || r.hold > 0;
    if (stop && a.playState === 'running') a.pause();
    else if (!stop && a.playState === 'paused') a.play();
  };
  // detenida un rato (después de moverla a mano o de llegar desde la búsqueda) y luego sigue sola
  const holdFor = (r: Row, ms: number) => {
    clearTimeout(r.hold);
    r.hold = window.setTimeout(() => { r.hold = 0; sync(r); }, ms);
    sync(r);
  };
  // corre la fila dx px (positivo: el contenido va a la derecha)
  const nudge = (r: Row, dx: number) => {
    const a = anim(r);
    if (!a) return;
    const D = Number(a.effect?.getTiming().duration) || 1, copy = r.track.scrollWidth / 2 || 1;
    const t = (Number(a.currentTime) || 0) + (r.rev ? 1 : -1) * (dx / copy) * D;
    a.currentTime = ((t % D) + D) % D;
  };
  for (const r of rows) {
    let last = 0, lastT = 0, v = 0;
    r.el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { r.hover = true; sync(r); } });
    r.el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { r.hover = false; sync(r); } });
    r.el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !anim(r)) return;
      cancelAnimationFrame(r.glide);
      r.glide = 0; r.drag = true; v = 0;
      last = e.clientX; lastT = e.timeStamp;
      r.el.classList.add('is-drag');
      sync(r);
      try { r.el.setPointerCapture(e.pointerId); } catch {}
    });
    r.el.addEventListener('pointermove', (e) => {
      if (!r.drag) return;
      const dx = e.clientX - last, dt = Math.max(1, e.timeStamp - lastT);
      nudge(r, dx);
      v = 0.75 * (dx / dt) + 0.25 * v; // px por ms, suavizado
      last = e.clientX; lastT = e.timeStamp;
    });
    const release = () => {
      if (!r.drag) return;
      r.drag = false;
      r.el.classList.remove('is-drag');
      // inercia: sigue con la velocidad del gesto y se frena sola; después, un momento quieta y sigue sola
      let prev = performance.now();
      const step = (now: number) => {
        const dt = Math.min(48, now - prev);
        prev = now;
        nudge(r, v * dt);
        v *= Math.pow(0.93, dt / 16);
        if (Math.abs(v) > 0.03) r.glide = requestAnimationFrame(step);
        else { r.glide = 0; holdFor(r, 1400); }
      };
      r.glide = requestAnimationFrame(step);
      sync(r);
    };
    r.el.addEventListener('pointerup', release);
    r.el.addEventListener('pointercancel', release);
    // trackpad o rueda hacia los lados (o Shift + rueda); la rueda normal sigue bajando la página
    r.el.addEventListener('wheel', (e) => {
      const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (!dx || !anim(r)) return;
      e.preventDefault();
      nudge(r, -dx * (e.deltaMode === 1 ? 16 : 1));
      holdFor(r, 1400);
    }, { passive: false });
  }

  // la búsqueda lleva a una gráfica: su fila la deja al centro, quieta un momento, y la marca
  document.addEventListener('gallery:go', (e) => {
    const tile = $<HTMLElement>(`.gl-tile[data-i="${(e as CustomEvent<number>).detail}"]`, box);
    if (!tile) return;
    const r = rows.find((x) => x.el.contains(tile))!;
    r.el.scrollIntoView({ block: 'center' });
    const a = anim(r);
    if (a) {
      const copy = r.track.scrollWidth / 2, D = Number(a.effect?.getTiming().duration) || 0;
      // cuánto hay que correr la fila (en una copia) para que la gráfica quede al centro de la pantalla
      const shift = tile.offsetLeft + tile.offsetWidth / 2 - r.el.clientWidth / 2;
      const p = (((shift / copy) % 1) + 1) % 1;
      a.currentTime = (r.rev ? 1 - p : p) * D;
      holdFor(r, 3200);
    } else {
      r.el.scrollTo({ left: tile.offsetLeft - (r.el.clientWidth - tile.offsetWidth) / 2 });
    }
    tile.classList.add('is-flash');
    setTimeout(() => tile.classList.remove('is-flash'), 1600);
  });
}

/* ---------- Sesión del cliente (la guarda supabase-js en el login de la app) ---------- */
type Stored = { userId: string; token: string; expiresAt: number };
function storedSession(): Stored | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !/^sb-.+-auth-token$/.test(k)) continue;
      const s = JSON.parse(localStorage.getItem(k) || 'null');
      if (s?.refresh_token && s.user?.id) return { userId: s.user.id, token: s.access_token, expiresAt: Number(s.expires_at) || 0 };
    }
  } catch {}
  return null;
}

// comprar pide la sesión: sin ella se entra (o se crea la cuenta) y se vuelve al checkout con el mismo plan
const checkoutUrl = (planId: string) => {
  const to = `/checkout?plan=${encodeURIComponent(planId)}`;
  return storedSession() ? to : `/login?next=${encodeURIComponent(to)}`;
};

/* «Mi cuenta» en la barra: la foto del cliente (la última guardada al instante y luego la de Supabase) y, si es
   administrador, el enlace lleva a su panel. Mismas claves que la app (src/lib/landingSession.ts). */
function account() {
  const s = storedSession();
  const link = $<HTMLAnchorElement>('.nav-account');
  const photo = link ? $<HTMLImageElement>('img', link) : null;
  if (!s || !link || !photo) return;
  const show = (url: string | null) => {
    const ok = Boolean(url && /^https:\/\//.test(url));
    if (ok) photo.src = url!; else photo.removeAttribute('src');
    photo.hidden = !ok;
    link.classList.toggle('has-photo', ok);
  };
  const toAdmin = (isAdmin: boolean) => {
    const href = isAdmin ? '/admin' : '/cuenta/biblioteca';
    $$<HTMLAnchorElement>('.nav-account, .mm-account').forEach((a) => a.setAttribute('href', href));
  };
  photo.addEventListener('error', () => show(null));
  try {
    const cached = JSON.parse(localStorage.getItem('hyro.profile') || 'null');
    if (cached?.id === s.userId) show(cached.avatarUrl);
    toAdmin(localStorage.getItem('hyro.admin') === s.userId);
  } catch {}
  // con el token vencido no se consulta: la app lo renueva al entrar y deja la foto al día
  if (!s.token || s.expiresAt * 1000 < Date.now()) return;
  fetchAccount(s.userId, s.token).then((a) => {
    show(a.avatarUrl);
    try {
      localStorage.setItem('hyro.profile', JSON.stringify({ id: s.userId, name: a.name, avatarUrl: a.avatarUrl }));
      if (a.isAdmin !== null) {
        toAdmin(a.isAdmin);
        if (a.isAdmin) localStorage.setItem('hyro.admin', s.userId); else localStorage.removeItem('hyro.admin');
      }
    } catch {}
  }).catch(() => {});
}

/* ---------- Compra: plan elegido en el ticket ---------- */
function buy() {
  const fs = $<HTMLFieldSetElement>('#buyPlans')!;
  type T = { names: Record<string, string>; keyShort: string[]; months: string[]; invoice: string; preparing: string };
  let t = JSON.parse(fs.dataset.i18n!) as T;
  let plans: Plan[] = JSON.parse(fs.dataset.plans!);
  const btn = $<HTMLAnchorElement>('#buyBtn')!, label = $('.tk-cta-label', btn)!;
  const ticket = $('#ticket')!;

  const render = () => {
    const id = $<HTMLInputElement>('input[name="plan"]:checked', fs)?.value;
    const p = plans.find((x) => x.id === id) || plans[0];
    const price = priceParts(p.price);
    $('#tkNo')!.textContent = `${t.invoice} ${invoiceNo(p)}`;
    $('#tkPlan')!.textContent = planName(p, t.names);
    $('#tkKeys')!.textContent = String(p.keys).padStart(2, '0');
    $('#tkDate')!.textContent = ticketDate(t.months);
    $('#tkInt')!.textContent = price.int;
    $('#tkDec')!.textContent = '.' + price.dec;
    const code = barcodeText(p);
    $('#barcode')!.setAttribute('d', barcodePath(code));
    $('#barcodeTxt')!.textContent = code;
    btn.href = checkoutUrl(p.id);
    notch();
  };
  // muescas del ticket a la altura del corte
  const notch = () => {
    const perf = $('#tkPerf')!;
    ticket.style.setProperty('--notch-y', `${perf.offsetTop + perf.offsetHeight / 2}px`);
  };
  const buildPlans = () => {
    const tpl = $('.bp', fs)!;
    const current = $<HTMLInputElement>('input[name="plan"]:checked', fs)?.value;
    const nodes = plans.map((p, i) => {
      const n = tpl.cloneNode(true) as HTMLElement;
      const input = $<HTMLInputElement>('input', n)!;
      input.value = p.id;
      input.checked = current ? p.id === current : i === 0;
      $('.bp-keys', n)!.textContent = `${p.keys} ${t.keyShort[p.keys === 1 ? 0 : 1]}`;
      $('.bp-name', n)!.textContent = planName(p, t.names);
      const pp = priceParts(p.price);
      $('.bp-price', n)!.textContent = `$${pp.int}.${pp.dec}`;
      return n;
    });
    fs.replaceChildren(...nodes);
    if (!$('input:checked', fs)) $<HTMLInputElement>('input', fs)!.checked = true;
  };

  fs.addEventListener('change', render);
  addEventListener('resize', notch);
  document.fonts?.ready.then(notch);
  render();
  // otro idioma: los nombres de los planes y el ticket se vuelven a armar con sus textos
  document.addEventListener('lang:change', () => {
    t = JSON.parse(fs.dataset.i18n!) as T;
    buildPlans();
    render();
  });

  // precios del panel admin, por si cambiaron después de publicar
  fetchPlans().then((next) => {
    if (!next.length || JSON.stringify(next) === JSON.stringify(plans)) return;
    plans = next;
    buildPlans();
    render();
  }).catch((e) => console.warn('[Hyro] precios', e.message));

  btn.addEventListener('click', (e) => {
    if (btn.classList.contains('is-loading')) { e.preventDefault(); return; }
    btn.dataset.label = label.textContent ?? '';
    btn.classList.add('is-loading');
    btn.setAttribute('aria-busy', 'true');
    label.textContent = t.preparing;
  });
  // al volver con «atrás», el botón vuelve a su estado normal
  addEventListener('pageshow', () => {
    if (!btn.classList.contains('is-loading')) return;
    btn.classList.remove('is-loading');
    btn.removeAttribute('aria-busy');
    label.textContent = btn.dataset.label ?? '';
  });
}

/* ---------- Reseñas: se refrescan desde Supabase ---------- */
function reviews() {
  const cta = $<HTMLAnchorElement>('#reviewCta');
  const ctaStatus = $('#reviewCtaStatus');
  const box = $('#reviews')!;
  const star = $<HTMLTemplateElement>('#starTpl')!.content.firstElementChild!;
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  const initials = (n: string | null) => (n || 'H').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const card = (r: Review) => {
    const fig = document.createElement('figure');
    fig.className = 'rv';
    const stars = document.createElement('div');
    stars.className = 'rv-stars';
    stars.setAttribute('role', 'img');
    stars.setAttribute('aria-label', `${r.rating}/5`);
    for (let n = 1; n <= 5; n++) {
      const s = star.cloneNode(true) as SVGElement;
      if (n > r.rating) s.classList.add('off');
      stars.append(s);
    }
    fig.append(stars);
    // con Instagram: su @usuario enlazado a su perfil (el icono se copia del que ya dibujó el build)
    const ig = r.instagram && /^[A-Za-z0-9._]{1,30}$/.test(r.instagram) ? r.instagram : null;
    const who = ig
      ? `<a class="rv-ig" href="https://instagram.com/${ig}" target="_blank" rel="noopener noreferrer">${igIcon}@${esc(ig)}</a>`
      : `<b>${esc(r.name || box.dataset.anon!)}</b>`;
    fig.insertAdjacentHTML('beforeend',
      `<blockquote class="rv-q">“${esc(r.text)}”</blockquote><figcaption class="rv-who"><span class="rv-av">${r.avatarUrl ? `<img src="${esc(r.avatarUrl)}" alt="" width="40" height="40" loading="lazy">` : esc(initials(r.name))}</span><span>${who}<small>${esc(box.dataset.verified!)}</small></span></figcaption>`);
    return fig;
  };
  const igIcon = $('#igTpl') ? ($<HTMLTemplateElement>('#igTpl')!.innerHTML) : '';

  /* Una reseña a la vez, del mismo tamaño (todas apiladas en la misma celda): si hay varias, cada 7 s pasa a la
     siguiente con un fundido; se detiene con el cursor encima o con el foco dentro, y se pasan con las flechas. */
  const nav = $('.rv-nav'), count = $('.rv-count');
  let at = 0, timer = 0;
  const cards = () => $$<HTMLElement>('.rv:not(.rv-empty)', box);
  const show = (k: number) => {
    const list = cards();
    if (!list.length) return;
    at = (k + list.length) % list.length;
    list.forEach((c, i) => {
      c.classList.toggle('is-on', i === at);
      c.toggleAttribute('inert', i !== at);
    });
    if (count) count.textContent = `${at + 1} / ${list.length}`;
  };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const stop = () => { clearInterval(timer); timer = 0; };
  const play = () => {
    stop();
    if (cards().length > 1 && !reduced.matches) timer = window.setInterval(() => { if (!document.hidden) show(at + 1); }, 7000);
  };
  const setup = () => {
    const n = cards().length;
    if (nav) nav.hidden = n < 2;
    box.classList.toggle('is-rotating', n > 1);
    show(Math.min(at, Math.max(0, n - 1)));
    play();
  };
  nav?.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-step]');
    if (!b) return;
    show(at + Number(b.dataset.step));
    play();
  });
  const stage = $('.rv-stage');
  stage?.addEventListener('pointerenter', stop);
  stage?.addEventListener('pointerleave', play);
  stage?.addEventListener('focusin', stop);
  stage?.addEventListener('focusout', play);
  setup();
  let shown: Review[] | null = null; // las que trajo Supabase (para repintarlas si cambia el idioma)
  const paint = (list: Review[]) => {
    shown = list;
    if (!list.length) { box.innerHTML = `<p class="rv rv-empty">${esc(box.dataset.empty!)}</p>`; setup(); return; }
    box.replaceChildren(...list.map(card));
    setup();
  };
  const refresh = () => fetchReviews().then(paint).catch((e) => console.warn('[Hyro] reseñas', e.message));
  void refresh();
  const loadEditor = async (userId: string) => {
    const editor = await import('./review-editor');
    return { open: editor.openReviewEditor, prepared: await editor.prepareReviewEditor(userId) };
  };
  let preload: { userId: string; expiresAt: number; promise: ReturnType<typeof loadEditor> } | null = null;
  const prepare = (userId: string) => {
    if (preload?.userId === userId && preload.expiresAt > Date.now()) return preload.promise;
    const promise = loadEditor(userId);
    preload = { userId, expiresAt: Date.now() + 30_000, promise };
    void promise.then(({ prepared }) => {
      if (typeof prepared === 'string' && preload?.promise === promise) preload = null;
    }, () => {
      if (preload?.promise === promise) preload = null;
    });
    return promise;
  };
  const warmEditor = () => {
    const session = storedSession();
    if (session && !cta?.hasAttribute('aria-busy') && cta?.getAttribute('aria-expanded') !== 'true') void prepare(session.userId);
  };
  if (cta) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      warmEditor();
    }, { rootMargin: '600px' });
    observer.observe(cta);
    cta.addEventListener('pointerenter', warmEditor);
  }
  let feedbackTimer: number | undefined;
  const feedback = (key?: 'opening' | 'ineligible' | 'openError' | 'saved' | 'deleted') => {
    if (!ctaStatus) return;
    window.clearTimeout(feedbackTimer);
    ctaStatus.textContent = key ? useDict(lang()).rev[key] : '';
    if (key === 'saved' || key === 'deleted') {
      feedbackTimer = window.setTimeout(() => { ctaStatus.textContent = ''; }, 4000);
    }
  };
  cta?.addEventListener('click', async (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const session = storedSession();
    if (!session) return;
    event.preventDefault();
    if (cta.hasAttribute('aria-busy') || cta.getAttribute('aria-expanded') === 'true') return;
    cta.setAttribute('aria-busy', 'true');
    feedback('opening');
    try {
      const pending = prepare(session.userId);
      if (preload?.promise === pending) preload = null;
      const { open, prepared } = await pending;
      feedback();
      if (storedSession()?.userId !== session.userId || prepared === 'signed-out') {
        location.assign(cta.href);
      } else if (prepared === 'ineligible') {
        feedback('ineligible');
      } else {
        open(cta, prepared, (review) => {
          feedback(review ? 'saved' : 'deleted');
          void refresh();
        });
      }
    } catch (error) {
      console.warn('[Hyro] formulario de reseña', error);
      feedback('openError');
    } finally {
      cta.removeAttribute('aria-busy');
    }
  });
  // otro idioma: las mismas reseñas con sus rótulos («Cliente verificado»…); sin Supabase, las de la otra página
  document.addEventListener('lang:change', (e) => {
    if (shown) paint(shown);
    else { box.innerHTML = (e as CustomEvent<Document>).detail.querySelector('#reviews')?.innerHTML ?? box.innerHTML; setup(); }
  });
}

/* ---------- Anuncios de /admin/anuncios (ubicación «Landing») ----------
   El build ya los trae; aquí se vuelven a leer (para que publicar o retirar uno no espere a publicar la web) y
   se pueden cerrar: el cerrado no vuelve a salir en esta visita. */
function announce() {
  const box = $('#announce')!;
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  const items = () => $$<HTMLElement>('.announce-item', box);
  // El inicio reserva la altura total. Los saltos entre secciones reservan solo las franjas fijas.
  const measure = () => {
    let total = 0, fixed = 0;
    for (const item of items()) {
      const height = item.offsetHeight;
      total += height;
      if (item.dataset.sticky !== 'false') fixed += height;
    }
    root.style.setProperty('--ann-h', `${total}px`);
    root.style.setProperty('--fixed-ann-h', `${fixed}px`);
  };
  const observer = new ResizeObserver(measure);
  const watchItems = () => {
    observer.disconnect();
    observer.observe(box);
    items().forEach((item) => observer.observe(item));
    measure();
  };
  const paint = (list: Announcement[]) => {
    box.innerHTML = list.map((a) => `<p class="announce-item" data-id="${esc(a.id)}" data-tone="${a.tone}" data-sticky="${a.sticky}">${a.badge ? `<span class="announce-badge">${esc(a.badge)}</span>` : ''}<span class="announce-text"><b>${esc(a.title)}</b>${a.body ? `<span>${richHtml(a.body)}</span>` : ''}</span>${a.countdown ? `<span class="announce-count" role="timer" aria-live="off" data-ends="${esc(a.endsAt!)}"><span></span> <b></b></span>` : ''}</p>`).join('');
    tick();
    watchItems();
  };
  const pad = (value: number) => String(value).padStart(2, '0');
  const tick = () => {
    const now = Date.now();
    const label = useDict(lang()).a11y.ends;
    let expired = false;
    $$<HTMLElement>('.announce-count', box).forEach((c) => {
      const left = Date.parse(c.dataset.ends!) - now;
      if (!(left > 0)) {
        const item = c.closest('.announce-item');
        if (item) {
          observer.unobserve(item);
          item.remove();
          expired = true;
        }
        return;
      }
      const seconds = Math.ceil(left / 1000);
      const days = Math.floor(seconds / 86400);
      const hours = Math.floor(seconds / 3600) % 24;
      const minutes = Math.floor(seconds / 60) % 60;
      const value = `${days ? `${days} D ` : ''}${days || hours ? `${pad(hours)} H ` : ''}${pad(minutes)} M ${pad(seconds % 60)} S`;
      const prefix = c.querySelector('span')!, time = c.querySelector('b')!;
      if (prefix.textContent !== label) prefix.textContent = label;
      if (time.textContent !== value) time.textContent = value;
    });
    box.hidden = !$('.announce-item', box);
    if (expired) measure();
  };
  setInterval(tick, 1000);
  document.addEventListener('lang:change', tick);
  tick();
  watchItems();
  fetchAnnouncements().then(paint).catch((e) => console.warn('[Hyro] anuncios', e.message));
}

/* ---------- Secciones que el admin ocultó: la misma regla del build, pero con lo último del panel ---------- */
function sections() {
  const style = $('#hiddenSections');
  if (!style) return;
  fetchHiddenSections().then((ids) => { style.textContent = hiddenCss(ids); }).catch((e) => console.warn('[Hyro] secciones', e.message));
}

/* ---------- Newsletter ---------- */
function newsletter() {
  const form = $<HTMLFormElement>('#newsForm')!, input = $<HTMLInputElement>('#newsEmail')!, consent = $<HTMLInputElement>('#newsConsent')!;
  const msg = $('#newsMsg')!, btn = $<HTMLButtonElement>('button[type="submit"]', form)!;
  const say = (text: string, err = false) => { msg.textContent = text; msg.classList.toggle('err', err); };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const m = JSON.parse(form.dataset.msg!) as Record<'ok' | 'err' | 'consent' | 'fail', string>; // del idioma de ahora
    const email = input.value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { say(m.err, true); input.focus(); return; }
    if (!consent.checked) { say(m.consent, true); consent.focus(); return; }
    btn.disabled = true;
    try {
      await subscribe(email, lang());
      say(m.ok);
      form.reset();
    } catch {
      say(m.fail, true);
    } finally {
      btn.disabled = false;
    }
  });
}

/* ---------- Búsqueda ---------- */
function search() {
  const box = $('#search')!, input = $<HTMLInputElement>('#searchInput')!, list = $('#searchResults')!;
  type Entry = { t: string; s: string; tag: string; href: string; i?: number };
  let index: Entry[] = JSON.parse(box.dataset.index!);
  document.addEventListener('lang:change', () => { index = JSON.parse(box.dataset.index!); });
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  let results: Entry[] = [];
  let active = 0;

  const open = () => { box.hidden = false; root.classList.add('is-search'); input.value = ''; draw(); input.focus(); };
  const close = () => { box.hidden = true; root.classList.remove('is-search'); };
  const pick = (r: Entry) => {
    close();
    location.hash = r.href;
    if (r.i !== undefined) document.dispatchEvent(new CustomEvent(r.href === '#accion' ? 'tour:go' : 'gallery:go', { detail: r.i }));
  };
  const mark = (text: string, q: string) => {
    if (!q) return esc(text);
    const k = norm(text).indexOf(q);
    return k < 0 ? esc(text) : esc(text.slice(0, k)) + '<mark>' + esc(text.slice(k, k + q.length)) + '</mark>' + esc(text.slice(k + q.length));
  };
  function draw() {
    const q = norm(input.value.trim());
    // sin las de secciones que el admin ocultó
    const shown = index.filter((r) => { const el = document.querySelector(r.href); return !el || getComputedStyle(el).display !== 'none'; });
    results = q ? shown.filter((r) => norm(r.t + ' ' + r.s).includes(q)).slice(0, 12) : shown.filter((r) => r.tag === shown[0]?.tag);
    active = 0;
    if (!results.length) { list.innerHTML = `<li class="sr-empty">${esc(box.dataset.empty!)} «${esc(input.value)}»</li>`; return; }
    list.innerHTML = (q ? '' : `<li class="sr-head">${esc(box.dataset.suggest!)}</li>`) +
      results.map((r, k) => `<li class="sr-item${k === 0 ? ' is-active' : ''}" role="option" data-k="${k}"><b>${mark(r.t, q)}</b><small>${esc(r.tag)} · ${esc(r.s)}</small></li>`).join('');
  }
  const setActive = (k: number) => {
    active = (k + results.length) % results.length;
    $$('.sr-item', list).forEach((li, n) => li.classList.toggle('is-active', n === active));
    $$('.sr-item', list)[active]?.scrollIntoView({ block: 'nearest' });
  };

  $('#searchBtn')!.addEventListener('click', open);
  $$('[data-close]', box).forEach((b) => b.addEventListener('click', close));
  input.addEventListener('input', draw);
  list.addEventListener('click', (e) => {
    const li = (e.target as Element).closest<HTMLElement>('.sr-item');
    if (li) pick(results[+li.dataset.k!]);
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && box.hidden && !(e.target as Element).closest('input, textarea'))) { e.preventDefault(); open(); return; }
    if (box.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Enter' && results[active]) { e.preventDefault(); pick(results[active]); }
  });
}

/* ---------- Cambio de idioma: la otra página abre donde estabas ---------- */
// la sección que se está viendo (la última cuyo borde de arriba ya pasó bajo la barra), cuánto se bajó dentro
// de ella y el paso de «Así funciona»
function here() {
  const top = scrollY + ($('#nav')?.offsetHeight ?? 0) + 1;
  const marks = $$<HTMLElement>('main section[id], #funciones, footer[id]').filter((s) => s.offsetTop <= top);
  const at = marks.sort((a, b) => b.offsetTop - a.offsetTop)[0];
  const card = Number($('#tour')?.dataset.card ?? 0); // tarjeta de «Así funciona» (también las de entrada)
  return at ? { id: at.id, offset: scrollY - at.offsetTop, card } : { id: '', offset: scrollY, card };
}
// Solo si el cambio de idioma tuvo que abrir la otra página (swapLanguage falló): vuelve al mismo lugar y paso.
function keepPlace() {
  let saved: { id: string; offset: number; card: number } | null = null;
  try { saved = JSON.parse(sessionStorage.getItem('hyro.keep') || 'null'); sessionStorage.removeItem('hyro.keep'); } catch {}
  if (!saved) return;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (saved.card > 0) document.dispatchEvent(new CustomEvent('tour:card', { detail: saved.card }));
  const go = () => {
    const at = saved!.id ? document.getElementById(saved!.id) : null;
    scrollTo({ top: (at ? at.offsetTop : 0) + saved!.offset, behavior: 'instant' });
  };
  go();
  document.fonts?.ready.then(go);
  addEventListener('load', go, { once: true });
}

/* ---------- Rendimiento: lo que no está en pantalla no se pinta ----------
   Enciende content-visibility en las secciones de abajo (ver global.css) cuando la página ya cargó con sus
   fuentes: para entonces el navegador ya midió cada sección y recuerda su alto real. */
function lazyPaint() {
  const loaded = document.readyState === 'complete' ? Promise.resolve() : new Promise((r) => addEventListener('load', r, { once: true }));
  Promise.all([document.fonts?.ready, loaded]).then(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('is-cv')));
  });
}

safe('nav', nav);
safe('account', account);
safe('stage', stage);
safe('tour', tour);
safe('gallery', gallery);
safe('buy', buy);
safe('reviews', reviews);
safe('newsletter', newsletter);
safe('search', search);
safe('keepPlace', keepPlace);
safe('lazyPaint', lazyPaint);
safe('announce', announce);
safe('sections', sections);
