# Seguridad de byhyro.com

Revisión del 29 de noviembre de 2026. Qué protege la web, qué falta encender y cuánto aguanta.

## Cómo está protegida

- **Contraseñas**: las guarda Supabase Auth con hash **bcrypt** (las 2 cuentas actuales lo tienen). Ninguna tabla de
  la web guarda contraseñas. La regla es la misma en la web y en el servidor: mínimo 8 caracteres, con letras y
  números (antes el servidor aceptaba 6 sin números).
- **Datos privados**: cada tabla tiene RLS. Sin sesión, `purchases`, `licenses`, `profiles` y `admin_users` devuelven
  cero filas. Un cliente solo ve lo suyo. Lo del panel (ventas, clientes, cupones, cortes, ajustes) exige
  `is_admin()` en la base, no solo en la pantalla.
- **Escrituras**: sin sesión no se puede escribir en ninguna tabla (migración 0022). Las funciones del panel
  (`admin_*`) comprueban `is_admin()` antes de hacer nada.
- **Pagos**: el navegador solo dice qué plan y qué cupón. El precio lo calcula la base (`checkout_quote`). La función
  `paypal` cobra en PayPal, compara lo cobrado con el pedido y registra la compra con la llave de servicio
  (`confirm_purchase` no se puede llamar desde la web). Los pedidos gratis (cupón del 100 %) se validan con el cupón
  bloqueado, así no se pueden usar más veces de las permitidas.
- **Panel admin**: `/admin` solo se dibuja después de comprobar en la base que la cuenta es admin. Si no lo es, vuelve
  al inicio y no se descarga el código de las secciones. `/cuenta` sin sesión manda a `/login`. Ninguna de estas
  páginas aparece en Google (`X-Robots-Tag: noindex`).
- **Encabezados** (`public/_headers`): CSP estricta, HSTS, no se puede meter la web en un marco, `nosniff`.
- **Ataques al login**: Supabase permite 30 intentos de entrar o registrarse cada 5 minutos por IP. Si se pasan, la
  web avisa «Demasiados intentos…». Con el captcha encendido (abajo), los programas automáticos ya no pasan.
- **Límites de lo que se publica**: nombre de hasta 60 caracteres y reseña de hasta 600 en la web (1000 en la base).
  La foto de perfil solo puede ser el archivo propio en el bucket `avatars`.

## Falta encender: captcha anti-bots (Cloudflare Turnstile)

El código ya está en el login, el registro, el reenvío del código, recuperar contraseña y cambiar contraseña
(`src/components/Captcha.tsx`). Está apagado hasta que existan las claves. El orden importa:

1. **Cloudflare** → Turnstile → *Add widget*. Nombre `byhyro`, dominio `byhyro.com`, modo **Managed**. Copia la
   *Site Key* (pública) y la *Secret Key* (secreta).
2. En `.env.production` agrega `VITE_TURNSTILE_SITE_KEY=<Site Key>`. Sube la web y espera a que se publique.
3. **Supabase** → Authentication → Attack Protection → *Enable Captcha protection* → proveedor **Turnstile**. Pega la
   *Secret Key* y guarda.

Si el paso 3 se hace antes que el 2, nadie podría entrar. Para apagarlo, desactiva el interruptor en Supabase.

## Cuánto aguanta (medido el 29/11/2026)

| Parte | Dónde vive | Límite real |
| --- | --- | --- |
| Landing, login, cuenta, panel (los archivos) | Cloudflare Pages | Sin límite práctico. 300 visitas seguidas: todas OK, p50 0.3 s |
| Datos públicos de la landing | Supabase (plan gratis) | 300 lecturas a 160 por segundo, sin errores, p95 0.5 s |
| Correos de registro y recuperación | Resend (gratis) vía Supabase | **100 correos al día** y 30 por hora |
| Cuentas | Supabase gratis | 50.000 usuarios activos al mes, 500 MB de base, 5 GB de tráfico al mes |

**El cuello de botella son los correos.** Cada registro manda un código, y cada compra manda el recibo y el aviso de
venta. Con el plan gratis de Resend, a partir del correo 100 del día nadie más recibe su código y no puede terminar de
crear la cuenta. Antes de una campaña conviene pasar Resend a Pro (50.000 correos al mes) y subir en Supabase
(Authentication → Rate Limits) el límite de correos por hora.

Además, un proyecto gratis de Supabase se pausa si pasa 7 días sin ninguna visita.

## Recomendado después

- **Verificación en dos pasos (TOTP) para los admins**: así, aunque alguien robe la contraseña de un admin, no entra
  al panel. Supabase la incluye gratis. Falta la pantalla para activarla y la regla en la base (`aal2`).
- **Contraseñas filtradas** (HaveIBeenPwned): solo en el plan Pro de Supabase.
- **Cupones del 100 %**: ponles siempre un máximo de usos. Sin máximo, cualquiera que conozca el código puede
  reclamar licencias gratis las veces que quiera.
