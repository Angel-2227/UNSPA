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
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, onSnapshot, arrayUnion, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { getFolder, findFolderByKey, createFolder, uploadFile, downloadBlob, trashFile, renameFile } from './drive';
import { norm } from './plan';
import { careerData } from './double';
import { ensureGrades, entryOf } from './grades';
import { makeThumbs, isSmallWebImage } from './previews';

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
  return { roots: d.roots || {}, folders: d.folders || {}, accountEmail: d.accountEmail || '' };
}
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
const workRef = (uid, id) => doc(db, 'users', uid, 'library', id);
const stem = n => String(n).replace(/\.[^.]+$/, '') || 'archivo';
// Las appProperties de Drive aceptan ~124 bytes entre clave y valor
const clipB = (s, max = 60) => { let o = ''; for (const ch of String(s ?? '')) { if (new TextEncoder().encode(o + ch).length > max) break; o += ch; } return o; };
const semVal = sem => (Number.isNaN(+sem) ? String(sem) : +sem);

// Escucha en vivo todos los trabajos (sin el documento _config)
export function watchWorks(uid, onData, onError) {
  return onSnapshot(collection(db, 'users', uid, 'library'),
    snap => onData(snap.docs.filter(d => d.id !== '_config').map(d => ({ id: d.id, ...d.data() }))),
    onError);
}

// Cortes (componentes de notas) de una materia, para ligar un trabajo a un corte
export function cortesOf(root, career, sem, subject) {
  if (!subject) return [];
  const cd = careerData(root, career);
  const g = ensureGrades(cd.studyPlan || {}, cd.gradesData || {}, cd.subjectBank || []);
  const e = entryOf(g, sem, subject);
  if (!e || e.type === 'pass_fail') return [];
  return (e.components || []).map(c => ({ id: c.id, name: c.name, weight: c.weight }));
}

// Sube archivos a un trabajo (lo crea si no existe). onItem(i, patch) informa el avance de cada archivo.
export async function addFilesToWork({ uid, cfg, root, career, sem, subject, title, tags = [], component, files, onItem, signal }) {
  const f = await ensureWork(uid, cfg, root, career, sem, subject, title);
  const ref = workRef(uid, f.workId), now = Date.now();
  const snap = await getDoc(ref), cur = snap.exists() ? snap.data() : null;
  const comp = component ? { componentId: component.id, componentName: component.name } : {};
  if (!cur) {
    await setDoc(ref, {
      title: f.workName, career, semester: semVal(sem), subjectId: String(subject.id), subjectName: subject.name,
      ...comp, tags, createdAt: now, updatedAt: now, thumb: '', thumbIsCustom: false, files: [],
      folders: { work: f.workId, original: f.originalId, preview: f.previewId }
    });
  } else {
    await updateDoc(ref, { updatedAt: now, ...comp, ...(tags.length ? { tags: arrayUnion(...tags) } : {}) });
  }
  let hasThumb = !!cur?.thumb;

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
}
