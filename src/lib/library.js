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
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { getFolder, findFolderByKey, createFolder } from './drive';
import { norm } from './plan';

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

// Carpeta del trabajo con sus dos subcarpetas. El id del trabajo irá en el documento del trabajo (etapa 2).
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
