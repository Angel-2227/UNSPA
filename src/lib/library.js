// ─────────────────────────────────────────────────────────────────────────────
// Biblioteca — configuración (Firestore) y estructura de carpetas (Drive)
//
//  Firestore:  users/{uid}/library/_config  →  { roots: {main, second}, folders: {...}, accountEmail }
//    · roots   = id de la carpeta raíz de cada carrera.
//    · folders = ids por semestre ("main:4") y por materia (id de la materia, sobrevive a renombres).
//  Separado del documento users/{uid} a propósito: "Reiniciar sistema" solo borra ese documento.
//
//  Drive:  Biblioteca Diseño UNSPA / Semestre 04 / Materia / Trabajo / { original, preview }
//  Todo se crea "perezosamente" y cada carpeta lleva appProperties.unspaKey, así se puede
//  encontrar (y no duplicar) aunque se pierda la configuración de Firestore.
// ─────────────────────────────────────────────────────────────────────────────
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, onSnapshot, arrayUnion, increment, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { getFolder, findFolderByKey, createFolder, uploadFile, downloadBlob, trashFile, renameFile, patchProps } from './drive';
import { norm } from './plan';
import { careerData } from './double';
import { ensureGrades, effEntry, subjectAvg, has_ } from './grades';
import { makeThumbs, isSmallWebImage } from './previews';
import { getLinkPreview } from './linkPreview';

export const ROOT_NAME_MAIN = 'Biblioteca Diseño UNSPA';
export const rootName = (root, career) => career === 'second'
  ? `Biblioteca ${root.doble?.config?.programName || 'Segunda carrera'} UNSPA`
  : ROOT_NAME_MAIN;

export const semFolderName = n => `Semestre ${String(n).padStart(2, '0')}`;
export const cleanName = s => String(s || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Sin nombre';
const hash = s => { let h = 5381; for (const c of s) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return h.toString(36); };

// ── Configuración en Firestore ──
const cfgRef = uid => doc(db, 'users', uid, 'library', '_config');
const patchConfig = (uid, p) => setDoc(cfgRef(uid), { ...p, updatedAt: serverTimestamp() }, { merge: true });

export async function loadConfig(uid) {
  const s = await getDoc(cfgRef(uid));
  const d = s.exists() ? s.data() : {};
  return { roots: d.roots || {}, folders: d.folders || {}, accountEmail: d.accountEmail || '', counts: d.counts || {} };
}
// Mezcla datos en _config (se usa al reconstruir desde Drive)
export const mergeConfig = (uid, p) => patchConfig(uid, p);
export const saveAccount = (uid, email) => patchConfig(uid, { accountEmail: email });
// Cambio de cuenta de Google: las carpetas viejas pertenecen a otra cuenta, se empieza de cero
export async function resetConfig(uid, email) {
  await setDoc(cfgRef(uid), { roots: {}, folders: {}, accountEmail: email, updatedAt: serverTimestamp() });
  verified.clear();
}

// ── Crear / encontrar carpetas ──
const verified = new Set();   // ids ya comprobados en esta sesión (evita llamadas repetidas)
const inflight = new Map();   // evita crear duplicados si dos pedidos piden la misma carpeta a la vez
const once = (key, fn) => {
  if (inflight.has(key)) return inflight.get(key);
  const p = fn().finally(() => inflight.delete(key));
  inflight.set(key, p); return p;
};

// 1) id guardado y vivo  2) buscar por appProperties  3) crear.  Guarda el id en Firestore si `slot` existe.
function ensureFolder(uid, cfg, { slot, slotKey, unspaKey, name, parentId, props }) {
  return once(`${uid}|${unspaKey}`, async () => {
    const stored = slot ? cfg[slot]?.[slotKey] : null;
    if (stored) {
      if (verified.has(stored)) return stored;
      if (await getFolder(stored)) { verified.add(stored); return stored; }
    }
    let f = await findFolderByKey(unspaKey, parentId);
    if (!f) f = await createFolder(name, parentId, { unspaKey, ...props });
    verified.add(f.id);
    if (slot) {
      cfg[slot] = { ...(cfg[slot] || {}), [slotKey]: f.id };
      await patchConfig(uid, { [slot]: { [slotKey]: f.id } });
    }
    return f.id;
  });
}

export const ensureRoot = (uid, cfg, root, career) => ensureFolder(uid, cfg, {
  slot: 'roots', slotKey: career, unspaKey: `root:${career}`, name: rootName(root, career), parentId: null, props: { career }
});

export async function ensureSemester(uid, cfg, root, career, sem) {
  const rootId = await ensureRoot(uid, cfg, root, career);
  return ensureFolder(uid, cfg, {
    slot: 'folders', slotKey: `${career}:${sem}`, unspaKey: `sem:${career}:${sem}`, name: semFolderName(sem), parentId: rootId,
    props: { career, semester: String(sem) }
  });
}

export async function ensureSubject(uid, cfg, root, career, sem, subject) {
  const semId = await ensureSemester(uid, cfg, root, career, sem);
  return ensureFolder(uid, cfg, {
    slot: 'folders', slotKey: subject.id, unspaKey: `sub:${subject.id}`, name: cleanName(subject.name), parentId: semId,
    props: { career, semester: String(sem), subjectId: String(subject.id) }
  });
}

// Carpeta del trabajo con sus dos subcarpetas. El id de la carpeta del trabajo es también el id de su documento en Firestore.
export async function ensureWork(uid, cfg, root, career, sem, subject, title) {
  const rootId = await ensureRoot(uid, cfg, root, career);
  const semesterId = await ensureSemester(uid, cfg, root, career, sem);
  const subjectId = await ensureSubject(uid, cfg, root, career, sem, subject);
  const t = cleanName(title), h = hash(norm(t));
  const workId = await ensureFolder(uid, cfg, {
    slot: null, unspaKey: `work:${subject.id}:${h}`, name: t, parentId: subjectId,
    props: { career, semester: String(sem), subjectId: String(subject.id), work: h }
  });
  const [originalId, previewId] = await Promise.all(['original', 'preview'].map(role => ensureFolder(uid, cfg, {
    slot: null, unspaKey: `${role}:${workId}`, name: role, parentId: workId, props: { role }
  })));
  return { rootId, semesterId, subjectId, workId, originalId, previewId, workName: t };
}

// ─────────────────────────────────────────────────────────────────────────────
// Etapa 2: trabajos (users/{uid}/library/{workId}) y subida
//  El id del documento = id de la carpeta del trabajo en Drive. Así, volver a subir con el mismo título
//  en la misma materia agrega archivos al mismo trabajo en vez de duplicarlo.
// ─────────────────────────────────────────────────────────────────────────────
export const workRef = (uid, id) => doc(db, 'users', uid, 'library', id);
export const stem = n => String(n).replace(/\.[^.]+$/, '') || 'archivo';
// Las appProperties de Drive aceptan ~124 bytes entre clave y valor
export const clipB = (s, max = 60) => { let o = ''; for (const ch of String(s ?? '')) { if (new TextEncoder().encode(o + ch).length > max) break; o += ch; } return o; };
export const semVal = sem => (Number.isNaN(+sem) ? String(sem) : +sem);

// Escucha en vivo todos los trabajos (sin el documento _config)
export function watchWorks(uid, onData, onError) {
  return onSnapshot(collection(db, 'users', uid, 'library'),
    snap => onData(snap.docs.filter(d => d.id !== '_config').map(d => ({ id: d.id, ...d.data() }))),
    onError);
}

// ── Contadores «📁 N trabajos» por materia ──
//  Viven en _config.counts ({ "main:<idMateria>": n }) para que Malla y Notas no tengan que leer todos los trabajos.
//  Se mantienen al crear/borrar y se corrigen solos cuando se abre la Biblioteca (ver syncCounts).
export const countKey = (career, subjectId) => `${career || 'main'}:${subjectId}`;
export function watchCounts(uid, onData, onError) {
  return onSnapshot(cfgRef(uid), s => onData((s.exists() && s.data().counts) || {}), onError || (() => {}));
}
const bumpCount = (uid, career, subjectId, n) =>
  setDoc(cfgRef(uid), { counts: { [countKey(career, subjectId)]: increment(n) } }, { merge: true }).catch(() => {});
export const countsOf = works => {
  const m = {}; works.forEach(w => { const k = countKey(w.career, w.subjectId); m[k] = (m[k] || 0) + 1; }); return m;
};
export const sameCounts = (a = {}, b = {}) => {
  const ka = Object.keys(a).filter(k => a[k] > 0), kb = Object.keys(b).filter(k => b[k] > 0);
  return ka.length === kb.length && ka.every(k => a[k] === b[k]);
};
// Reemplaza el mapa completo (corrige cualquier desajuste)
export const syncCounts = (uid, works) => setDoc(cfgRef(uid), { counts: countsOf(works) }, { mergeFields: ['counts'] });

// ── Respaldo en Drive: etiquetas y corte van como appProperties de la carpeta del trabajo ──
//  Así, al reconstruir el índice desde Drive también se recuperan (los comentarios viven solo en Firestore).
export function syncWorkProps(workFolderId, { tags, component }) {
  const t = clipB((tags || []).join('|'), 110);
  return patchProps(workFolderId, {
    tags: t || null,
    cid: component?.id ? clipB(component.id, 40) : null,
    cname: component?.name ? clipB(component.name, 100) : null
  }).catch(() => {});
}

// ── Nota en vivo (lee gradesData, nunca la copia) ──
const clamp5 = v => Math.min(5, Math.max(0, +v));
export function gradeOf(root, work) {
  const career = work.career || 'main', cd = careerData(root, career), plan = cd.studyPlan || {};
  let found = null;
  for (const [n, s] of Object.entries(plan)) {
    const x = (s.subjects || []).find(y => String(y.id) === String(work.subjectId));
    if (x) { found = { sem: n, subject: x }; break; }
  }
  if (!found) return { state: 'missing', name: work.subjectName };
  const g = ensureGrades(plan, cd.gradesData || {}, cd.subjectBank || []);
  const e = effEntry(plan, g, found.sem, found.subject).entry;
  if (!e) return { state: 'subject', name: found.subject.name, avg: null, partial: false };
  if (e.type === 'pass_fail') return { state: 'pf', name: found.subject.name, status: e.passFail || null };
  const avg = subjectAvg(e), partial = (e.components || []).some(c => !has_(c)), base = { name: found.subject.name, avg, partial };
  if (work.componentId) {
    const c = (e.components || []).find(x => x.id === work.componentId);
    if (!c) return { state: 'component_gone', savedName: work.componentName, ...base };
    const val = has_(c) ? clamp5(c.grade) : null;
    return { state: 'component', corte: c.name, weight: +c.weight, grade: val, contrib: val === null ? null : (val * c.weight) / 100, ...base };
  }
  return { state: 'subject', ...base };
}

// ── Comentarios (dentro del documento del trabajo; son pocos) ──
const MAX_COMMENTS = 150, MAX_TEXT = 1500;
async function editComments(uid, work, fn) {
  const ref = workRef(uid, work.id);
  await runTransaction(db, async tx => {
    const s = await tx.get(ref);
    if (!s.exists()) throw new Error('El trabajo ya no existe.');
    const next = fn([...(s.data().comments || [])]);
    tx.update(ref, { comments: next });
  });
}
export const addComment = (uid, work, text) => editComments(uid, work, list => {
  const t = String(text || '').trim().slice(0, MAX_TEXT);
  if (!t) throw new Error('Escribe un comentario.');
  if (list.length >= MAX_COMMENTS) throw new Error(`Este trabajo ya tiene ${MAX_COMMENTS} comentarios. Borra alguno para agregar más.`);
  return [...list, { id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: t, at: Date.now() }];
});
export const editComment = (uid, work, id, text) => editComments(uid, work, list => {
  const t = String(text || '').trim().slice(0, MAX_TEXT);
  if (!t) throw new Error('El comentario no puede quedar vacío.');
  return list.map(c => (c.id === id ? { ...c, text: t, edited: Date.now() } : c));
});
export const deleteComment = (uid, work, id) => editComments(uid, work, list => list.filter(c => c.id !== id));

// Cortes (componentes de notas) de una materia, para ligar un trabajo a un corte
export function cortesOf(root, career, sem, subject) {
  if (!subject) return [];
  const cd = careerData(root, career);
  const g = ensureGrades(cd.studyPlan || {}, cd.gradesData || {}, cd.subjectBank || []);
  const e = effEntry(cd.studyPlan || {}, g, sem, subject).entry;
  if (!e || e.type === 'pass_fail') return [];
  return (e.components || []).map(c => ({ id: c.id, name: c.name, weight: c.weight }));
}

// Sube archivos a un trabajo (lo crea si no existe). onItem(i, patch) informa el avance de cada archivo.
// Enlaces a páginas web: se guardan en el trabajo (links[]) y se ven dentro del visor
export const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
export function normalizeUrl(input) {
  let t = String(input || '').trim();
  if (!t) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = 'https://' + t;
  try { const u = new URL(t); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : null; } catch { return null; }
}

// Guarda la vista previa de una página web: sube la imagen grande a la carpeta preview/ del trabajo (role «preview», forId = id del enlace)
// y deja la miniatura en el trabajo si todavía no tenía. `pv` viene de getLinkPreview(). Devuelve true si el trabajo quedó con miniatura.
export async function attachLinkPreview({ uid, work, link, pv }) {
  if (!pv?.thumb || !pv?.previewBlob) return false;
  const ref = workRef(uid, work.id), cur = (await getDoc(ref)).data() || {};
  const parent = work.folders?.preview || cur.folders?.preview;
  if (!parent) throw new Error('No se encontró la carpeta de vistas previas del trabajo.');
  const host = hostOf(link.url).replace(/[^a-z0-9.-]/gi, '');
  const up = await uploadFile({
    file: pv.previewBlob, name: `web-${host}-${link.id}.jpg`, parentId: parent,
    appProperties: { sem: String(cur.semester ?? work.semester), sub: String(cur.subjectId ?? work.subjectId), work: clipB(cur.title || work.title, 50), role: 'preview', forId: link.id, kind: 'web' }
  });
  const entry = { driveId: up.id, name: up.name, mime: 'image/jpeg', size: pv.previewBlob.size, role: 'preview', kind: 'image', forId: link.id };
  const old = (cur.files || []).filter(x => x.role === 'preview' && x.forId === link.id);
  let setThumb = false;
  await runTransaction(db, async tx => {
    const s2 = await tx.get(ref); if (!s2.exists()) throw new Error('El trabajo ya no existe.');
    const d = s2.data(), patch = {
      files: [...(d.files || []).filter(x => !(x.role === 'preview' && x.forId === link.id)), entry],
      links: (d.links || []).map(l => (l.id === link.id && pv.title && (!l.title || l.title === hostOf(l.url)) ? { ...l, title: pv.title.slice(0, 120) } : l)),
      updatedAt: Date.now()
    };
    if (!d.thumb || (!d.thumbIsCustom && d.thumbFileId === link.id)) { Object.assign(patch, { thumb: pv.thumb, thumbIsCustom: false, previewDriveId: up.id, thumbFileId: link.id }); setThumb = true; }
    tx.update(ref, patch);
  });
  old.forEach(o => trashFile(o.driveId).catch(() => {})); // la anterior, a la papelera
  return setThumb || !!cur.thumb;
}

// `work` (opcional): agrega a ESE trabajo usando sus carpetas guardadas (así no depende de que el título siga igual).
export async function addFilesToWork({ uid, cfg, root, career, sem, subject, title, tags = [], links = [], component, files = [], onItem = () => {}, signal, work }) {
  const f = work?.folders?.original && work?.folders?.preview
    ? { workId: work.id, originalId: work.folders.original, previewId: work.folders.preview, workName: work.title }
    : await ensureWork(uid, cfg, root, career, sem, subject, title);
  const ref = workRef(uid, f.workId), now = Date.now();
  const snap = await getDoc(ref), cur = snap.exists() ? snap.data() : null;
  const comp = component ? { componentId: component.id, componentName: component.name } : {};
  const newLinks = links.filter(l => !(cur?.links || []).some(x => x.url === l.url))
    .map(l => ({ id: 'l' + now.toString(36) + Math.random().toString(36).slice(2, 5), url: l.url, title: (l.title || hostOf(l.url)).slice(0, 120), at: now }));
  if (!cur) {
    await setDoc(ref, {
      title: f.workName, career, semester: semVal(sem), subjectId: String(subject.id), subjectName: subject.name,
      ...comp, tags, createdAt: now, updatedAt: now, thumb: '', thumbIsCustom: false, files: [], comments: [], links: newLinks,
      folders: { work: f.workId, original: f.originalId, preview: f.previewId }
    });
    bumpCount(uid, career, subject.id, 1);
  } else {
    await updateDoc(ref, { updatedAt: now, ...comp, ...(tags.length ? { tags: arrayUnion(...tags) } : {}), ...(newLinks.length ? { links: arrayUnion(...newLinks) } : {}) });
  }
  let hasThumb = !!cur?.thumb;
  syncWorkProps(f.workId, { tags: [...new Set([...(cur?.tags || []), ...tags])], component: component || (cur?.componentId ? { id: cur.componentId, name: cur.componentName } : null) });

  // Vista previa de cada página web nueva (si falla, el enlace se guarda igual y la vista previa se puede generar después desde el visor)
  const pseudo = { id: f.workId, title: f.workName, semester: sem, subjectId: subject.id, folders: { preview: f.previewId } };
  for (const l of newLinks) {
    if (signal?.aborted) break;
    try {
      const given = links.find(x => x.url === l.url)?.pv;
      const pv = given?.thumb ? given : await getLinkPreview(l.url);
      if (await attachLinkPreview({ uid, work: pseudo, link: l, pv })) hasThumb = true;
    } catch { /* sin vista previa: el enlace ya quedó guardado */ }
  }

  for (let i = 0; i < files.length; i++) {
    if (signal?.aborted) break;
    const file = files[i];
    try {
      onItem(i, { status: 'preparing', pct: 0, msg: '' });
      const th = await makeThumbs(file);
      onItem(i, { status: 'uploading' });
      const props = { sem: String(sem), sub: String(subject.id), subName: clipB(subject.name, 50), work: clipB(f.workName, 50), kind: th.kind };
      const sendPreview = !!th.previewBlob && !isSmallWebImage(file);
      const orig = await uploadFile({
        file, parentId: f.originalId, appProperties: { ...props, role: 'original' }, signal,
        onProgress: p => onItem(i, { pct: p * (sendPreview ? 0.92 : 1) })
      });
      const entries = [{ driveId: orig.id, name: file.name, mime: file.type || orig.mimeType || '', size: +file.size || 0, role: 'original', kind: th.kind }];
      let previewId = '';
      if (sendPreview) {
        const pv = await uploadFile({
          file: th.previewBlob, name: `${stem(file.name)}.jpg`, parentId: f.previewId, signal,
          appProperties: { ...props, role: 'preview', forId: orig.id }
        });
        previewId = pv.id;
        entries.push({ driveId: pv.id, name: pv.name, mime: 'image/jpeg', size: th.previewBlob.size, role: 'preview', kind: 'image', forId: orig.id });
      }
      const patch = { files: arrayUnion(...entries), updatedAt: Date.now() };
      if (!hasThumb && th.thumb) {
        Object.assign(patch, { thumb: th.thumb, thumbIsCustom: false, previewDriveId: previewId || orig.id, thumbFileId: orig.id });
        hasThumb = true;
      }
      await updateDoc(ref, patch);
      onItem(i, { status: 'done', pct: 1, thumbOk: !!th.thumb, msg: th.thumb ? '' : th.reason, driveId: orig.id });
    } catch (e) {
      if (e?.reason === 'aborted') { onItem(i, { status: 'error', msg: 'Cancelado.' }); break; }
      onItem(i, { status: 'error', msg: e?.code === 'permission-denied' ? 'Firestore no deja guardar: falta la regla de users/{uid}/library.' : (e?.message || 'No se pudo subir.') });
    }
  }
  return { workId: f.workId, hasThumb };
}

// Quita un enlace del trabajo
export async function removeLink(uid, work, id) {
  const ref = workRef(uid, work.id);
  let gone = [];
  await runTransaction(db, async tx => {
    const s = await tx.get(ref);
    if (!s.exists()) throw new Error('El trabajo ya no existe.');
    const d = s.data(), patch = { links: (d.links || []).filter(l => l.id !== id), updatedAt: Date.now() };
    gone = (d.files || []).filter(x => x.role === 'preview' && x.forId === id); // vista previa de esa página
    if (gone.length) patch.files = (d.files || []).filter(x => !gone.includes(x));
    if (d.thumbFileId === id && !d.thumbIsCustom) Object.assign(patch, { thumb: '', previewDriveId: '', thumbFileId: '' });
    tx.update(ref, patch);
  });
  gone.forEach(x => trashFile(x.driveId).catch(() => {}));
}

// Miniatura elegida a mano. source = File/Blob (imagen o PDF). asPreview: también se vuelve la vista previa del archivo `targetId`.
export async function setCustomThumb({ uid, work, source, targetId, asPreview = false }) {
  const file = source instanceof File ? source : new File([source], 'miniatura', { type: source.type || '' });
  const th = await makeThumbs(file);
  if (!th.thumb) throw new Error(th.reason || 'No se pudo generar la miniatura con ese archivo.');
  const ref = workRef(uid, work.id), cur = (await getDoc(ref)).data() || {};
  let files = cur.files || [], previewId = cur.previewDriveId || '', old = [];
  if (asPreview && targetId && th.previewBlob && work.folders?.preview) {
    const target = files.find(x => x.driveId === targetId);
    const pv = await uploadFile({
      file: th.previewBlob, name: `${stem(target?.name || 'vista')}.jpg`, parentId: work.folders.preview,
      appProperties: { sem: String(work.semester), sub: String(work.subjectId), work: clipB(work.title, 50), role: 'preview', forId: targetId, custom: '1' }
    });
    old = files.filter(x => x.role === 'preview' && x.forId === targetId);
    files = files.filter(x => !old.includes(x)).concat({ driveId: pv.id, name: pv.name, mime: 'image/jpeg', size: th.previewBlob.size, role: 'preview', kind: 'image', forId: targetId });
    previewId = pv.id;
  }
  await updateDoc(ref, { files, thumb: th.thumb, thumbIsCustom: true, previewDriveId: previewId, thumbFileId: targetId || '', updatedAt: Date.now() });
  old.forEach(o => trashFile(o.driveId).catch(() => {}));
}

// Descarga (con el token) la imagen de un archivo del trabajo para usarla como miniatura
export const fetchFileAsBlob = id => downloadBlob(id);

export async function updateWorkMeta(uid, work, { title, tags, component }) {
  const patch = { updatedAt: Date.now() };
  if (title && cleanName(title) !== work.title) {
    patch.title = cleanName(title);
    renameFile(work.id, patch.title).catch(() => {}); // el nombre de la carpeta en Drive sigue al título
  }
  if (tags) patch.tags = tags;
  if (component !== undefined) { patch.componentId = component?.id || ''; patch.componentName = component?.name || ''; }
  await updateDoc(workRef(uid, work.id), patch);
  syncWorkProps(work.id, {
    tags: tags || work.tags,
    component: component !== undefined ? component : (work.componentId ? { id: work.componentId, name: work.componentName } : null)
  });
}

// Quita un archivo (y su vista previa) del trabajo; va a la papelera de Drive
export async function deleteWorkFile(uid, work, driveId) {
  const ref = workRef(uid, work.id), cur = (await getDoc(ref)).data() || {};
  const gone = (cur.files || []).filter(x => x.driveId === driveId || x.forId === driveId);
  await Promise.allSettled(gone.map(x => trashFile(x.driveId)));
  const patch = { files: (cur.files || []).filter(x => !gone.includes(x)), updatedAt: Date.now() };
  if (cur.thumbFileId === driveId && !cur.thumbIsCustom) Object.assign(patch, { thumb: '', previewDriveId: '', thumbFileId: '' });
  await updateDoc(ref, patch);
}

export async function deleteWork(uid, work) {
  await trashFile(work.id).catch(() => {}); // carpeta del trabajo → papelera de Drive
  await deleteDoc(workRef(uid, work.id));
  bumpCount(uid, work.career || 'main', work.subjectId, -1);
}
