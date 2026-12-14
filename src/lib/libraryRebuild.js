// ─────────────────────────────────────────────────────────────────────────────
// Reconstruir el índice de la Biblioteca leyendo Drive (etapa 5)
//  Sirve cuando se pierde Firestore o se borran trabajos por error. Drive es la fuente de verdad de los archivos:
//   · Carpetas de la app → se recupera users/{uid}/library/_config (raíces, semestres y materias).
//   · Carpetas de trabajo + sus archivos (appProperties) → se recrean los trabajos que falten y se agregan los archivos que falten.
//   · Miniaturas → se regeneran bajando la vista previa (o la imagen) de cada trabajo.
//  Lo que solo vive en Firestore (comentarios, miniaturas elegidas a mano) no se puede recuperar.
//  Nunca borra trabajos ni toca los que ya están bien; solo quita del índice archivos que ya no existen en su carpeta.
// ─────────────────────────────────────────────────────────────────────────────
import { getDoc, setDoc, updateDoc, arrayUnion } from 'firebase/firestore';
import { listAll, downloadBlob, FOLDER_MIME } from './drive';
import { workRef, mergeConfig, semVal } from './library';
import { kindOf, makeThumbs } from './previews';
import { careerData } from './double';

const APP = "appProperties has { key='unspa' and value='1' } and trashed=false";
const MAX_THUMB_SRC = 12 * 1024 * 1024; // no bajar imágenes enormes solo para una miniatura
const stop = signal => { if (signal?.aborted) { const e = new Error('Cancelado.'); e.reason = 'aborted'; throw e; } };

export async function rebuildIndex({ uid, root, works, signal, onProgress = () => {} }) {
  const out = { restoredWorks: 0, addedFiles: 0, removedFiles: 0, thumbs: 0, noThumb: 0, foldersRestored: 0, orphanWorks: 0 };

  // 1) Todo lo que la app creó en Drive
  onProgress({ phase: 'Leyendo carpetas de Drive…', pct: 0.02 });
  const folders = await listAll(`mimeType='${FOLDER_MIME}' and ${APP}`, 'id,name,parents,appProperties');
  stop(signal);
  onProgress({ phase: 'Leyendo archivos de Drive…', pct: 0.1 });
  const files = await listAll(`mimeType!='${FOLDER_MIME}' and ${APP}`, 'id,name,mimeType,size,parents,appProperties,createdTime');
  stop(signal);

  // 2) Carpetas → configuración
  const cfgPatch = { roots: {}, folders: {} }, workFolders = new Map(), roleOf = new Map(), subjectNames = new Map(), byWork = new Map();
  for (const f of folders) {
    const key = f.appProperties?.unspaKey || '', P = f.appProperties || {};
    let m;
    if ((m = /^root:(\w+)$/.exec(key))) { cfgPatch.roots[m[1]] ||= f.id; }
    else if ((m = /^sem:(\w+):(.+)$/.exec(key))) { cfgPatch.folders[`${m[1]}:${m[2]}`] ||= f.id; }
    else if ((m = /^sub:(.+)$/.exec(key))) { cfgPatch.folders[m[1]] ||= f.id; subjectNames.set(m[1], f.name); }
    else if ((m = /^work:/.exec(key))) { workFolders.set(f.id, { id: f.id, title: f.name, career: P.career || 'main', semester: P.semester, subjectId: P.subjectId, tags: P.tags, cid: P.cid, cname: P.cname }); }
    else if ((m = /^(original|preview):(.+)$/.exec(key))) { roleOf.set(f.id, { workId: m[2], role: m[1] }); (byWork.get(m[2]) || byWork.set(m[2], {}).get(m[2]))[m[1]] = f.id; }
  }
  const nCfg = Object.keys(cfgPatch.roots).length + Object.keys(cfgPatch.folders).length;
  if (nCfg) { await mergeConfig(uid, cfgPatch); out.foldersRestored = nCfg; }
  stop(signal);

  // 3) Archivos agrupados por trabajo
  const entriesBy = new Map();
  for (const f of files) {
    const r = roleOf.get(f.parents?.[0]); if (!r) continue;
    const P = f.appProperties || {}, role = P.role || r.role;
    const e = { driveId: f.id, name: f.name, mime: f.mimeType || '', size: +f.size || 0, role, kind: role === 'preview' ? 'image' : (P.kind || kindOf({ name: f.name, type: f.mimeType })) };
    if (role === 'preview' && P.forId) e.forId = P.forId;
    (entriesBy.get(r.workId) || entriesBy.set(r.workId, []).get(r.workId)).push({ ...e, _t: f.createdTime || '', _subName: P.subName });
  }

  // 4) Comparar con el índice actual y escribir lo que falte
  const known = new Map(works.map(w => [w.id, w]));
  const list = [...workFolders.values()];
  const nameOf = w => {
    const cd = careerData(root, w.career), plan = cd.studyPlan || {};
    for (const s of Object.values(plan)) { const x = (s.subjects || []).find(y => String(y.id) === String(w.subjectId)); if (x) return x.name; }
    return subjectNames.get(String(w.subjectId)) || entriesBy.get(w.id)?.find(e => e._subName)?._subName || 'Materia';
  };
  const needThumb = [];
  for (let i = 0; i < list.length; i++) {
    stop(signal);
    const w = list[i], ents = (entriesBy.get(w.id) || []).sort((a, b) => a._t.localeCompare(b._t)).map(({ _t, _subName, ...e }) => e);
    const ref = workRef(uid, w.id), cur = known.get(w.id), fol = byWork.get(w.id) || {};
    onProgress({ phase: `Reconstruyendo trabajos (${i + 1} de ${list.length})…`, pct: 0.15 + 0.45 * ((i + 1) / list.length) });
    if (!cur) {
      const created = ents.length ? Date.parse(entriesBy.get(w.id)?.[0]?._t) || Date.now() : Date.now();
      await setDoc(ref, {
        title: w.title, career: w.career, semester: semVal(w.semester ?? ''), subjectId: String(w.subjectId), subjectName: nameOf(w),
        ...(w.cid ? { componentId: w.cid, componentName: w.cname || '' } : {}),
        tags: (w.tags || '').split('|').filter(Boolean), createdAt: created, updatedAt: Date.now(), thumb: '', thumbIsCustom: false,
        files: ents, comments: [], folders: { work: w.id, original: fol.original || '', preview: fol.preview || '' }
      });
      out.restoredWorks++; out.addedFiles += ents.length;
      if (ents.some(e => e.role === 'original')) needThumb.push({ id: w.id, files: ents });
      continue;
    }
    const have = new Set((cur.files || []).map(f => f.driveId)), live = new Set(ents.map(e => e.driveId));
    const add = ents.filter(e => !have.has(e.driveId));
    // Solo se quitan del índice los archivos que ya no existen en una carpeta que sí existe
    const recent = Date.now() - (cur.updatedAt || 0) < 3 * 60 * 1000; // Drive tarda unos segundos en listar lo recién subido
    const gone = !recent && (ents.length || files.length) ? (cur.files || []).filter(f => !live.has(f.driveId)) : [];
    if (add.length || gone.length) {
      const fresh = (await getDoc(ref)).data() || {};
      const kept = (fresh.files || []).filter(f => !gone.some(g => g.driveId === f.driveId));
      const merged = [...kept, ...add.filter(a => !kept.some(k => k.driveId === a.driveId))];
      await updateDoc(ref, { files: merged, updatedAt: Date.now() });
      out.addedFiles += add.length; out.removedFiles += gone.length;
    }
    if (!cur.thumb && (ents.some(e => e.role === 'original'))) needThumb.push({ id: w.id, files: [...(cur.files || []).filter(f => !gone.includes(f)), ...add] });
  }
  out.orphanWorks = works.filter(w => !workFolders.has(w.id)).length; // en el índice pero sin carpeta en Drive: no se tocan

  // 5) Miniaturas: se bajan vistas previas/imágenes y se vuelve a generar la miniatura chica
  let done = 0;
  const makeOne = async job => {
    const orig = job.files.filter(f => f.role === 'original');
    const pick = orig.map(o => ({ o, p: job.files.find(f => f.role === 'preview' && f.forId === o.driveId) }))
      .find(x => x.p || (x.o.kind === 'image' && x.o.size <= MAX_THUMB_SRC));
    if (!pick) { out.noThumb++; return; }
    try {
      const srcId = pick.p?.driveId || pick.o.driveId, blob = await downloadBlob(srcId);
      const th = await makeThumbs(new File([blob], pick.p ? pick.p.name : pick.o.name, { type: blob.type || (pick.p ? 'image/jpeg' : pick.o.mime) || 'image/jpeg' }));
      if (!th.thumb) { out.noThumb++; return; }
      await updateDoc(workRef(uid, job.id), { thumb: th.thumb, thumbIsCustom: false, previewDriveId: srcId, thumbFileId: pick.o.driveId, updatedAt: Date.now() });
      out.thumbs++;
    } catch (e) { if (e?.reason === 'aborted') throw e; out.noThumb++; }
  };
  const queue = [...needThumb];
  await Promise.all(Array.from({ length: Math.min(3, queue.length) }, async () => {
    while (queue.length) {
      stop(signal);
      const job = queue.shift(); await makeOne(job);
      onProgress({ phase: `Generando miniaturas (${++done} de ${needThumb.length})…`, pct: 0.6 + 0.38 * (done / needThumb.length) });
    }
  }));
  onProgress({ phase: 'Listo', pct: 1 });
  return out;
}
