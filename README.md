# KROMA — Landing «Esta pared también es tuya»

Vite + React. Lista para GitHub y Cloudflare Pages.

## Correr en tu computador
```bash
npm install
npm run dev
```
Las Pages Functions (comentarios con IA y panel de admin) se prueban con:
```bash
cp .dev.vars.example .dev.vars   # pega GROQ_API_KEY, ADMIN_USERS y SESSION_SECRET
npm run pages:dev                # http://localhost:8788 con KV y R2 simulados
```
Sin llave, la página muestra comentarios de respaldo (`src/data/comentarios.js`).

## Panel de administración (oculto)
**Entrar:** baja al pie de la página y toca **tres veces seguidas el logo pequeño**. Aparece el login; después, el panel.
**Qué se puede hacer:** ordenar, ocultar y añadir secciones libres · editar todos los textos · eventos próximos y realizados · productos · videos (subir MP4 o pegar YouTube) · foto/video del inicio y de «nosotros» · comentarios (IA, manuales o mezcla) · Instagram, fecha, hora, lugar y metas · biblioteca de archivos subidos. «Vista previa» muestra los cambios sin publicar; «Publicar» los guarda; «Deshacer último» vuelve a la versión anterior.

**Cómo funciona:** el contenido por defecto vive en `src/data/*` y `src/contenido/defaults.js`. Lo que edites en el panel se guarda en **Cloudflare KV** y se superpone a esos valores. Las fotos y videos se pegan como **enlaces de Google Drive** (o YouTube). R2 es opcional: si algún día lo conectas (binding `MEDIA`), el panel muestra además los botones «Subir archivo» y «Archivos subidos».

### Configuración en Cloudflare (una sola vez)
1. **KV:** Storage & databases → KV → Create namespace (`kroma-contenido`).
2. En tu proyecto de Pages → Settings → **Bindings** → añade un KV namespace con la variable `CONTENT` → el namespace del paso 1. (R2 / `MEDIA` es opcional y no hace falta.)
3. Settings → **Variables and secrets** (tipo *Secret*): `ADMIN_USERS`, `SESSION_SECRET` y `GROQ_API_KEY`. Son solo estas tres: `ADMIN_USERS` lleva **todas** las cuentas juntas en un único JSON, por ejemplo `{"angel":"…","dana":"…"}`. Los valores de las cuentas están en el archivo privado `CLAVES-KROMA-PRIVADO.txt`, que **no** debe subirse a GitHub.
4. **Vuelve a desplegar** (Deployments → ⋯ → Retry deployment, o un commit nuevo). Las variables y bindings solo se aplican a despliegues nuevos.

Sin KV/R2 la página funciona igual con el contenido por defecto; solo el panel avisará que falta configurar.

### Fotos y videos con Google Drive
En Drive: clic derecho → Compartir → Acceso general → **Cualquier persona con el enlace** (Lector). Copia el enlace y pégalo en el campo del panel. Las imágenes se muestran directamente; los videos, con el reproductor de Drive. Si un archivo es muy visitado, Drive puede limitar la descarga temporalmente; para videos de mucho tráfico, YouTube (no listado) es más estable.

### Notas
- Las sesiones duran 12 horas. Para cambiar una clave, edita `ADMIN_USERS` en Cloudflare y vuelve a desplegar.
- La seguridad es del lado del servidor: contraseñas solo en variables secretas, cookie firmada `HttpOnly`/`SameSite=Strict`, y todas las escrituras exigen sesión.
- Quien conozca el gesto de los tres toques solo verá el login: sin cuenta no puede cambiar nada.

## Qué editar sin el panel (opcional)
| Archivo | Contenido |
|---|---|
| `src/data/config.js` | Instagram, fecha, hora, lugar, metas |
| `src/data/eventos.js`, `productos.js`, `videos.js`, `comentarios.js` | Valores iniciales |
| `src/contenido/defaults.js` | Todos los textos iniciales |

## Despliegue
Repo en GitHub → Cloudflare Pages. Build command `npm run build`, output `dist`. La carpeta `functions/` se despliega sola.

## Pendientes del brief
Fecha, hora y dirección · usuario real de Instagram · fotos y videos reales · eventos realizados · arte de productos.

## Editor visual (admin)

Al entrar (tres toques al logo del pie + login) la página se abre en modo edición:

- Texto: haz clic sobre cualquier texto y escribe. Enter o clic fuera guarda; Esc cancela.
- Fotos y videos: botón «Cambiar» sobre cada imagen (pega el enlace de Drive).
- Elementos (eventos, productos, videos, pasos, metas): al pasar el cursor aparece una barra para mover, duplicar, abrir opciones o eliminar; «Añadir» crea uno nuevo.
- Secciones: la barra de arriba a la derecha de cada una sube, baja, oculta, añade una sección libre debajo o abre sus ajustes.
- Barra superior: deshacer/rehacer (Ctrl+Z / Ctrl+Mayús+Z), Datos (fecha, hora, lugar, Instagram, metas), Vista, Panel (el panel de listas anterior), Anterior (versión publicada previa) y Publicar (Ctrl+S).

### Encuadre y tamaños (editor)
- **Foto / video:** arrastra la esquina azul para cambiar el tamaño del marco. «Encuadrar» permite arrastrar la imagen, hacer zoom (rueda, pellizco o deslizador) y elegir «Completa» o «Rellenar» sin cambiar el tamaño del marco. En videos de YouTube/Drive el zoom y movimiento funcionan, pero el reproductor interno no se puede recortar con precisión.
- **Texto:** haz clic en él y en el panel lateral ajusta tamaño, ancho máximo y alineación.
- **Publicación:** los visitantes ven los cambios al recargar o en ≤15 s sin recargar. Cloudflare KV puede tardar hasta ~30–60 s en propagarse a otras regiones.

### Colores, sonido, Instagram e IA (editor)
- **Color de texto:** clic en el texto → panel lateral → «Color del texto».
- **Colores de sección y tarjetas:** icono de paleta en la barra de cada sección (fondo y tarjetas). Cada tarjeta de evento/producto tiene además su propio «Color de fondo».
- **Sonido de videos:** opciones del video → «Con sonido».
- **Ventana de Instagram:** botón «Instagram» de la barra superior. Los botones de Instagram de la página abren una réplica del perfil con su chat. El chat usa la IA (`/api/chat`, misma `GROQ_API_KEY`) y responde solo con la «Información del evento para la IA» que cargues allí (más fecha, hora y lugar de «Datos»). Hay que **Publicar** para que la IA vea los cambios.
