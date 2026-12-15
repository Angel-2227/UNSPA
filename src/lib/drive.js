// ─────────────────────────────────────────────────────────────────────────────
// Cliente mínimo de Google Drive para la Biblioteca.
//  • Permiso único: drive.file (la app solo ve lo que ella misma crea).
//  • Token de acceso en memoria (dura ~1 h).
//  • RECONEXIÓN AUTOMÁTICA: al conectar, Google entrega un código que /api/drive-auth canjea por un «refresh token»
//    guardado en el servidor. Con él se pide un token nuevo cuando haga falta, sin popup y aunque recargues la página.
//    Si el servidor no está configurado (falta GOOGLE_CLIENT_SECRET), se usa el modo anterior (popup de Google).
//  • Todo lo que abre un popup (elegir cuenta) debe llamarse desde un toque del usuario.
// ─────────────────────────────────────────────────────────────────────────────

// Client ID público de OAuth (tipo "Aplicación web"). No es un secreto.
// Opción A: pégalo aquí.  Opción B: variable VITE_GOOGLE_CLIENT_ID en Cloudflare Pages.
export const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '262261060132-98rm3vb1lkibu4lplu6sfv9c84btrdmf.apps.googleusercontent.com';
export const hasClientId = () => /^\d+-[\w-]+\.apps\.googleusercontent\.com$/.test(CLIENT_ID);

import { auth } from '../firebase';

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3';
export const FOLDER_MIME = 'application/vnd.google-apps.folder';
export const folderUrl = id => `https://drive.google.com/drive/folders/${id}`;

export class DriveError extends Error {
  constructor(message, status = 0, reason = '') { super(message); this.name = 'DriveError'; this.status = status; this.reason = reason; }
}

// ── Estado en memoria ──
let token = null, expiresAt = 0, everConnected = false, session = null, pending = null;
export const isConnected = () => !!token && Date.now() < expiresAt - 30000;
export const getSession = () => session;
export const tokenExpiresAt = () => expiresAt;
// ¿El error es de sesión (no conectado / token vencido / popup bloqueado)? Sirve para mostrar «Reconectar»
export const isAuthError = e => e?.reason === 'not_connected' || e?.status === 401 || e?.reason === 'popup_failed_to_open' || e?.reason === 'popup_closed';
export function disconnectDrive() {
  token = null; expiresAt = 0; session = null; everConnected = false;
  if (probed) probed.hasRefresh = false;
  serverCall('forget').catch(() => {}); // borra también la conexión guardada en el servidor
}

// ── Servidor: reconexión automática ──
let probed = null, serverOff = false, renewing = null;
async function serverCall(action, extra = {}) {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) return { ok: false, status: 401, data: null };
  let res;
  try {
    res = await fetch('/api/drive-auth', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` }, body: JSON.stringify({ action, ...extra }) });
  } catch { return { ok: false, status: 0, data: null }; }
  let data = null; try { data = await res.json(); } catch { /* respuesta que no es JSON (p. ej. en desarrollo local) */ }
  return { ok: res.ok, status: res.status, data };
}
// ¿Está configurado el servidor y ya hay una conexión guardada? Se consulta al abrir la Biblioteca, ANTES de cualquier toque
export async function probeAutoReconnect() {
  if (probed) return probed;
  const r = await serverCall('status');
  if (r.ok && r.data) probed = { configured: !!r.data.configured, hasRefresh: !!r.data.hasRefresh };
  else if (r.status && r.status !== 0 && r.status < 500) probed = { configured: false, hasRefresh: false }; // sin función en el servidor: modo anterior
  return probed || { configured: false, hasRefresh: false };
}
export const autoReconnectState = () => (probed?.configured ? (probed.hasRefresh ? 'on' : 'ready') : 'off');
export const canAutoReconnect = () => !!probed?.hasRefresh && !serverOff;

// Token nuevo desde el servidor (sin popup). true si quedó conectado.
export function renewFromServer() {
  if (serverOff || (probed && !probed.hasRefresh)) return Promise.resolve(false);
  if (renewing) return renewing;
  renewing = (async () => {
    const r = await serverCall('refresh');
    if (r.ok && r.data?.access_token) { setToken(r.data.access_token, r.data.expires_in); if (probed) probed.hasRefresh = true; return true; }
    // Respuestas definitivas: no hay conexión guardada / servidor sin configurar / Google la revocó. Errores de red o 5xx: se reintenta luego.
    if (r.status === 404 || r.status === 501 || r.status === 401) { serverOff = true; if (probed) probed.hasRefresh = false; }
    return false;
  })().finally(() => { renewing = null; });
  return renewing;
}
function setToken(t, secs) { token = t; expiresAt = Date.now() + (+secs || 3600) * 1000; everConnected = true; }
const loadSession = async () => {
  const a = await getAbout();
  session = { email: a.user?.emailAddress || '', name: a.user?.displayName || '', photo: a.user?.photoLink || '', quota: a.storageQuota || null };
  return session;
};
// Reconecta sin tocar nada (al abrir la Biblioteca o al volver a la pestaña). Devuelve la sesión o null.
export async function autoConnect() {
  if (isConnected() && session) return session;
  if (!(await renewFromServer())) return null;
  try { return await loadSession(); } catch { return null; }
}
// Renueva ya (antes de que venza): servidor primero; si no, intento silencioso con Google (puede fallar si el navegador bloquea el popup)
export async function renewToken() {
  if (isConnected() && expiresAt - Date.now() > 5 * 60 * 1000) return true; // ya se renovó por otro camino
  if (await renewFromServer()) return true;
  if (!everConnected) return false;
  try { await requestToken({ hint: session?.email }); return true; } catch { return false; }
}

// ── Carga de GIS (bajo demanda, sin tocar index.html) ──
let gisPromise = null;
function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!gisPromise) {
    gisPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { gisPromise = null; reject(new DriveError('No se pudo cargar el inicio de sesión de Google. Revisa tu conexión.', 0, 'gis_load')); };
      document.head.appendChild(s);
    });
  }
  return gisPromise;
}

// ── Token ──
// prompt: 'select_account' (elegir cuenta) | '' (silencioso si la sesión de Google lo permite)
export function requestToken({ prompt = '', hint } = {}) {
  if (pending) return pending;
  pending = (async () => {
    if (!hasClientId()) throw new DriveError('Falta configurar el Client ID de Google (src/lib/drive.js).', 0, 'no_client_id');
    await loadGis();
    return new Promise((resolve, reject) => {
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID,
        scope: SCOPE,
        callback: resp => {
          if (resp.error) return reject(new DriveError(resp.error_description || 'Google rechazó la conexión.', 401, resp.error));
          if (!window.google.accounts.oauth2.hasGrantedAllScopes(resp, SCOPE)) return reject(new DriveError('Falta aceptar el permiso de Drive. Vuelve a conectar y deja marcada la casilla.', 403, 'scope_denied'));
          setToken(resp.access_token, resp.expires_in);
          resolve(token);
        },
        error_callback: err => {
          const t = err?.type;
          reject(new DriveError(t === 'popup_closed' ? 'Cerraste la ventana de Google antes de terminar.' : t === 'popup_failed_to_open' ? 'El navegador bloqueó la ventana de Google. Toca de nuevo el botón.' : 'No se pudo conectar con Google.', 401, t || 'gis_error'));
        }
      });
      const opts = { prompt };
      if (hint) opts.hint = hint;
      client.requestAccessToken(opts);
    });
  })().finally(() => { pending = null; });
  return pending;
}

export const preloadGis = () => { if (hasClientId()) loadGis().catch(() => {}); };

// Flujo con código (offline): el servidor lo canjea y guarda el refresh token. Debe llamarse dentro de un toque del usuario.
function requestCode({ choose, hint }) {
  return new Promise((resolve, reject) => {
    const g = window.google?.accounts?.oauth2;
    if (!g?.initCodeClient) return reject(new DriveError('Google todavía está cargando. Toca de nuevo el botón.', 0, 'gis_load'));
    const cfg = {
      client_id: CLIENT_ID, scope: SCOPE, ux_mode: 'popup',
      callback: resp => (resp.error ? reject(new DriveError(resp.error_description || 'Google rechazó la conexión.', 401, resp.error)) : resolve(resp.code)),
      error_callback: err => {
        const t = err?.type;
        reject(new DriveError(t === 'popup_closed' ? 'Cerraste la ventana de Google antes de terminar.' : t === 'popup_failed_to_open' ? 'El navegador bloqueó la ventana de Google. Toca de nuevo el botón.' : 'No se pudo conectar con Google.', 401, t || 'gis_error'));
      }
    };
    if (choose) cfg.select_account = true; else if (hint) cfg.login_hint = hint;
    if (!probed?.hasRefresh) cfg.prompt = 'consent'; // sin conexión guardada: pide el permiso de nuevo para que Google entregue el refresh token
    g.initCodeClient(cfg).requestCode();
  });
}

// Conecta (toque del usuario) y devuelve los datos de la cuenta
export async function connectDrive({ chooseAccount = true, hint } = {}) {
  const h = chooseAccount ? undefined : (hint || session?.email);
  if (probed?.configured) {
    await loadGis();
    const code = await requestCode({ choose: chooseAccount, hint: h });
    const r = await serverCall('exchange', { code });
    if (!r.ok || !r.data?.access_token) {
      const e = r.data?.error;
      throw new DriveError(e === 'scope_denied' ? 'Falta aceptar el permiso de Drive. Vuelve a conectar y deja marcada la casilla.' : (r.data?.detail || 'No se pudo completar la conexión con Google.'), r.status || 0, e || 'exchange');
    }
    setToken(r.data.access_token, r.data.expires_in);
    serverOff = false; probed.hasRefresh = !!r.data.refresh;
  } else {
    await requestToken({ prompt: chooseAccount ? 'select_account' : '', hint: h });
  }
  return loadSession();
}

// ── Llamadas autenticadas ──
async function authedFetch(url, init = {}, retried = false) {
  if (!isConnected() && !(await renewFromServer())) {
    if (!everConnected) throw new DriveError('Conecta Drive primero.', 401, 'not_connected');
    await requestToken({ hint: session?.email }); // sin servidor: puede pedir un toque si el navegador bloquea el popup
  }
  let res;
  try { res = await fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` } }); }
  catch { throw new DriveError('Sin conexión con Google Drive. Revisa tu internet y reintenta.', 0, 'network'); }
  if (res.status === 401 && !retried) {
    token = null;
    if (!(await renewFromServer())) await requestToken({ hint: session?.email });
    return authedFetch(url, init, true);
  }
  return res;
}

// Mensajes claros para cada falla típica de Drive (cuota, límites, permisos, archivo perdido, sesión)
function explain(status, reason, raw) {
  const r = String(reason || '');
  if (r === 'storageQuotaExceeded') return 'Tu Google Drive está lleno. Libera espacio en drive.google.com/settings/storage y reintenta.';
  if (r === 'accessNotConfigured' || /has not been used in project|is disabled/i.test(raw || '')) return 'La API de Google Drive no está habilitada en el proyecto de Google Cloud.';
  if (r === 'dailyLimitExceeded' || r === 'quotaExceeded') return 'Se agotó el límite diario de Google Drive para esta app. Intenta de nuevo más tarde.';
  if (/ratelimit/i.test(r) || status === 429) return 'Google pide ir más despacio. Reintenta en unos segundos.';
  if (status === 401) return 'Tu sesión de Drive venció. Toca «Reconectar» para continuar.';
  if (status === 403) return 'Drive no permite esta acción. Revisa que estés en la cuenta correcta y que el archivo siga en su carpeta.';
  if (status === 404) return 'No se encontró el archivo en Drive. Puede que lo hayas borrado o que sea de otra cuenta.';
  if (status >= 500) return 'Google Drive tuvo un problema temporal. Reintenta en un momento.';
  return raw || `Error de Drive (${status})`;
}
async function toError(res) {
  let body = null; try { body = await res.json(); } catch { /* sin cuerpo */ }
  const e = body?.error, reason = e?.errors?.[0]?.reason || e?.status || '';
  return new DriveError(explain(res.status, reason, e?.message), res.status, reason);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Reintenta con espera creciente: límite de velocidad (siempre) y errores 5xx (solo si repetir no duplica nada)
const retryable = (err, method) => err.status === 429 || (err.status === 403 && /ratelimit/i.test(err.reason)) || (err.status >= 500 && method !== 'POST');

export async function driveApi(path, { method = 'GET', query, json } = {}) {
  const qs = query ? '?' + new URLSearchParams(query) : '';
  for (let a = 0; ; a++) {
    const res = await authedFetch(`${API}${path}${qs}`, {
      method, headers: json ? { 'Content-Type': 'application/json' } : {}, body: json ? JSON.stringify(json) : undefined
    });
    if (res.ok) return res.status === 204 ? null : res.json();
    const err = await toError(res);
    if (a < 3 && retryable(err, method)) { await sleep(700 * 2 ** a + Math.random() * 300); continue; }
    throw err;
  }
}

// Recorre todas las páginas de un listado de archivos (pageSize 1000)
export async function listAll(q, fields) {
  const out = []; let pageToken = '';
  do {
    const r = await driveApi('/files', { query: { q, fields: `nextPageToken,files(${fields})`, pageSize: '1000', spaces: 'drive', ...(pageToken ? { pageToken } : {}) } });
    out.push(...(r.files || [])); pageToken = r.nextPageToken || '';
  } while (pageToken);
  return out;
}
// Cambia solo algunas appProperties (null borra la clave)
export const patchProps = (id, props) => driveApi(`/files/${encodeURIComponent(id)}`, { method: 'PATCH', query: { fields: 'id' }, json: { appProperties: props } });

export const getAbout = () => driveApi('/about', { query: { fields: 'user(displayName,emailAddress,photoLink),storageQuota(limit,usage)' } });

// Carpeta por id; null si no existe, no es accesible o está en la papelera
export async function getFolder(id) {
  try {
    const f = await driveApi(`/files/${encodeURIComponent(id)}`, { query: { fields: 'id,name,trashed,mimeType,webViewLink' } });
    return f.trashed ? null : f;
  } catch (e) { if (e.status === 404) return null; throw e; }
}

const esc = s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

// Busca una carpeta creada por la app con esa clave (appProperties.unspaKey): permite reconstruir sin Firestore
export async function findFolderByKey(key, parentId) {
  let q = `mimeType='${FOLDER_MIME}' and trashed=false and appProperties has { key='unspaKey' and value='${esc(key)}' }`;
  if (parentId) q += ` and '${esc(parentId)}' in parents`;
  const r = await driveApi('/files', { query: { q, fields: 'files(id,name,webViewLink)', pageSize: '5', spaces: 'drive' } });
  return r.files?.[0] || null;
}

export const createFolder = (name, parentId, appProperties = {}) => driveApi('/files', {
  method: 'POST', query: { fields: 'id,name,webViewLink' },
  json: { name, mimeType: FOLDER_MIME, parents: parentId ? [parentId] : undefined, appProperties: { unspa: '1', ...appProperties } }
});

// ─────────────────────────────────────────────────────────────────────────────
// Etapa 2: subida, descarga y papelera
// ─────────────────────────────────────────────────────────────────────────────
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FILE_FIELDS = 'id,name,mimeType,size,webViewLink,appProperties';
export const fileUrl = (id, email) => `https://drive.google.com/file/d/${id}/view${email ? `?authuser=${encodeURIComponent(email)}` : ''}`;
export const previewUrl = (id, email) => `https://drive.google.com/file/d/${id}/preview${email ? `?authuser=${encodeURIComponent(email)}` : ''}`;
export const downloadUrl = (id, email) => `https://drive.google.com/uc?id=${id}&export=download${email ? `&authuser=${encodeURIComponent(email)}` : ''}`;

// Garantiza un token vigente. Llamar lo PRIMERO dentro de un toque del usuario (puede abrir popup).
export async function ensureToken(hint) {
  if (!isConnected() && !(await renewFromServer())) {
    if (!everConnected && !hint) throw new DriveError('Conecta Drive primero.', 401, 'not_connected');
    await requestToken({ hint: hint || session?.email });
  }
  return token;
}

const aborted = () => new DriveError('Subida cancelada.', 0, 'aborted');

// XMLHttpRequest para tener progreso de subida (fetch no lo da)
function xhr(method, url, { headers = {}, body = null, onProgress, signal } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(aborted());
    const x = new XMLHttpRequest();
    x.open(method, url);
    Object.entries(headers).forEach(([k, v]) => x.setRequestHeader(k, v));
    if (onProgress && x.upload) x.upload.onprogress = e => e.lengthComputable && onProgress(e.loaded);
    x.onload = () => resolve({ status: x.status, text: x.responseText, header: n => x.getResponseHeader(n) });
    x.onerror = () => reject(new DriveError('Se cortó la conexión durante la subida.', 0, 'network'));
    x.ontimeout = x.onerror;
    x.onabort = () => reject(aborted());
    signal?.addEventListener('abort', () => x.abort(), { once: true });
    x.send(body);
  });
}
const parseJson = t => { try { return JSON.parse(t); } catch { return null; } };
const errFromXhr = r => {
  const e = parseJson(r.text)?.error, reason = e?.errors?.[0]?.reason || e?.status || '';
  return new DriveError(explain(r.status, reason, e?.message), r.status, reason);
};

// Archivos pequeños: una sola petición multipart
async function uploadSimple(file, meta, { onProgress, signal }, retried = false) {
  await ensureToken();
  const b = 'unspa' + Math.random().toString(36).slice(2);
  const body = new Blob([
    `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${meta.mimeType}\r\n\r\n`,
    file, `\r\n--${b}--`
  ]);
  const r = await xhr('POST', `${UPLOAD}?uploadType=multipart&fields=${FILE_FIELDS}`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${b}` },
    body, signal, onProgress: l => onProgress?.(Math.min(1, l / body.size))
  });
  if (r.status === 401 && !retried) { token = null; return uploadSimple(file, meta, { onProgress, signal }, true); } // ensureToken() renueva solo
  if (r.status < 200 || r.status >= 300) throw errFromXhr(r);
  onProgress?.(1);
  return parseJson(r.text);
}

// Archivos grandes: subida reanudable por trozos (PSD, AI, RAW…). Si se corta, pregunta hasta dónde llegó y sigue.
const CHUNK = 8 * 1024 * 1024; // múltiplo de 256 KiB, como pide Drive
async function uploadResumable(file, meta, { onProgress, signal }) {
  const res = await authedFetch(`${UPLOAD}?uploadType=resumable&fields=${FILE_FIELDS}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': meta.mimeType, 'X-Upload-Content-Length': String(file.size) },
    body: JSON.stringify(meta)
  });
  if (!res.ok) throw await toError(res);
  const loc = res.headers.get('Location');
  if (!loc) throw new DriveError('Drive no devolvió la dirección de subida. Reintenta.', 0, 'no_session_uri');

  let offset = 0, fails = 0;
  while (offset < file.size) {
    const end = Math.min(offset + CHUNK, file.size);
    try {
      const r = await xhr('PUT', loc, {
        headers: { 'Content-Range': `bytes ${offset}-${end - 1}/${file.size}` },
        body: file.slice(offset, end), signal,
        onProgress: l => onProgress?.((offset + l) / file.size)
      });
      if (r.status === 200 || r.status === 201) { onProgress?.(1); return parseJson(r.text); }
      if (r.status === 308) { const m = /bytes=0-(\d+)/.exec(r.header('Range') || ''); offset = m ? +m[1] + 1 : 0; fails = 0; continue; }
      if (r.status >= 500 || r.status === 429) throw new DriveError('Drive no respondió.', r.status, 'server');
      throw errFromXhr(r);
    } catch (e) {
      if (e.reason === 'aborted' || (e.status && e.status < 500 && e.status !== 429 && e.reason !== 'network')) throw e;
      if (++fails > 5) throw new DriveError('No se pudo terminar la subida. Revisa tu conexión y reintenta.', 0, 'network');
      await sleep(1000 * fails);
      // ¿hasta dónde llegó Drive?
      try {
        const q = await xhr('PUT', loc, { headers: { 'Content-Range': `bytes */${file.size}` }, signal });
        if (q.status === 200 || q.status === 201) { onProgress?.(1); return parseJson(q.text); }
        if (q.status === 308) { const m = /bytes=0-(\d+)/.exec(q.header('Range') || ''); offset = m ? +m[1] + 1 : 0; }
      } catch (e2) { if (e2.reason === 'aborted') throw e2; }
    }
  }
  throw new DriveError('La subida terminó sin confirmación de Drive.', 0, 'no_confirmation');
}

// Sube un archivo (File o Blob) a una carpeta. onProgress recibe 0..1. Devuelve el archivo de Drive.
export function uploadFile({ file, name, parentId, appProperties = {}, onProgress, signal }) {
  const meta = { name: name || file.name, parents: [parentId], mimeType: file.type || 'application/octet-stream', appProperties: { unspa: '1', ...appProperties } };
  return file.size > 0 && file.size > 5 * 1024 * 1024
    ? uploadResumable(file, meta, { onProgress, signal })
    : uploadSimple(file, meta, { onProgress, signal });
}

// Descarga el contenido (con el token) como Blob
export async function downloadBlob(id) {
  const res = await authedFetch(`${API}/files/${encodeURIComponent(id)}?alt=media`);
  if (!res.ok) throw await toError(res);
  return res.blob();
}

// Tamaño de un archivo en bytes (0 si no se pudo saber)
export async function fileSize(id) {
  try { return +(await driveApi(`/files/${encodeURIComponent(id)}`, { query: { fields: 'size' } })).size || 0; } catch { return 0; }
}

// Descarga solo un tramo (bytes start..end, ambos incluidos). Sirve para abrir PDFs grandes sin bajarlos completos.
export async function downloadRange(id, start, end) {
  const res = await authedFetch(`${API}/files/${encodeURIComponent(id)}?alt=media`, { headers: { Range: `bytes=${start}-${end}` } });
  if (res.status === 206) return res.arrayBuffer();
  if (res.ok) { try { res.body?.cancel(); } catch { /* nada */ } throw new DriveError('Drive no permite leer por tramos este archivo.', 0, 'no_range'); }
  throw await toError(res);
}

// Manda a la papelera de Drive (recuperable 30 días)
export const trashFile = id => driveApi(`/files/${encodeURIComponent(id)}`, { method: 'PATCH', json: { trashed: true }, query: { fields: 'id' } });
export const renameFile = (id, name) => driveApi(`/files/${encodeURIComponent(id)}`, { method: 'PATCH', json: { name }, query: { fields: 'id,name' } });
