// ─────────────────────────────────────────────────────────────────────────────
// Miniaturas y vistas previas, generadas en el navegador al subir.
//  • thumb       → data URL chica (≤ ~40 KB) que se guarda en Firestore: la galería carga sin llamar a Drive.
//  • previewBlob → JPG grande (≤ 1800 px) que se sube a la carpeta preview/ para el visor.
//  Imágenes: canvas · PDF y AI: pdf.js · PSD: ag-psd · RAW: JPEG incrustado.
//  Office, video y Affinity no tienen preview propia (Office/video se ven con el visor de Drive).
// ─────────────────────────────────────────────────────────────────────────────

const ext = n => (String(n).split('.').pop() || '').toLowerCase();
const IMG = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'avif', 'heic', 'heif']);
const RAW = new Set(['cr2', 'cr3', 'nef', 'nrw', 'arw', 'srf', 'sr2', 'dng', 'orf', 'rw2', 'raf', 'pef', 'srw', '3fr', 'erf', 'kdc', 'mrw', 'x3f', 'raw']);
const OFFICE = new Set(['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf']);
const AFFINITY = new Set(['afdesign', 'afphoto', 'afpub', 'af']);
const VIDEO = new Set(['mp4', 'mov', 'm4v', 'webm', 'avi', 'mkv']);
const AUDIO = new Set(['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac']);

export const KIND_LABEL = {
  image: 'Imagen', pdf: 'PDF', psd: 'PSD', ai: 'AI', raw: 'RAW', office: 'Office',
  affinity: 'Affinity', video: 'Video', audio: 'Audio', web: 'Página web', other: 'Otro'
};

export function kindOf(file) {
  const e = ext(file.name), t = file.type || '';
  if (e === 'pdf' || t === 'application/pdf') return 'pdf';
  if (e === 'psd' || e === 'psb') return 'psd';
  if (e === 'ai') return 'ai';
  if (RAW.has(e)) return 'raw';
  if (AFFINITY.has(e)) return 'affinity';
  if (OFFICE.has(e)) return 'office';
  if (IMG.has(e) || t.startsWith('image/')) return 'image';
  if (VIDEO.has(e) || t.startsWith('video/')) return 'video';
  if (AUDIO.has(e) || t.startsWith('audio/')) return 'audio';
  return 'other';
}

// Tipos que se ven directo con el visor de Drive (iframe /preview), sin preview propia
export const driveViewable = kind => ['office', 'video', 'audio', 'pdf'].includes(kind);
// Imágenes web pequeñas: el visor usa el original y no se sube preview aparte
const WEB_IMG = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg']);
export const SMALL_IMAGE = 1.5 * 1024 * 1024;
export const isSmallWebImage = file => kindOf(file) === 'image' && WEB_IMG.has(ext(file.name)) && file.size <= SMALL_IMAGE;

// ── Utilidades de canvas ──
function loadImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('El navegador no puede abrir esta imagen.')); };
    img.src = url;
  });
}
function fitCanvas(src, sw, sh, maxSide) {
  const k = Math.min(1, maxSide / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); // fondo blanco: el JPG no tiene transparencia
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
const toBlob = (canvas, q = 0.85) => new Promise(res => canvas.toBlob(b => res(b), 'image/jpeg', q));

// Miniatura ≤ 40 KB: prueba WebP y si el navegador no lo soporta (Safari) usa JPG
function toThumb(canvas, maxSide = 360, maxBytes = 40000) {
  const c = fitCanvas(canvas, canvas.width, canvas.height, maxSide);
  for (const type of ['image/webp', 'image/jpeg']) {
    for (const q of [0.74, 0.62, 0.5, 0.4]) {
      const u = c.toDataURL(type, q);
      if (!u.startsWith(`data:${type}`)) break; // este formato no está soportado
      if (u.length * 0.75 <= maxBytes) return u;
    }
  }
  return c.toDataURL('image/jpeg', 0.3);
}

// ── Por tipo ──
async function imageCanvas(file) {
  const img = await loadImage(file);
  const w = img.naturalWidth || img.width || 1024, h = img.naturalHeight || img.height || 1024; // SVG sin tamaño
  return fitCanvas(img, w, h, 1800);
}

async function pdfCanvas(buf) {
  const mod = await import('pdfjs-dist/build/pdf'); const pdfjs = mod.getDocument ? mod : mod.default;
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.js?url')).default;
  const d = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  try {
    const page = await d.getPage(1), v0 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: Math.min(3, 1800 / Math.max(v0.width, v0.height)) });
    const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: g, viewport: vp }).promise;
    return c;
  } finally { d.destroy?.(); }
}

async function aiCanvas(file) {
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (String.fromCharCode(...head.slice(0, 4)) !== '%PDF') throw new Error('Este .ai se guardó sin compatibilidad con PDF.');
  return pdfCanvas(await file.arrayBuffer());
}

async function psdCanvas(file) {
  if (file.size > 600 * 1024 * 1024) throw new Error('El PSD es demasiado pesado para generar la vista previa aquí.');
  const { readPsd } = await import('ag-psd');
  const psd = readPsd(await file.arrayBuffer(), { skipLayerImageData: true, skipThumbnail: false });
  const src = psd.canvas || psd.imageResources?.thumbnail;
  if (!src) throw new Error('El PSD no trae imagen compuesta (guárdalo con «Maximizar compatibilidad»).');
  return fitCanvas(src, src.width, src.height, 1800);
}

// RAW: casi todos llevan uno o más JPEG completos incrustados. Se recorren los marcadores para hallar dónde termina cada uno.
function jpegEnd(u, s) {
  let i = s + 2;
  while (i + 3 < u.length) {
    if (u[i] !== 0xFF) return -1;
    const m = u[i + 1];
    if (m === 0xFF) { i++; continue; }
    if (m === 0xD9) return i + 2;
    if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
    i += 2 + ((u[i + 2] << 8) | u[i + 3]);
    if (m === 0xDA) { // datos del escaneo: avanzar hasta el próximo marcador real
      while (i + 1 < u.length && !(u[i] === 0xFF && u[i + 1] !== 0x00 && !(u[i + 1] >= 0xD0 && u[i + 1] <= 0xD7))) i++;
    }
  }
  return -1;
}
async function rawCanvas(file) {
  const u = new Uint8Array(await file.slice(0, 96 * 1024 * 1024).arrayBuffer());
  const found = []; let p = 0;
  while ((p = u.indexOf(0xFF, p)) !== -1 && p + 3 < u.length) {
    if (u[p + 1] === 0xD8 && u[p + 2] === 0xFF) {
      const e = jpegEnd(u, p);
      if (e > 0) { found.push([p, e]); p = e; continue; }
    }
    p++;
  }
  const best = found.filter(([a, b]) => b - a > 30000).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])).slice(0, 3);
  for (const [a, b] of best) {
    try { const img = await loadImage(new Blob([u.subarray(a, b)], { type: 'image/jpeg' })); return fitCanvas(img, img.naturalWidth, img.naturalHeight, 1800); } catch { /* probar el siguiente */ }
  }
  throw new Error('No se encontró una vista previa incrustada en este RAW.');
}

// ── API ──
// Devuelve { kind, thumb, previewBlob, reason }. Nunca lanza: si falla, thumb = null y reason explica por qué.
export async function makeThumbs(file) {
  const kind = kindOf(file), out = { kind, thumb: null, previewBlob: null, reason: '' };
  try {
    let c = null;
    if (kind === 'image') c = await imageCanvas(file);
    else if (kind === 'pdf') c = await pdfCanvas(await file.arrayBuffer());
    else if (kind === 'ai') c = await aiCanvas(file);
    else if (kind === 'psd') c = await psdCanvas(file);
    else if (kind === 'raw') c = await rawCanvas(file);
    else out.reason = kind === 'affinity' ? 'Affinity no se puede leer en el navegador.' : 'Este tipo de archivo no tiene vista previa propia.';
    if (c) { out.thumb = toThumb(c); out.previewBlob = await toBlob(c, 0.85); }
  } catch (e) { out.reason = e?.message || 'No se pudo generar la vista previa.'; }
  return out;
}

export const fmtSize = n => {
  n = +n || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
};
