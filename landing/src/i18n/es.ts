import { GRAPH_COUNT } from '../data/gallery';
// Textos en español (idioma por defecto, en la raíz del sitio).
const es = {
  meta: {
    title: 'Hyro Visuals',
    description: `Visualizador de audio en tiempo real para Windows y macOS. ${GRAPH_COUNT} gráficas que reaccionan a tu música. Pago único, sin suscripciones.`,
    locale: 'es_LA',
  },
  a11y: {
    skip: 'Saltar al contenido', mainnav: 'Principal', lang: 'Cambiar idioma', theme: 'Cambiar tema', menu: 'Menú', search: 'Buscar',
    layout: 'Distribución', galtype: 'Tipo de gráfica', gallist: 'Gráficas', sections: 'Secciones', ends: 'Termina en', close: 'Cerrar', prev: 'Anterior', next: 'Siguiente',
  },
  nav: {
    features: 'Funciones', graphs: 'Gráficas', action: 'En acción', reviews: 'Reseñas', faq: 'Preguntas', pricing: 'Adquirir',
    login: 'Iniciar sesión', signup: 'Crear cuenta', account: 'Mi cuenta',
  },
  ticker: ['Pago único', 'Acceso de por vida', 'Windows y Mac', 'Para productores, DJs y creadores', `${GRAPH_COUNT} gráficas de audio`],
  hero: {
    t0: 'No es otro visuals, es', t1a: 'El', t1b: 'mejor', t2: 'de la industria',
    lead: 'Quédate con los mismos visuales de siempre o elige algo que marque la diferencia. Tú decides cómo se ve tu música.',
    cta: 'Obtener Hyro Visuals', cta2: 'Míralo en acción',
  },
  stage: { live: 'En vivo' },
  feat: {
    live: 'En vivo · 30 fps', caption: 'en vivo, no es un vídeo: los trazos reales de la app',
    // tres datos bajo las gráficas del inicio: [número, qué es, frase, sección a la que lleva]
    items: [
      [`${GRAPH_COUNT}`, 'gráficas', 'Medidores, espectros y visuales que bailan con tu música.', '#graficas'],
      ['0', 'ventanas tapadas', 'La franja vive arriba y tus apps se acomodan solas debajo.', '#accion'],
      ['1', 'solo pago', 'Licencia de por vida para Windows y Mac. Sin suscripciones.', '#comprar'],
    ] as [string, string, string, string][],
  },
  act: {
    eyebrow: 'En acción', t1: 'Así funciona', t2: 'Hyro Visuals', lead: 'Mira todo lo que puedes hacer con él.',
    // El recorrido es un plano del programa en dos vistas (como el de un equipo): primero en tu pantalla y luego
    // su panel de ajustes. Cada vista tiene su tarjeta de entrada; los pasos van en el orden del recorrido.
    views: [
      ['En tu pantalla', 'Hyro vive en el borde de arriba de tu monitor, sobre tu DAW, y se acomoda a lo que tengas abierto.'],
      ['Panel de ajustes', 'Un solo panel para elegir tus gráficas, su temática, su paleta y cómo reaccionan al audio.'],
    ] as [string, string][],
    // los 7 primeros pasos son de la pantalla y los 10 siguientes, del panel (ver VIEWS en Tour.astro)
    steps: [
      ['Franja', 'Vive en el borde de arriba, siempre visible y sin tapar tu DAW. Tú eliges su altura.'],
      ['Barra de la franja', 'Pasa el cursor por la franja: fíjala sobre todo, llévala arriba, ábrela en pantalla completa o cambia de modo.'],
      ['Ajustar automáticamente', 'Tus aplicaciones se acomodan solas debajo de la franja para que nada quede tapado.'],
      ['Arrastra una gráfica', 'Arrastra cualquier gráfica fuera de la franja y se convierte en su propia ventana.'],
      ['Modo Pantallas', 'Una franja en cada monitor, cada una con sus propias gráficas.'],
      ['Modo individual', 'Un clic y cada gráfica sale a su propia ventana; colócalas donde quieras.'],
      ['Modo cuadrícula', 'Las gráficas se ordenan en filas y llenan toda la ventana.'],
      ['Espectros y gráficas', `${GRAPH_COUNT} gráficas: activa y quita las que quieras; se reparten solas en la franja.`],
      ['Ajustes individuales', 'Cada gráfica tiene sus propios ajustes: color, fondo, sensibilidad, transientes, grosor, velocidad o dirección.'],
      ['Temática', 'Diez temáticas que cambian el carácter de todas las gráficas con un clic.'],
      ['Paleta', 'Doce paletas, o tu propio color principal y secundario.'],
      ['Modo', 'Space White, Space Dark o Space Black, según tu sistema o con tu propio fondo.'],
      ['Respuesta al audio', 'Sensibilidad, movimiento y suavizado: cuánto reaccionan los visuales, sin alterar la lectura de los medidores.'],
      ['Presets', 'Guarda tus combinaciones, cámbialas desde la lista y exporta o importa presets para compartirlos.'],
      ['Visual aleatorio', 'Gráficas, temática y colores al azar; vuelve atrás si te gustaba el anterior.'],
      ['Captura del audio', 'Escucha el audio del sistema, una entrada de tu interfaz o un archivo.'],
      ['Optimización', 'Limita las gráficas a 30 fps para ahorrar procesador y batería.'],
    ] as [string, string][],
  },
  // Rótulos del dibujo del programa en «Así funciona»: los mismos textos que muestra la app.
  mk: {
    sourceTitle: 'Fuente de audio', stop: 'Detener audio',
    sources: [['Audio del sistema', 'Música y sonido de tus aplicaciones'], ['Micrófono o interfaz', 'Selecciona una entrada de audio'], ['Abrir archivo', 'WAV, MP3, FLAC, OGG o M4A']] as [string, string][],
    sourceNames: ['Audio del sistema', 'Focusrite USB', 'groove.wav'],
    screens: 'Pantallas', perScreen: 'Franjas por monitor', lang: 'ES', random: 'Visual aleatorio', license: 'Administrar mi licencia',
    general: 'Ajustes generales', theme: 'Temática',
    themes: ['Original', 'Vintage', 'Espacial', 'Constelación', 'Plano técnico', 'Fósforo', 'Brutalismo', 'Arcade', 'Análogo', 'Navidad'],
    mode: 'Modo', modes: ['Space White', 'Space Dark', 'Space Black', 'Según sistema', 'Personalizado'], background: 'Fondo',
    optim: 'Optimización', optimTitle: 'Limitar las gráficas a 30 fps', optimDesc: 'Reduce el uso del procesador y la batería; el movimiento se ve un poco menos fluido.',
    palette: 'Paleta', palettes: ['Paleta original', 'Live', 'Salvia', 'Ámbar', 'Lavanda', 'Glaciar', 'Rosa nocturna', 'Océano', 'Terracota', 'Papel', 'Marfil', 'Nube', 'Flor'],
    primary: 'Principal', secondary: 'Secundario',
    strip: 'Franja', stripHeight: 'Altura de la franja',
    autofit: 'Ajustar automáticamente aplicaciones en uso', autofitDesc: 'Las demás ventanas se acomodan debajo de la franja para que nada quede tapado.',
    collection: 'Espectros y gráficas', search: 'Buscar gráfica por nombre', custom: 'Personalizado',
    response: 'Respuesta al audio', sliders: [['Sensibilidad', '+1.5 dB'], ['Movimiento', '1.50×'], ['Suavizado del espectro', '95%']] as [string, string][],
    presets: 'Presets', activePreset: 'Preset activo', newPreset: 'Mi preset',
    saveChanges: 'Guardar cambios', saveNew: 'Guardar nuevo preset', import: 'Importar', export: 'Exportar', unsaved: 'Cambios sin guardar',
    presetName: 'Nombre del preset', cancel: 'Cancelar', exportTitle: 'Exportar presets', selectAll: 'Seleccionar todos', imported: 'Presets importados',
    // ventanita de cada gráfica
    generalStyle: 'Temática general', color: 'Color', thickness: 'Grosor', glow: 'Halo', useGeneral: 'Usar ajustes generales',
    realLevel: 'Este medidor conserva el nivel real del audio.', generalBg: 'General',
    sensitivity: 'Sensibilidad individual', look: 'Apariencia', looks: ['Original', 'Clásico', 'Moderno'], scale: 'Escala', scales: ['Adaptable', 'Curvo', 'Recto'],
    needleTrail: 'Estela de la aguja', direction: 'Dirección', directions: ['Auto', 'Horizontal', 'Vertical'], speed: 'Velocidad de movimiento',
    transients: 'Transientes', shape: 'Forma', shapes: ['Círculo', 'Rectángulo'],
    // barra de la franja (al pasar el cursor)
    bar: { pin: 'Siempre visible sobre otras aplicaciones', top: 'Colocar arriba', full: 'Pantalla completa', individual: 'Modo individual', grid: 'Cambiar a cuadrícula', presets: 'Cambiar de preset', customize: 'Personalizar' },
    // vista «En tu pantalla»: el DAW y las demás aplicaciones
    returnStrip: 'Volver a franja', replaceGraph: 'Remplazar gráfica', removeGraph: 'Quitar gráfica',
    session: 'Mirame · 140 BPM', mixer: 'Mezclador', range: '64–288 px', synth: 'Sintetizador', samples: 'Samples', searchSamples: 'Buscar sonidos',
    menu: ['Archivo', 'Edición', 'Crear', 'Vista', 'Opciones', 'Ayuda'],
    collections: 'Colecciones', colorTags: ['Favoritos', 'Naranja', 'Amarillo', 'Azul', 'Morado'],
    categories: 'Categorías', categoryList: ['Todo', 'Sonidos', 'Baterías', 'Instrumentos', 'Efectos de audio', 'Efectos MIDI', 'Samples'],
  },
  gal: {
    eyebrow: 'Gráficas', t1: 'Una gráfica', t2: 'para cada oído',
    lead: 'Medidores que no mienten y visuales que bailan con tu música: cada foto es la gráfica real de la app.',
    meter: 'Medición', wave: 'Espectro y onda', gen: 'Generativas',
  },
  rev: {
    eyebrow: 'Reseñas', t1: 'Lo que dicen', t2: 'los productores', lead: 'Productores que ya tienen Hyro Visuals abierto en cada sesión.',
    verified: 'Cliente verificado', anon: 'Cliente de Hyro',
    empty: 'Todavía no hay reseñas. Los clientes pueden dejar la suya desde su biblioteca.', error: 'No pudimos cargar las reseñas.',
    ctaT: '¿Ya lo usas?', ctaD: 'Comparte tu experiencia con Hyro Visuals con otros productores.', cta: 'Dejar mi reseña',
    ineligible: 'Necesitas una compra verificada y una licencia activa para dejar tu reseña.',
    opening: 'Abriendo el formulario…',
    openError: 'No se pudo abrir el formulario. Inténtalo de nuevo.',
    saved: 'Guardamos tu reseña.', deleted: 'Eliminamos tu reseña.',
  },
  faq: {
    eyebrow: 'Ayuda', t1: 'Preguntas', t2: 'frecuentes', lead: 'Todo lo que necesitas saber antes de instalarlo.', min: 'Requisitos mínimos',
    cols: [
      [
        { q: '¿Cuándo recibo mi clave y los instaladores?', a: 'Al instante. En cuanto se confirma el pago, tu clave de activación y los instaladores para Windows y macOS aparecen en la biblioteca de tu cuenta, listos para descargar y activar.' },
        { q: '¿Puedo volver a descargar los instaladores?', a: 'Sí. Entra a tu cuenta y en tu biblioteca encontrarás tu producto con los instaladores de la última versión, listos para descargarlos de nuevo cuando los necesites, por ejemplo al cambiar de equipo o al reinstalar.' },
        { q: '¿HYRO funciona en Windows y macOS?', a: 'Sí. Hay instaladores para Windows 10 y 11 de 64 bits y para macOS 14.2 o posterior, tanto en Mac con Apple Silicon como con Intel.' },
        { q: '¿En cuántos equipos puedo usar la licencia?', a: 'Cada clave activa un equipo a la vez. Personal incluye 1 clave y Equipos incluye 3. Si cambias de computadora, desvincula la anterior y activa la nueva.' },
        { q: '¿Necesito configurar algo para que escuche mi música?', a: 'No. Hyro Visuals escucha el audio del sistema en cuanto se abre. En macOS 14.2 o posterior solo tienes que autorizar la grabación de audio del sistema la primera vez. También puedes elegir una entrada de tu interfaz o un archivo.' },
      ],
      [
        { q: 'Requisitos para Windows', spec: [['Sistema', 'Windows 10 o Windows 11 de 64 bits.'], ['Procesador', 'Intel o AMD de 64 bits.'], ['Memoria', '8 GB de RAM.'], ['Almacenamiento', '500 MB libres.']], rec: ['Recomendado', 'Windows 11 y 16 GB de RAM para usar Hyro junto con tu DAW y otras aplicaciones.'] },
        { q: 'Requisitos para Mac', spec: [['Sistema', 'macOS Sonoma 14.2 o posterior.'], ['Procesador', 'Intel de 64 bits o Apple Silicon.'], ['Memoria', '8 GB de RAM.']], rec: ['Recomendado', 'Apple Silicon y 16 GB de RAM para usar Hyro junto con tu DAW y otras aplicaciones.'] },
        { q: '¿Mis archivos o mi audio se suben a algún servidor?', a: 'No. Todo el procesamiento ocurre en tu equipo. Hyro Visuals no sube archivos, no graba tu pantalla y no incluye analítica. Solo se conecta para validar tu licencia.' },
        { q: '¿Puedo guardar y compartir mis ajustes?', a: 'Sí. Guarda tus combinaciones como presets y expórtalas o impórtalas como archivo para compartirlas con otros productores.' },
        { q: '¿Es una suscripción?', a: 'No. Pagas una sola vez y la licencia es tuya de por vida.' },
        { q: '¿Cuál es la diferencia entre Personal y Equipos?', a: 'Solo la cantidad de claves de activación. Personal incluye 1 clave y Equipos incluye 3 claves independientes, administradas desde tu cuenta. Las funciones son exactamente las mismas.' },
      ],
    ] as FaqItem[][],
  },
  ribbonA: ['Para productores', 'DJs', 'Creadores'],
  ribbonB: ['Un solo pago', 'Acceso de por vida'],
  buy: {
    eyebrow: 'Licencia', t1: 'Adquiérelo', t2: 'hoy',
    lead: 'Pago único y licencia de por vida. Todos los planes incluyen todo: solo cambia la cantidad de claves.',
    choose: 'Elige tu licencia', feats: [`${GRAPH_COUNT} gráficas`, 'Windows y macOS', 'Pago único'],
    incl: [`${GRAPH_COUNT} gráficas, de los medidores a las generativas`, 'Instaladores para Windows y macOS', 'Actualizaciones de por vida', 'Tus claves y descargas en tu cuenta', 'Sin suscripciones'],
    lifetime: 'De por vida', software: 'Licencia de software', invoiceNo: 'N.º',
    licl: 'Licencia', date: 'Fecha', keysl: 'Claves', os: 'Sistema', total: 'Total', once: 'Pago único',
    cta: 'Comprar ahora', preparing: 'Preparando tu compra…', secure: 'Pago seguro',
    plan: { personal: 'Personal', equipos: 'Equipos' } as Record<string, string>,
    keyShort: ['clave', 'claves'], months: ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'],
  },
  foot: {
    t1: '¿Listo para ver', t2: 'tu sonido?', mascot: 'Mascota de Hyro Visuals',
    map: 'Mapa del sitio', home: 'Inicio', buy: 'Comprar',
    terms: 'Términos', privacy: 'Privacidad', cookies: 'Cookies', refunds: 'Reembolsos', company: 'Datos de la empresa',
    news: 'Suscríbete', newsd: 'Nuevos espectros, presets y novedades. Sin spam.', email: 'Correo electrónico', ph: 'tu@correo.com', sub: 'Suscribirme',
    consent: 'Acepto recibir novedades por correo y la', consentLink: 'política de privacidad',
    ok: '¡Listo! Te avisaremos de las novedades.', err: 'Escribe un correo válido.', needConsent: 'Marca la casilla para autorizar los correos.', fail: 'No se pudo enviar. Inténtalo de nuevo.',
    rights: 'Todos los derechos reservados.', made: 'Hecho para productores', top: 'Volver arriba',
  },
  search: {
    title: 'Buscar en Hyro Visuals', ph: 'Busca funciones, preguntas, espectros…', nav: 'navegar', open: 'abrir', close: 'cerrar',
    empty: 'Sin resultados para', suggest: 'Sugerencias', module: 'Gráfica de Hyro Visuals', step: 'Paso del recorrido', section: 'Sección', faq: 'Pregunta',
  },
};

export type FaqItem = { q: string; a?: string; spec?: [string, string][]; rec?: [string, string] };
export type Dict = typeof es;
export default es;
