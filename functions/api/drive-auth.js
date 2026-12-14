// Cloudflare Pages Function: POST /api/drive-auth
// Mantiene la conexión con Google Drive sin que tengas que reconectar cada hora.
//  • «exchange»: canjea el código de Google (flujo "offline") y guarda el refresh token en Firestore
//                (colección driveTokens/{uid}, que solo lee este servidor: las reglas de Firestore bloquean al navegador).
//  • «refresh» : entrega un token de acceso nuevo (dura 1 h) usando ese refresh token, sin ventanas ni toques.
//  • «status»  : dice si el servidor está configurado y si ya hay una conexión guardada.
//  • «forget»  : borra la conexión guardada (botón Desconectar).
// Variables en Cloudflare Pages: GOOGLE_CLIENT_SECRET (Secret), FIREBASE_API_KEY, FIREBASE_SERVICE_ACCOUNT (ya existen para otras funciones).
// Opcional: GOOGLE_CLIENT_ID (si no existe usa el mismo de src/lib/drive.js).
import { json, parseSA, getAccessToken, fsBase, fromFs } from '../_lib/google.js';

const CLIENT_ID = '262261060132-98rm3vb1lkibu4lplu6sfv9c84btrdmf.apps.googleusercontent.com';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';

// El usuario debe tener la sesión de Firebase iniciada: devuelve su uid
async function uidOf(request, env) {
  const idToken = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!idToken || !env.FIREBASE_API_KEY) return null;
  const v = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${env.FIREBASE_API_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken })
  });
  if (!v.ok) return null;
  return (await v.json())?.users?.[0]?.localId || null;
}

const docUrl = (sa, uid) => `${fsBase(sa)}/driveTokens/${encodeURIComponent(uid)}`;

// Devuelve { refresh, email } o null
async function readStored(sa, access, uid) {
  const r = await fetch(docUrl(sa, uid), { headers: { Authorization: `Bearer ${access}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('Firestore no respondió: ' + (await r.text()).slice(0, 200));
  const f = (await r.json()).fields || {};
  const refresh = fromFs(f.refresh);
  return refresh ? { refresh, email: fromFs(f.email) || '' } : null;
}
async function saveRefresh(sa, access, uid, refresh, email) {
  const r = await fetch(`${docUrl(sa, uid)}?updateMask.fieldPaths=refresh&updateMask.fieldPaths=email&updateMask.fieldPaths=updatedAt`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { refresh: { stringValue: refresh }, email: { stringValue: email || '' }, updatedAt: { integerValue: String(Date.now()) } } })
  });
  if (!r.ok) throw new Error('No se pudo guardar la conexión: ' + (await r.text()).slice(0, 200));
}
const dropRefresh = (sa, access, uid) => fetch(docUrl(sa, uid), { method: 'DELETE', headers: { Authorization: `Bearer ${access}` } }).catch(() => {});

const google = (env, params) => fetch('https://oauth2.googleapis.com/token', {
  method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID || CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...params })
});

export async function onRequestPost({ request, env }) {
  try {
    const uid = await uidOf(request, env);
    if (!uid) return json({ error: 'No autorizado' }, 401);

    let body = {}; try { body = await request.json(); } catch { /* sin cuerpo */ }
    const action = body.action;
    const configured = !!env.GOOGLE_CLIENT_SECRET;
    if (action === 'status' && !configured) return json({ configured: false, hasRefresh: false });
    if (!configured) return json({ error: 'not_configured', detail: 'Falta la variable GOOGLE_CLIENT_SECRET en Cloudflare Pages.' }, 501);

    const sa = parseSA(env), access = await getAccessToken(sa);

    if (action === 'status') return json({ configured: true, hasRefresh: !!(await readStored(sa, access, uid)) });

    if (action === 'forget') { await dropRefresh(sa, access, uid); return json({ ok: true }); }

    if (action === 'exchange') {
      const code = String(body.code || '');
      if (!code) return json({ error: 'Falta el código de Google.' }, 400);
      const r = await google(env, { code, redirect_uri: 'postmessage', grant_type: 'authorization_code' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.access_token) return json({ error: 'google', detail: String(d.error_description || d.error || 'Google rechazó el código.').slice(0, 300) }, 400);
      if (!String(d.scope || '').split(' ').includes(SCOPE)) return json({ error: 'scope_denied' }, 403);
      // ¿De qué cuenta es este token? (para no mezclar la conexión guardada de una cuenta con otra)
      let email = '';
      try {
        const a = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', { headers: { Authorization: `Bearer ${d.access_token}` } });
        email = ((await a.json())?.user?.emailAddress || '').toLowerCase();
      } catch { /* sin correo: se compara solo si existe */ }
      let refresh = false;
      if (d.refresh_token) { await saveRefresh(sa, access, uid, d.refresh_token, email); refresh = true; }
      else {
        // Google solo entrega el refresh token la primera vez que la cuenta da el permiso. Si ya había uno de ESTA cuenta, se conserva.
        const old = await readStored(sa, access, uid);
        if (old && email && old.email === email) refresh = true;
        else if (old) await dropRefresh(sa, access, uid);
      }
      return json({ access_token: d.access_token, expires_in: d.expires_in || 3600, refresh });
    }

    if (action === 'refresh') {
      const stored = await readStored(sa, access, uid);
      if (!stored) return json({ error: 'no_refresh' }, 404);
      const r = await google(env, { refresh_token: stored.refresh, grant_type: 'refresh_token' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.access_token) {
        if (d.error === 'invalid_grant') { await dropRefresh(sa, access, uid); return json({ error: 'reauth' }, 401); } // revocado o vencido: hay que conectar de nuevo
        return json({ error: 'google', detail: String(d.error_description || d.error || '').slice(0, 300) }, 502);
      }
      return json({ access_token: d.access_token, expires_in: d.expires_in || 3600 });
    }

    return json({ error: 'Acción inválida' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: 'Error interno', detail: String(e?.message || e).slice(0, 200) }, 500);
  }
}
