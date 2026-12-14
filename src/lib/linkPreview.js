// Vista previa de páginas web: pide al servidor (/api/link-preview) la imagen de la página y la vuelve miniatura + vista previa grande.
import { auth } from '../firebase';
import { makeThumbs } from './previews';

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/svg+xml': 'svg' };
const cache = new Map();

// Devuelve { title, description, thumb, previewBlob, source, reason }. Nunca lanza: si falla, thumb = null y reason explica por qué.
// screenshot: true → fuerza una captura de la página en vez de la imagen que ella declara. fresh: ignora lo guardado en memoria.
export function getLinkPreview(url, { screenshot = false, fresh = false } = {}) {
  const key = `${screenshot ? 's' : 'a'}|${url}`;
  if (!fresh && cache.has(key)) return cache.get(key);
  const p = (async () => {
    const out = { title: '', description: '', thumb: null, previewBlob: null, source: 'none', reason: '' };
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) throw new Error('Inicia sesión para generar la vista previa.');
      const r = await fetch('/api/link-preview', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` }, body: JSON.stringify({ url, screenshot }) });
      let d = null; try { d = await r.json(); } catch { /* no es JSON: la función no está publicada */ }
      if (!d) throw new Error('La vista previa de páginas web necesita publicar la app (no funciona en el modo de desarrollo local).');
      if (!r.ok) throw new Error(d.error || 'No se pudo leer la página.');
      out.title = d.title || ''; out.description = d.description || ''; out.source = d.source || 'none';
      if (d.image?.b64) {
        const bin = atob(d.image.b64), u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        const file = new File([u8], `vista.${EXT[d.image.type] || 'jpg'}`, { type: d.image.type });
        const th = await makeThumbs(file);
        out.thumb = th.thumb; out.previewBlob = th.previewBlob;
        if (!th.thumb) out.reason = th.reason || 'No se pudo preparar la imagen de la página.';
      } else out.reason = d.reason || 'Esa página no tiene imagen de vista previa.';
    } catch (e) { out.reason = e?.message || 'No se pudo generar la vista previa.'; }
    return out;
  })();
  cache.set(key, p);
  p.then(o => { if (!o.thumb) cache.delete(key); }); // los fallos no se recuerdan: se puede reintentar
  return p;
}
