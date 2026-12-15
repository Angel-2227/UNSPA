// ─────────────────────────────────────────────────────────────────────────────
// Enlaces que se pueden incrustar como video: YouTube, Google Drive y Vimeo.
//  embedOf(url) → { type, id, src, label } o null si es una página web normal.
//  No cambia nada en Firestore: el tipo se deduce del enlace cada vez que se muestra.
//  Este archivo también lo usa la función del servidor (functions/api/link-preview.js), por eso no toca el DOM.
// ─────────────────────────────────────────────────────────────────────────────

const parse = u => { try { return new URL(u); } catch { return null; } };
const bare = h => h.replace(/^(www|m|music)\./, '');

// "90", "1m30s", "1h2m3s" → segundos
function seconds(v) {
  if (!v) return 0;
  if (/^\d+$/.test(v)) return +v;
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(v);
  return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
}

function youtube(u) {
  const h = bare(u.hostname);
  let id = '';
  if (h === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (h === 'youtube.com' || h === 'youtube-nocookie.com') {
    const p = u.pathname.split('/').filter(Boolean);
    if (p[0] === 'watch') id = u.searchParams.get('v') || '';
    else if (['embed', 'shorts', 'live', 'v'].includes(p[0])) id = p[1] || '';
  } else return null;
  const list = u.searchParams.get('list') || '';
  id = /^[\w-]{11}$/.test(id) ? id : '';
  if (!id && !list) return null;
  const q = new URLSearchParams({ rel: '0', playsinline: '1' });
  const t = seconds(u.searchParams.get('t') || u.searchParams.get('start'));
  if (t) q.set('start', String(t));
  let src;
  if (id) { if (list) q.set('list', list); src = `https://www.youtube.com/embed/${id}?${q}`; }
  else { q.set('list', list); src = `https://www.youtube.com/embed/videoseries?${q}`; }
  return { type: 'youtube', id, list, src, label: 'YouTube' };
}

function drive(u) {
  const h = bare(u.hostname);
  if (h !== 'drive.google.com' && h !== 'docs.google.com') return null;
  const m = /\/file\/(?:u\/\d+\/)?d\/([\w-]{10,})/.exec(u.pathname);
  const id = m ? m[1] : (/^\/(open|uc)$/.test(u.pathname) ? u.searchParams.get('id') : '');
  if (!id || !/^[\w-]{10,}$/.test(id)) return null;
  return { type: 'drive', id, src: `https://drive.google.com/file/d/${id}/preview`, label: 'Google Drive' };
}

function vimeo(u) {
  const h = bare(u.hostname);
  if (h !== 'vimeo.com' && h !== 'player.vimeo.com') return null;
  const p = u.pathname.split('/').filter(Boolean);
  if (h === 'player.vimeo.com' && p[0] === 'video') p.shift();
  const id = p.find(x => /^\d{5,}$/.test(x));
  if (!id) return null;
  const hash = u.searchParams.get('h') || (p[p.indexOf(id) + 1] && /^[\da-f]{8,}$/i.test(p[p.indexOf(id) + 1]) ? p[p.indexOf(id) + 1] : '');
  return { type: 'vimeo', id, src: `https://player.vimeo.com/video/${id}${hash ? `?h=${hash}` : ''}`, label: 'Vimeo' };
}

export function embedOf(raw) {
  const u = parse(raw);
  if (!u || !/^https?:$/.test(u.protocol)) return null;
  return youtube(u) || drive(u) || vimeo(u);
}
