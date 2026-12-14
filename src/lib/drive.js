// ─────────────────────────────────────────────────────────────────────────────
// Cliente mínimo de Google Drive para la Biblioteca.
//  • Permiso único: drive.file (la app solo ve lo que ella misma crea).
//  • Token con Google Identity Services (GIS), guardado SOLO en memoria (dura ~1 h).
//  • Todo lo que abre un popup (elegir cuenta / renovar) debe llamarse desde un toque del usuario.
// ─────────────────────────────────────────────────────────────────────────────

// Client ID público de OAuth (tipo "Aplicación web"). No es un secreto.
// Opción A: pégalo aquí.  Opción B: variable VITE_GOOGLE_CLIENT_ID en Cloudflare Pages.
export const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '262261060132-98rm3vb1lkibu4lplu6sfv9c84btrdmf.apps.googleusercontent.com';
export const hasClientId = () => /^\d+-[\w-]+\.apps\.googleusercontent\.com$/.test(CLIENT_ID);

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
export function disconnectDrive() { token = null; expiresAt = 0; session = null; everConnected = false; }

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
          token = resp.access_token; expiresAt = Date.now() + (+resp.expires_in || 3600) * 1000; everConnected = true;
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

// Conecta (toque del usuario) y devuelve los datos de la cuenta
export async function connectDrive({ chooseAccount = true } = {}) {
  await requestToken({ prompt: chooseAccount ? 'select_account' : '', hint: chooseAccount ? undefined : session?.email });
  const a = await getAbout();
  session = { email: a.user?.emailAddress || '', name: a.user?.displayName || '', photo: a.user?.photoLink || '', quota: a.storageQuota || null };
  return session;
}

// ── Llamadas autenticadas ──
async function authedFetch(url, init = {}, retried = false) {
  if (!isConnected()) {
    if (!everConnected) throw new DriveError('Conecta Drive primero.', 401, 'not_connected');
    await requestToken({ hint: session?.email }); // renovación: puede pedir un toque si el navegador bloquea el popup
  }
  const res = await fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` } });
  if (res.status === 401 && !retried) { token = null; await requestToken({ hint: session?.email }); return authedFetch(url, init, true); }
  return res;
}

async function toError(res) {
  let body = null; try { body = await res.json(); } catch { /* sin cuerpo */ }
  const e = body?.error, reason = e?.errors?.[0]?.reason || e?.status || '';
  let msg = e?.message || `Error de Drive (${res.status})`;
  if (reason === 'storageQuotaExceeded') msg = 'Tu Google Drive está lleno.';
  else if (reason === 'accessNotConfigured' || /has not been used in project|is disabled/i.test(msg)) msg = 'La API de Google Drive no está habilitada en el proyecto de Google Cloud.';
  else if (res.status === 403 && /rate/i.test(reason)) msg = 'Google pide ir más despacio. Reintenta en unos segundos.';
  return new DriveError(msg, res.status, reason);
}

export async function driveApi(path, { method = 'GET', query, json } = {}) {
  const qs = query ? '?' + new URLSearchParams(query) : '';
  const res = await authedFetch(`${API}${path}${qs}`, {
    method, headers: json ? { 'Content-Type': 'application/json' } : {}, body: json ? JSON.stringify(json) : undefined
  });
  if (!res.ok) throw await toError(res);
  return res.status === 204 ? null : res.json();
}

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
