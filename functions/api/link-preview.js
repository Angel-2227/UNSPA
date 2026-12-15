// Cloudflare Pages Function: POST /api/link-preview   { url, screenshot?: boolean }
// Devuelve la vista previa de una página web para la Biblioteca: título, descripción e imagen (base64).
//  1) La imagen que la propia página declara para compartirse (og:image / twitter:image).
//  2) Si no hay (o si se pide «screenshot»), una captura de la página con un servicio externo (microlink.io, luego thum.io).
// Solo usuarios con sesión de Firebase (variable FIREBASE_API_KEY, la misma del chat).
import { json } from '../_lib/google.js';
import { embedOf } from '../../src/lib/embeds.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const MAX_HTML = 600 * 1024;
const MAX_IMG = 4 * 1024 * 1024;

const blockedHost = h => !h.includes('.') || h.includes(':') || /(^|\.)(localhost|local|internal|lan|home|corp)$/i.test(h)
  || /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h);
function cleanUrl(input) {
  try {
    const u = new URL(String(input || '').trim());
    if (!/^https?:$/.test(u.protocol) || blockedHost(u.hostname)) return null;
    return u;
  } catch { return null; }
}

const entities = s => String(s || '').replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => {
  const k = e.toLowerCase();
  if (k === 'amp') return '&'; if (k === 'lt') return '<'; if (k === 'gt') return '>'; if (k === 'quot') return '"'; if (k === 'apos') return "'"; if (k === 'nbsp') return ' ';
  const n = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
  try { return String.fromCodePoint(n); } catch { return m; }
});
const attrs = tag => {
  const o = {}; const re = /([a-zA-Z:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g; let m;
  while ((m = re.exec(tag))) o[m[1].toLowerCase()] = entities(m[3] ?? m[4] ?? m[5] ?? '');
  return o;
};

// Lee hasta `max` bytes del cuerpo
async function readLimited(res, max) {
  const reader = res.body?.getReader(); if (!reader) return new Uint8Array(await res.arrayBuffer());
  const chunks = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); n += value.length;
    if (n >= max) { try { await reader.cancel(); } catch { /* ya cerrado */ } break; }
  }
  const out = new Uint8Array(Math.min(n, max)); let o = 0;
  for (const c of chunks) { const take = Math.min(c.length, out.length - o); out.set(c.subarray(0, take), o); o += take; if (o >= out.length) break; }
  return out;
}
const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };

async function getImage(url, referer) {
  try {
    const u = cleanUrl(url); if (!u) return null;
    const r = await fetch(u.href, { headers: { 'User-Agent': UA, Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8', ...(referer ? { Referer: referer } : {}) }, redirect: 'follow', signal: AbortSignal.timeout(12000) });
    if (!r.ok) return null;
    const type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!/^image\/(png|jpe?g|webp|gif|avif|svg\+xml)$/.test(type)) return null;
    if (+r.headers.get('content-length') > MAX_IMG) return null;
    const bytes = await readLimited(r, MAX_IMG + 1);
    if (bytes.length > MAX_IMG || bytes.length < 800) return null; // vacío o un píxel de rastreo
    return { b64: b64(bytes), type };
  } catch { return null; }
}


// Videos incrustables (YouTube, Vimeo, Drive): título y miniatura sin abrir la página
async function videoMeta(emb, u) {
  let title = '', image = null;
  try {
    if (emb.type === 'youtube' && emb.id) {
      const o = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${emb.id}`)}`, { signal: AbortSignal.timeout(8000) });
      if (o.ok) title = String((await o.json())?.title || '').slice(0, 140);
      image = await getImage(`https://i.ytimg.com/vi/${emb.id}/maxresdefault.jpg`) || await getImage(`https://i.ytimg.com/vi/${emb.id}/hqdefault.jpg`);
    } else if (emb.type === 'vimeo') {
      const o = await fetch(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(u.href)}`, { signal: AbortSignal.timeout(8000) });
      if (o.ok) { const d = await o.json(); title = String(d?.title || '').slice(0, 140); if (d?.thumbnail_url) image = await getImage(d.thumbnail_url.replace(/_\d+(x\d+)?(\.\w+)$/, '_1280$2')) || await getImage(d.thumbnail_url); }
    } else if (emb.type === 'drive') {
      // Solo responde con imagen si el archivo está compartido con «cualquiera con el enlace»
      image = await getImage(`https://drive.google.com/thumbnail?id=${emb.id}&sz=w1280`);
    }
  } catch { /* se sigue con el camino normal o sin miniatura */ }
  return { title, image };
}

// Captura de pantalla con servicios externos (gratis, con límite de uso: se usan solo si hace falta)
async function screenshot(u) {
  try {
    const q = new URLSearchParams({ url: u.href, screenshot: 'true', meta: 'false', 'viewport.width': '1280', 'viewport.height': '800', type: 'jpeg', waitUntil: 'networkidle2' });
    const r = await fetch(`https://api.microlink.io/?${q}`, { signal: AbortSignal.timeout(25000) });
    if (r.ok) { const d = await r.json(); const img = d?.data?.screenshot?.url && await getImage(d.data.screenshot.url); if (img) return img; }
  } catch { /* siguiente servicio */ }
  return getImage(`https://image.thum.io/get/width/1280/crop/800/noanimate/${u.href}`);
}

export async function onRequestPost({ request, env }) {
  try {
    const idToken = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    if (!idToken || !env.FIREBASE_API_KEY) return json({ error: 'No autorizado' }, 401);
    const v = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${env.FIREBASE_API_KEY}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken })
    });
    if (!v.ok) return json({ error: 'No autorizado' }, 401);

    const body = await request.json().catch(() => ({}));
    const u = cleanUrl(body.url);
    if (!u) return json({ error: 'Ese enlace no es válido.' }, 400);
    const wantShot = !!body.screenshot;

    let title = '', description = '', image = null, source = 'none', reason = '';

    // Video de YouTube / Vimeo / Drive: miniatura propia del video (una captura de su página no sirve)
    const emb = embedOf(u.href);
    if (emb) {
      const m = await videoMeta(emb, u);
      if (m.image) return json({ title: m.title, description: '', image: m.image, source: 'video', reason: '' });
      if (emb.type === 'drive') return json({ title: '', description: '', image: null, source: 'none', reason: 'Drive solo da miniatura si el video está compartido con «cualquiera con el enlace». Puedes elegir una a mano desde el visor.' });
      title = m.title;
    }

    if (!wantShot) {
      // 1) La página: título, descripción e imagen para compartir
      try {
        const r = await fetch(u.href, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,image/*;q=0.8', 'Accept-Language': 'es,en;q=0.8' }, redirect: 'follow', signal: AbortSignal.timeout(9000) });
        const type = (r.headers.get('content-type') || '').toLowerCase();
        if (r.ok && type.startsWith('image/')) {
          image = await getImage(r.url); if (image) source = 'image';
        } else if (r.ok && /html|xml/.test(type)) {
          const html = new TextDecoder('utf-8').decode(await readLimited(r, MAX_HTML));
          const base = new URL(r.url || u.href), meta = {}, links = [];
          for (const m of html.matchAll(/<meta\b[^>]*>/gi)) { const a = attrs(m[0]); const k = (a.property || a.name || '').toLowerCase(); if (k && a.content && !meta[k]) meta[k] = a.content; }
          for (const m of html.matchAll(/<link\b[^>]*>/gi)) { const a = attrs(m[0]); if (/image_src/i.test(a.rel || '') && a.href) links.push(a.href); }
          title = (meta['og:title'] || meta['twitter:title'] || entities((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1] || '')).replace(/\s+/g, ' ').trim().slice(0, 140);
          description = (meta['og:description'] || meta['twitter:description'] || meta.description || '').replace(/\s+/g, ' ').trim().slice(0, 240);
          const cands = [meta['og:image:secure_url'], meta['og:image'], meta['og:image:url'], meta['twitter:image'], meta['twitter:image:src'], ...links].filter(Boolean);
          for (const c of [...new Set(cands)].slice(0, 3)) {
            let abs; try { abs = new URL(c, base).href; } catch { continue; }
            image = await getImage(abs, base.href);
            if (image) { source = 'og'; break; }
          }
          if (!image) reason = 'La página no declara una imagen de vista previa.';
        } else if (!r.ok) reason = `La página respondió ${r.status}.`;
      } catch (e) { reason = 'No se pudo abrir la página desde el servidor.'; }
    }

    // 2) Captura de pantalla (si no hubo imagen, o si se pidió)
    if (!image) {
      image = await screenshot(u);
      if (image) { source = 'screenshot'; reason = ''; } else if (!reason) reason = 'No se pudo generar una captura de esa página.';
    }

    return json({ title, description, image, source, reason: image ? '' : reason });
  } catch (e) {
    console.error(e);
    return json({ error: 'Error interno', detail: String(e?.message || e).slice(0, 200) }, 500);
  }
}
