# ZERG Backend

API en Express 5 + Prisma 7 sobre **PostgreSQL**.

## Levantar en local (Windows + Laragon)

1. **Base de datos**: Prisma no levanta la base, solo se conecta a ella. En Laragon inicia **PostgreSQL**
   (Menú → PostgreSQL → Start). Si tu Laragon solo trae MySQL, agrega PostgreSQL desde
   Menú → Tools → Quick add, o instálalo aparte. Crea una base vacía llamada `zerg`.
2. **Variables de entorno**: copia `.env.example` como `.env` y pon tu contraseña de PostgreSQL en `DATABASE_URL`.
3. **Instalar y preparar la base**:
   ```bash
   pnpm install
   npx prisma generate
   npx prisma migrate deploy   # crea las tablas
   pnpm seed                   # catálogo de ejemplo (prisma/catalog.ts) y admin (admin@zerg.com / admin123)
   ```
4. **Iniciar la API**: `pnpm dev` → `http://localhost:3001` (debe mostrar `ZERG-BACKEND: ONLINE`).

### Al actualizar el proyecto (git pull)

Si cambió `prisma/schema.prisma` (por ejemplo, al llegar "Contenido del sitio"), en `zerg-backend`:

```bash
npx prisma migrate deploy   # aplica las migraciones nuevas
npx prisma generate         # regenera el cliente de Prisma
pnpm dev                    # reinicia el backend
```

Sin esto, el admin muestra el aviso "El contenido aún no se puede guardar".

`npx prisma studio` es solo un visor de la base de datos; no inicia la API ni la base.

## Frontend

En `zerg-frontend/.env.local`:

```
NEXT_PUBLIC_API_URL=http://localhost:3001/api
```

Luego `pnpm dev` en `zerg-frontend` (puerto 3000). Sin esa variable, la tienda usa datos de ejemplo.

## Contenido editable (CMS) e imágenes

- `GET /api/settings` (público) devuelve el contenido del sitio: marca, header, portada, contacto y pie. Sin datos guardados usa los valores de `src/modules/settings/settings.defaults.ts`.
- `PUT /api/settings` (ADMIN) guarda cambios parciales; las claves desconocidas o con tipo incorrecto se descartan.
- `POST /api/upload/:folder` (ADMIN) sube imágenes a `uploads/` (`products`, `categories`, `branding`, ...). Se sirven en `/api/uploads/...` y pueden mostrarse desde la tienda y el admin.
- `GET /api/admin/stats` (ADMIN) incluye las series del dashboard de los últimos 30 días.
- Tras actualizar el código, aplica la migración nueva con `npx prisma migrate deploy` y vuelve a ejecutar `pnpm seed` para cargar las órdenes de ejemplo del dashboard.

## Tiempo real

- `GET /api/events` es un flujo Server-Sent Events. Cada cambio exitoso (POST/PUT/PATCH/DELETE) en settings, productos, planes, categorías, reseñas, órdenes o usuarios envía `{ topic, action }` (sin datos), y la tienda y el admin vuelven a pedir lo que necesitan.
- Detrás de un proxy (Nginx), desactiva el buffering para esa ruta (`proxy_buffering off`); el servidor ya envía `X-Accel-Buffering: no`.

## Rutas públicas de la tienda

- `GET /api/products`, `GET /api/products/:idOrSlug`
- `GET /api/categories`, `GET /api/categories/:id`
- `POST /api/orders` (compra como invitado; si hay sesión, la orden se asocia al usuario)

## Seguridad anti-abuso (cuentas, pedidos y reseñas falsas)

Cada protección se enciende cuando su servicio está configurado en el `.env` (ver `.env.example`):

| Protección | Se activa con | Qué hace |
|---|---|---|
| Correos temporales | Siempre | El registro y el checkout rechazan dominios desechables (lista `disposable-email-domains` + `EXTRA_BLOCKED_EMAIL_DOMAINS`). Las cuentas antiguas con esos correos no pueden comprar ni reseñar. |
| Registro en dos pasos | `RESEND_API_KEY` + `EMAIL_FROM` | `POST /auth/register` solo envía un código al correo (202) y guarda el registro en `pending_registrations`; la cuenta se crea en `POST /auth/verify-signup` con el código, desde el mismo navegador. Lo que no se confirma se borra en una hora. |
| Dominio del correo | Siempre | Se comprueba por DNS que el dominio recibe correo y que su servidor no es el de un servicio temporal (`EMAIL_MX_CHECK=off` lo apaga). `EMAIL_DOMAIN_POLICY=known` acepta solo Gmail, Outlook/Hotmail, Yahoo, iCloud y Proton (más `EMAIL_ALLOWED_DOMAINS`). |
| Alias de correo | Siempre | `ana.perez+1@gmail.com` y `anaperez@gmail.com` cuentan como el mismo correo (`users.emailCanonico`): un buzón, una cuenta. |
| Tope global de registros | Con registro en dos pasos | Más de `SIGNUP_PENDING_PER_HOUR` (60) registros sin confirmar en una hora pausan el registro con correo; sigue disponible "Continuar con Google". |
| Reseñas solo de compradores | Siempre | Solo reseña quien tiene un pedido `ENVIADO` o `COMPLETADO` con ese producto. |
| Límites | Siempre | 3 cuentas nuevas por IP/hora, 10 intentos fallidos de login por correo/15 min, 10 pedidos y 10 reseñas por cuenta/hora. Detrás de un proxy define `TRUST_PROXY=1` (en Railway/Render se detecta solo). |
| Caducidad de pedidos | Siempre (`ORDER_UNPAID_HOURS`, 24 h) | Borra los pedidos sin pagar y sin movimiento de pago. |
| Verificación de correo | `RESEND_API_KEY` + `EMAIL_FROM` | Código de 6 dígitos al registrarse; sin confirmarlo no se puede comprar ni reseñar. Google ya llega verificado. |
| Captcha | `TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile al registrarse, comprar y reseñar. |
| Verificación de WhatsApp | WhatsApp Business conectado + `WHATSAPP_TEMPLATE_OTP` | Código por WhatsApp para el número del pedido; un número solo puede pertenecer a una cuenta. La plantilla debe ser de categoría **Autenticación** con botón "Copiar código". |

La migración `20261130120000_account_verification` marca como verificadas las cuentas de administradores, las de Google y las que ya tienen un pedido entregado.

## Cupones

- Códigos de descuento (monto o porcentaje con tope) con compra mínima, vencimiento y máximo de usos. Se crean en el panel → **Cupones**.
- Cada cliente usa un cupón una vez. El uso se cuenta por pedidos no cancelados, así que cancelar o borrar un pedido lo libera.
- En el pedido el cupón se descuenta primero y los puntos se canjean sobre lo que queda (`orders.cuponCodigo`, `orders.descuentoCupon`).
- Endpoints (con sesión): `GET /api/coupons/mine`, `POST /api/coupons/quote`, `POST /api/coupons/claim`; para el admin `GET/POST /api/coupons/admin` y `PUT/DELETE /api/coupons/admin/:id`. `POST /api/orders` acepta `cupon`.
- Migración: `20270102120000_coupons`.

## Suscripciones y renovación

- Una suscripción es un acceso entregado con fecha de vencimiento (`credentials.venceEn`). `GET /api/subscriptions/mine` las lista con los días que faltan.
- Renovar (`POST /api/subscriptions/:itemId/renew` con `planId`) crea un pedido con los datos del pedido original, enlazado al anterior (`order_items.renuevaItemId`). El cliente pasa a pagarlo como cualquier pedido.
- En el panel, el pedido de renovación propone los accesos anteriores y la nueva fecha (vencimiento anterior + duración del plan; si ya venció, desde hoy). Guardar sin fecha usa esa.
- Una fecha de vencimiento sin hora es el final de ese día en Perú.
- Renovar antes de vencer da un bono de puntos (`renovacionBonoPct`, 50 % por defecto; panel → Puntos y niveles).
- Avisos de vencimiento a 7 y 3 días y el último día, una vez por tramo, por notificación web y correo (cada hora desde `server.ts`).
- Migración: `20270103120000_renewals`.

## Puntos y niveles (fidelización)

**Temporadas.** El rango (Bronce → Diamante) depende de lo comprado en el mes en curso, en hora de Perú, y se reinicia el día 1. El saldo de puntos no se reinicia.

- Al alcanzar un rango se paga su bono una vez por temporada (`niveles[].bono`).
- `POST /api/loyalty/checkin`: check-in diario (una vez por día de Perú). La racha suma si ayer también se reclamó; las metas de racha (`rachaMetas`) pagan un premio.
- `POST /api/loyalty/redeem-coupon` con `clave`: cambia puntos por un cupón personal de un solo uso (`canjesCupon`).
- Ambos piden cuenta con correo confirmado. `GET /api/loyalty/me` devuelve además `gastoTemporada`, `temporada`, `racha` y `checkInHoy`.
- No hay migración: todo se guarda como movimientos de puntos y reglas.

**Juegos y sorteos.** El servidor cobra, sortea y entrega; la tienda solo anima el resultado.

- `POST /api/loyalty/games/:clave/play`: ruleta, cajas y raspa y gana (`juegos` en las reglas). Los premios son Zcoins o cupones personales de un solo uso; en promedio cada juego entrega menos de lo que cuesta (hay una prueba que lo comprueba).
- `GET /api/loyalty/raffles` y `POST /api/loyalty/raffles/:clave/tickets` (`cantidad` de 1 a 10, máximo 100 por sorteo): el premio es el pozo, `pozoBase` más `pozoPorcentaje` de lo pagado en tickets.
- El diario cierra a las 9:00 p. m. y el semanal los domingos a las 8:00 p. m. (hora de Perú). Los periodos cerrados se sortean cada 5 minutos desde `server.ts`; sin tickets no hay sorteo.
- Migración: `20270104120000_raffles`.

- Los clientes ganan puntos cuando su pedido pasa a `ENVIADO` o `COMPLETADO` (según su nivel) y los canjean como descuento en el checkout.
- El saldo es la suma de `point_movements`; nunca se edita un número. Cancelar o borrar un pedido devuelve los puntos canjeados y retira los ganados.
- Las reglas (valor del punto, mínimo y tope de canje, vencimiento, bonos y niveles) se editan en el panel → **Puntos y niveles** y se guardan en `site_settings` (clave `loyalty`). Ahí también se ajusta a mano el saldo de un cliente.
- Endpoints: `GET /api/loyalty/rules` (público), `GET /api/loyalty/me`, y para el admin `PUT /api/loyalty/rules`, `GET /api/loyalty/admin/users[/:id]`, `POST /api/loyalty/admin/users/:id/adjust`.
- Migración: `20261231120000_loyalty_points`.
- **Referidos:** cada cliente tiene un enlace `/register?ref=CODIGO` (Mi cuenta → Puntos). Cuando su invitado recibe su primera compra ganan puntos los dos (`bonos.referidor`, `bonos.referido`), con un tope mensual por cliente (`referidosMaxMes`). No se paga si el invitado usa el mismo WhatsApp que quien lo invitó. Migración: `20261231150000_referrals`.

## Ofertas, packs y código del día

Se cargan en el panel (**Ofertas y packs**) y la tienda las lee de `GET /api/offers`.

- **Oferta:** un plan a menor precio entre dos fechas y para un número de unidades. La marcada como destacada es la "oferta del día". Al terminar o agotarse, el plan vuelve a su precio normal. Los pedidos cancelados devuelven sus unidades.
- **Pack:** de 2 a 6 planes de productos distintos a un precio conjunto. El descuento se aplica solo si el pedido trae todos los planes del pack; primero el pack, después el cupón y al final los Zcoins.
- **Código del día:** un cupón público ya creado en Cupones, que la tienda anuncia en la franja superior y en Ofertas.
- El precio lo decide siempre el servidor al crear el pedido (`Order.descuentoPacks`, `OrderItem.offerId`). Si el total difiere del que mostraba el carrito, el checkout avisa al cliente.

Rutas de administración: `GET|POST /api/offers/admin`, `PUT|DELETE /api/offers/admin/:id`, `POST /api/offers/admin/packs`, `PUT|DELETE /api/offers/admin/packs/:id`, `PUT /api/offers/admin/code`.

## Novedades y estrenos de la semana

Se escriben en el panel (**Novedades**) y la tienda las lee de `GET /api/articles`.

- **Artículo:** título, resumen, tema (Estrenos, Guías, Tienda o Ahorro), texto y, si aplica, el producto del que habla. El texto es plano: un párrafo por línea y `## ` para subtítulos; la tienda nunca lo interpreta como HTML.
- La dirección (`/novedades/<slug>`) sale del título al crear y no cambia sola al editarlo.
- Un artículo con fecha futura aparece cuando llega esa fecha; uno sin marcar "Publicado" no se ve ni por enlace directo.
- **Estrenos:** hasta 12, guardados en el ajuste `releases`. Cada uno enlaza a un producto; si el producto se apaga, el estreno deja de mostrarse.

Rutas de administración: `GET|POST /api/articles/admin`, `PUT|DELETE /api/articles/admin/:id`, `PUT /api/articles/admin/releases`.

## Invita y gana (referidos)

- Cada cliente tiene su enlace (`/register?ref=CODIGO`). Cuando el invitado recibe su primera compra, quien invitó gana `bonos.referidor` y el invitado `bonos.referido`.
- **Metas del mes** (`referidosMetas`, por defecto 3, 5 y 10 amigos → 300, 700 y 1 500 Zcoins): premio extra al llegar a cada una, una vez por temporada. Cuentan los invitados premiados en el mes, en hora de Perú.
- No se paga si el invitado comparte WhatsApp con quien invitó, ni por encima de `referidosMaxMes`.
- `GET /api/loyalty/referrals` devuelve el código, los invitados, lo ganado y el estado de las metas; la tienda lo muestra en `/referidos` y en Mi cuenta.

## Ranking, insignias y antigüedad

Se calculan con lo ya guardado (pedidos, reseñas y movimientos de puntos); no tienen tablas propias. Todos los premios son Zcoins y cada uno se paga una sola vez (clave única del movimiento).

- **Ranking del mes** (`GET /api/loyalty/ranking`, público): suma los Zcoins ganados por compras en la temporada; los pedidos anulados restan. Muestra el top 5 con primer nombre e inicial. Al empezar un mes, el servidor paga `rankingPremios` (2 000, 1 000 y 500) a los tres primeros del mes anterior.
- **Insignias** (`insignias`): primera compra, 3 servicios de streaming activos, racha de 7 días, 3 reseñas publicadas, 5 amigos premiados, 1 año de cliente, 5 premios en juegos y rango máximo en una temporada.
- **Antigüedad** (`antiguedad`): meses desde la primera compra recibida → 50, 75, 150, 300 y 500 Zcoins a los 1, 3, 6, 12 y 24 meses. Se paga solo el hito más alto alcanzado, así que un cliente antiguo no cobra los anteriores de golpe.
- `GET /api/loyalty/community` (con sesión) devuelve el ranking con la posición de la cuenta, sus insignias y su antigüedad, y paga en ese momento lo recién conseguido.

## Premios editables desde el panel

En **Puntos y niveles** se editan también: check-in y metas de racha, cupones por canje, metas de referidos, premios del ranking, insignias, antigüedad, juegos (costo, premios y pesos) y sorteos. `PUT /api/loyalty/rules` rechaza un juego que devuelva, en promedio, tanto o más de lo que cuesta.

## Misiones de la semana

De lunes a domingo, en hora de Perú (`misiones` en las reglas; con premio 0 una misión no se muestra): check-in N días, recibir una compra, comprar en N categorías, publicar una reseña e invitar a un amigo que compre. El avance se calcula con lo ya guardado y cada misión paga una vez por semana (`mision:<usuario>:<lunes>:<misión>`). Llegan en `GET /api/loyalty/community` (con avance) y `GET /api/loyalty/ranking` (sin sesión).

## Perfil del cliente

`PUT /api/auth/profile` cambia solo el nombre (2 a 60 letras, sin enlaces ni `<>`). El correo y el WhatsApp cambian únicamente verificándolos con código.

## Estrenos automáticos y buscador "¿Dónde verlo?" (TMDB)

Opcional. Sin `TMDB_API_KEY` todo queda apagado: la portada usa los estrenos manuales y la tienda no muestra el buscador.

| Variable | Para qué |
|---|---|
| `TMDB_API_KEY` | Clave de TMDB: la corta (v3) o el token largo de lectura (v4) |
| `TMDB_REGION` | País de la disponibilidad (por defecto `PE`) |
| `TMDB_LANGUAGE` | Idioma de títulos y sinopsis (por defecto `es-PE`) |
| `WATCH_SEARCH_LIMIT` | Búsquedas por minuto y por IP (por defecto 30) |

- **Sin clave, TVmaze:** el modo automático usa `api.tvmaze.com/schedule/web` (gratis, sin clave): series con capítulos nuevos en los últimos 7 días y la plataforma que las emite, no la disponibilidad por país. Licencia CC BY-SA: la tienda muestra el crédito con enlace a TVmaze. El buscador no funciona con esta fuente.
- **Estrenos:** `/trending/all/week` más las plataformas de cada título en la región; se guarda cada ~24 h (`watchSnapshot`). En modo automático la portada muestra solo los títulos que se ven con un producto activo; si no hay ninguno, o TMDB falla, usa lo último guardado o los manuales.
- **Plataforma → producto:** por nombre ("Disney Plus" → "Disney+ Premium"), con corrección desde el panel (Novedades).
- **Buscador:** `GET /api/watch/search?q=` (caché de 24 h en memoria). `GET /api/articles` devuelve `dondeVer`, que es `true` solo si la última llamada a TMDB funcionó.
- **Condiciones de TMDB:** el uso comercial requiere un acuerdo con TMDB; hay que acreditar a TMDB y, para las plataformas, a JustWatch (la tienda ya muestra ambos créditos).


## Pagos de clientes (capturas en la portada)

El panel tiene la página **Pagos de clientes** (`/proofs`): se suben capturas de comprobantes, se elige el producto (o una etiqueta libre) y la fecha, y se ordenan. La portada las muestra debajo de las opiniones en una fila que gira en bucle; sin capturas, la sección no aparece.

- Nada se publica solo desde los pedidos: cada imagen la sube una persona, **con los datos del cliente ya tapados**. El panel no recorta ni difumina.
- `GET /api/proofs` (tienda) y `GET|PUT /api/proofs/admin` (solo ADMIN). Se guardan en `SiteSetting` (`paymentProofs`), hasta 40.
- Solo se aceptan imágenes subidas por el panel (`/api/uploads/general/…`); al quitar un comprobante se borra también su archivo.
- El bucle solo corre en computadoras y celulares potentes, cuando la fila no cabe entera; se pausa con el mouse encima, fuera de pantalla y con "reducir movimiento". En el resto, la fila se desliza con el dedo.

## Novedades automáticas (borradores)

`src/modules/articles/auto.service.ts`. La tienda redacta artículos con datos propios y los deja **ocultos** (`isPublicado: false`) para que alguien los revise y publique. Todo apagado por defecto; se enciende por tipo en el panel (Novedades → Borradores automáticos).

| Tipo | Cuándo | Datos |
|---|---|---|
| `semana` | Una vez por semana (lunes a domingo, hora de Perú) | Títulos de la semana (TVmaze o TMDB) que se ven con un producto activo; mínimo 3 |
| `producto` | Al aparecer un producto activo con planes, creado después de encender la opción | Descripción, categoría y planes |
| `ofertas` | Una vez por semana, si hay ofertas vigentes | Precio, precio normal, descuento y fin |
| `ranking` | Una vez por mes | Primeros puestos del mes cerrado y sus premios |

- Se revisa al arrancar y cada 6 horas; `POST /api/articles/admin/auto/run` lo fuerza.
- Cada borrador nace una sola vez (clave guardada en `site_settings.autoNews`): si se borra, no vuelve.
- Sin datos suficientes no se crea nada y se reintenta en la siguiente revisión.
