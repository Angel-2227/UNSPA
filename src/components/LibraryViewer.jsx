import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Maximize, Download, ExternalLink, Pencil, Trash2,
  ImagePlus, Info, RefreshCw, FolderOpen, TriangleAlert, Upload, Globe, Plus
} from 'lucide-react';
import Modal from './Modal.jsx';
import { toast } from '../ui.jsx';
import { careerData } from '../lib/double';
import { isConnected, isAuthError, downloadBlob, fileUrl, previewUrl, downloadUrl } from '../lib/drive';
import { updateWorkMeta, deleteWorkFile, deleteWork, removeLink, setCustomThumb, cortesOf, cleanName, hostOf } from '../lib/library';
import { driveViewable, fmtSize, KIND_LABEL } from '../lib/previews';
import { KindIcon, originals, previewOf } from './LibraryBits.jsx';
import { GradePanel, Comments } from './LibraryNotes.jsx';
import PdfPages from './LibraryPdf.jsx';

const PDF_MAX = 80 * 1024 * 1024; // PDF más pesados se ven con el visor de Drive en vez de bajarlos a la memoria

// ── Descargas de Drive con caché corta de URLs (evita volver a bajar al ir y volver entre archivos) ──
const cache = new Map();
function useDriveImage(id, nonce) {
  const [s, setS] = useState({ url: null, loading: !!id, err: null });
  useEffect(() => {
    if (!id) { setS({ url: null, loading: false, err: null }); return; }
    if (cache.has(id)) { const u = cache.get(id); cache.delete(id); cache.set(id, u); setS({ url: u, loading: false, err: null }); return; }
    let alive = true; setS({ url: null, loading: true, err: null });
    downloadBlob(id).then(b => {
      const u = URL.createObjectURL(b); cache.set(id, u);
      while (cache.size > 8) { const [k, v] = cache.entries().next().value; URL.revokeObjectURL(v); cache.delete(k); }
      if (alive) setS({ url: u, loading: false, err: null });
    }).catch(err => alive && setS({ url: null, loading: false, err }));
    return () => { alive = false; };
  }, [id, nonce]);
  return s;
}

// ── Zoom y desplazamiento: rueda, arrastre, pellizco y doble toque ──
function ZoomPane({ src, alt, onError }) {
  const [t, setT] = useState({ x: 0, y: 0, s: 1 });
  const box = useRef(null), pts = useRef(new Map()), lastD = useRef(0), dragging = useRef(false);
  useEffect(() => setT({ x: 0, y: 0, s: 1 }), [src]);
  const zoomAt = (cx, cy, f) => setT(p => {
    const s = Math.min(12, Math.max(1, p.s * f)), k = s / p.s;
    return s === 1 ? { x: 0, y: 0, s } : { x: cx - (cx - p.x) * k, y: cy - (cy - p.y) * k, s };
  });
  const rel = e => { const r = box.current.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };
  useEffect(() => {
    const el = box.current;
    const h = e => { e.preventDefault(); const [cx, cy] = rel(e); zoomAt(cx, cy, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))); };
    el.addEventListener('wheel', h, { passive: false });
    return () => el.removeEventListener('wheel', h);
  }, []);
  const down = e => { box.current.setPointerCapture?.(e.pointerId); pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); dragging.current = true; if (pts.current.size === 2) lastD.current = 0; };
  const move = e => {
    const p = pts.current.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      const r = box.current.getBoundingClientRect();
      if (lastD.current) zoomAt((a.x + b.x) / 2 - r.left - r.width / 2, (a.y + b.y) / 2 - r.top - r.height / 2, d / lastD.current);
      lastD.current = d;
    } else setT(v => (v.s > 1 ? { ...v, x: v.x + dx, y: v.y + dy } : v));
  };
  const up = e => { pts.current.delete(e.pointerId); lastD.current = 0; if (!pts.current.size) dragging.current = false; };
  const dbl = e => { const [cx, cy] = rel(e); if (t.s > 1) setT({ x: 0, y: 0, s: 1 }); else zoomAt(cx, cy, 2.5); };
  return (
    <div className="lib-zoom" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={dbl}>
      <img src={src} alt={alt} draggable={false} onError={onError} style={{ transform: `translate(${t.x}px, ${t.y}px) scale(${t.s})` }} />
      <div className="lib-zoom-ctl" onPointerDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>
        <button aria-label="Alejar" onClick={() => zoomAt(0, 0, 1 / 1.5)}><ZoomOut /></button>
        <span>{Math.round(t.s * 100)}%</span>
        <button aria-label="Acercar" onClick={() => zoomAt(0, 0, 1.5)}><ZoomIn /></button>
        <button aria-label="Ajustar a la pantalla" onClick={() => setT({ x: 0, y: 0, s: 1 })}><Maximize /></button>
      </div>
    </div>
  );
}

// ── Página web (enlace del trabajo) ──
function WebFrame({ lk }) {
  const host = hostOf(lk.url);
  return (
    <div className="lib-web">
      <div className="lib-web-bar">
        <Globe /><span title={lk.url}>{lk.title && lk.title !== host ? `${lk.title} · ${host}` : host}</span>
        <a className="btn btn-secondary btn-sm" href={lk.url} target="_blank" rel="noopener noreferrer"><ExternalLink />Abrir en pestaña nueva</a>
      </div>
      <iframe key={lk.id} className="lib-v-frame" title={lk.title || host} src={lk.url} referrerPolicy="no-referrer"
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" />
      <p className="lib-web-hint">Si aparece en blanco, ese sitio no permite verse dentro de otras páginas (pasa con Google, Instagram, Behance…) o el enlace no es https. Usa «Abrir en pestaña nueva».</p>
    </div>
  );
}

// ── Visor ──
export default function LibraryViewer({ works, index, onIndex, onClose, uid, root, accountEmail, onReconnect, onAdd, blocked }) {
  const work = works[index];
  const [fi, setFi] = useState(0), [mode, setMode] = useState('auto'), [nonce, setNonce] = useState(0);
  const [panel, setPanel] = useState(() => window.innerWidth > 860);
  const [modal, setModal] = useState(null), [busy, setBusy] = useState(''), [imgErr, setImgErr] = useState(false);
  const modalRef = useRef(null); modalRef.current = modal;
  const blockRef = useRef(false); blockRef.current = !!blocked; // otra ventana (subir) abierta encima: Esc y flechas no son del visor

  const files = useMemo(() => originals(work || {}), [work]);
  // La lista del panel mezcla archivos y enlaces a páginas web
  const items = useMemo(() => [...files.map(x => ({ t: 'file', x })), ...(work?.links || []).map(x => ({ t: 'link', x }))], [files, work?.links]);
  const cur = items[Math.min(fi, items.length - 1)];
  const f = cur?.t === 'file' ? cur.x : null, lk = cur?.t === 'link' ? cur.x : null;
  const pv = f && previewOf(work, f.driveId);
  const srcId = pv ? pv.driveId : (f && f.kind === 'image' ? f.driveId : null);
  const canDrive = !!f && driveViewable(f.kind);
  const isPdf = !!f && f.kind === 'pdf';
  const pdfInApp = isPdf && mode !== 'drive' && (+f.size || 0) <= PDF_MAX; // PDF: todas las páginas dentro de la app
  const useDrive = canDrive && !pdfInApp && (!srcId || mode === 'drive' || isPdf);
  const img = useDriveImage(useDrive || pdfInApp ? null : srcId, nonce);

  useEffect(() => { setFi(0); setMode('auto'); }, [work?.id]);
  useEffect(() => { setImgErr(false); }, [f?.driveId, mode]);

  const go = useCallback(d => { const n = index + d; if (n >= 0 && n < works.length) onIndex(n); }, [index, works.length, onIndex]);
  useEffect(() => {
    const k = e => {
      if (modalRef.current || blockRef.current) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) { if (e.key === 'Escape') e.target.blur(); return; } // escribiendo un comentario: las flechas y Esc no deben mover el visor
      if (e.key === 'Escape') onClose(); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1);
    };
    addEventListener('keydown', k);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', k); document.body.style.overflow = prev; };
  }, [go, onClose]);

  // Si el trabajo se borró, cerrar o pasar al siguiente
  useEffect(() => { if (!work) { if (works.length) onIndex(Math.max(0, works.length - 1)); else onClose(); } }, [work, works.length]); // eslint-disable-line
  if (!work) return null;

  const ensure = async () => { if (!isConnected()) await onReconnect(); };
  const run = async (label, fn) => { setBusy(label); try { await ensure(); await fn(); } catch (e) { toast(e?.message || 'No se pudo completar la acción.', 'error'); } finally { setBusy(''); } };

  const download = () => run('dl', async () => {
    if (f.size > 50 * 1024 * 1024) { window.open(downloadUrl(f.driveId, accountEmail), '_blank', 'noopener'); return; } // archivos grandes: que los baje el navegador, no la memoria de la app
    const b = await downloadBlob(f.driveId), u = URL.createObjectURL(b), a = document.createElement('a');
    a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
  });
  const reconnect = () => run('rc', async () => setNonce(n => n + 1));
  const removeLinkNow = () => { if (!confirm(`¿Quitar el enlace a ${hostOf(lk.url)} de este trabajo?`)) return; run('dell', async () => { await removeLink(uid, work, lk.id); setFi(0); toast('Enlace quitado'); }); };
  const removeFile = () => { if (!confirm(`¿Quitar «${f.name}» de este trabajo?\n\nSe manda a la papelera de Drive.`)) return; run('del', async () => { await deleteWorkFile(uid, work, f.driveId); setFi(0); toast('Archivo quitado'); }); };
  const removeWork = () => { if (!confirm(`¿Eliminar el trabajo «${work.title}» con todos sus archivos?\n\nLa carpeta se manda a la papelera de Drive.`)) return; run('delw', async () => { await deleteWork(uid, work); toast('Trabajo eliminado'); }); };

  const notConnected = img.err && isAuthError(img.err);
  const date = work.createdAt ? new Date(work.createdAt).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

  return (
    <div className="lib-viewer" role="dialog" aria-modal="true" aria-label={work.title}>
      <header className="lib-v-head">
        <button className="lib-v-btn" onClick={onClose} aria-label="Cerrar visor"><X /></button>
        <div className="lib-v-title"><strong>{work.title}</strong><small>{work.subjectName} · Sem. {work.semester}{works.length > 1 ? ` · ${index + 1} de ${works.length}` : ''}</small></div>
        <button className="lib-v-btn" onClick={() => setPanel(p => !p)} aria-label="Información" aria-pressed={panel}><Info /></button>
      </header>

      <div className="lib-v-body">
        <div className="lib-v-stage">
          {index > 0 && <button className="lib-v-nav l" onClick={() => go(-1)} aria-label="Trabajo anterior"><ChevronLeft /></button>}
          {index < works.length - 1 && <button className="lib-v-nav r" onClick={() => go(1)} aria-label="Trabajo siguiente"><ChevronRight /></button>}

          {!cur ? (
            <div className="lib-v-msg"><FolderOpen /><p>Este trabajo todavía no tiene archivos.</p>
              <button className="btn btn-primary btn-sm" onClick={() => onAdd?.(work)}><Plus />Agregar archivo o enlace</button></div>
          ) : lk ? (
            <WebFrame lk={lk} />
          ) : pdfInApp ? (
            <PdfPages key={f.driveId} id={f.driveId} nonce={nonce} onFallback={() => setMode('drive')} onRetry={reconnect} />
          ) : useDrive ? (
            <iframe key={f.driveId} className="lib-v-frame" title={f.name} src={previewUrl(f.driveId, accountEmail)} allow="autoplay" />
          ) : srcId ? (
            img.loading ? <div className="lib-v-msg"><RefreshCw className="spin" /><p>Cargando desde Drive…</p></div>
              : img.err ? (
                <div className="lib-v-msg"><TriangleAlert /><p>{notConnected ? 'Conecta Drive para ver este archivo.' : img.err.message}</p>
                  <button className="btn btn-primary btn-sm" onClick={reconnect} disabled={busy === 'rc'}>{notConnected ? 'Conectar Drive' : 'Reintentar'}</button></div>
              ) : imgErr ? (
                <div className="lib-v-msg"><TriangleAlert /><p>Tu navegador no puede mostrar este formato. Puedes descargarlo o elegir una vista previa.</p></div>
              ) : <ZoomPane src={img.url} alt={f.name} onError={() => setImgErr(true)} />
          ) : (
            <div className="lib-v-msg"><KindIcon kind={f.kind} /><p>{KIND_LABEL[f.kind]} sin vista previa.</p>
              <button className="btn btn-primary btn-sm" onClick={() => setModal({ t: 'thumb', target: f })}><ImagePlus />Elegir vista previa</button></div>
          )}
        </div>

        <aside className={'lib-v-panel' + (panel ? ' open' : '')}>
          <button className="lib-v-grab" onClick={() => setPanel(false)} aria-label="Ocultar información"><span /></button>
          <div className="lib-v-sec">
            <h3>{work.title}</h3>
            <dl>
              <dt>Materia</dt><dd>{work.subjectName}</dd>
              <dt>Semestre</dt><dd>{work.semester}</dd>
              {work.componentName && <><dt>Corte</dt><dd>{work.componentName}</dd></>}
              {date && <><dt>Subido</dt><dd>{date}</dd></>}
            </dl>
            {(work.tags || []).length > 0 && <div className="lib-tags big">{work.tags.map(t => <em key={t}>{t}</em>)}</div>}
            <div className="lib-v-row">
              <button className="btn btn-secondary btn-sm" onClick={() => setModal({ t: 'edit' })}><Pencil />Editar</button>
              <button className="btn btn-secondary btn-sm" onClick={() => setModal({ t: 'thumb', target: f })}><ImagePlus />{work.thumb ? 'Cambiar miniatura' : 'Elegir miniatura'}</button>
            </div>
          </div>

          <GradePanel root={root} work={work} />

          <div className="lib-v-sec">
            <h4>Archivos y enlaces ({items.length})</h4>
            <ul className="lib-v-files">
              {items.map((it, i) => it.t === 'file' ? (
                <li key={it.x.driveId}><button className={it === cur ? 'on' : ''} onClick={() => { setFi(i); setMode('auto'); }}>
                  <KindIcon kind={it.x.kind} /><span><strong title={it.x.name}>{it.x.name}</strong><small>{KIND_LABEL[it.x.kind]} · {fmtSize(it.x.size)}</small></span>
                </button></li>
              ) : (
                <li key={it.x.id}><button className={it === cur ? 'on' : ''} onClick={() => { setFi(i); setMode('auto'); }}>
                  <KindIcon kind="web" /><span><strong title={it.x.url}>{it.x.title || hostOf(it.x.url)}</strong><small>Página web · {hostOf(it.x.url)}</small></span>
                </button></li>
              ))}
            </ul>
            <button className="btn btn-secondary btn-sm lib-add" onClick={() => onAdd?.(work)}><Plus />Agregar archivo o enlace</button>
            {lk && (
              <div className="lib-v-row">
                <a className="btn btn-primary btn-sm" href={lk.url} target="_blank" rel="noopener noreferrer"><ExternalLink />Abrir página</a>
              </div>
            )}
            {f && (
              <div className="lib-v-row">
                <button className="btn btn-primary btn-sm" onClick={download} disabled={busy === 'dl'}>{busy === 'dl' ? <RefreshCw className="spin" /> : <Download />}Descargar original</button>
                <a className="btn btn-secondary btn-sm" href={fileUrl(f.driveId, accountEmail)} target="_blank" rel="noreferrer"><ExternalLink />Abrir en Drive</a>
                {isPdf && <button className="btn btn-secondary btn-sm" onClick={() => setMode(mode === 'drive' ? 'auto' : 'drive')}>{mode === 'drive' || !pdfInApp ? 'Ver aquí' : 'Ver con visor de Drive'}</button>}
                {canDrive && !isPdf && srcId && <button className="btn btn-secondary btn-sm" onClick={() => setMode(useDrive ? 'auto' : 'drive')}>{useDrive ? 'Ver primera página' : 'Ver completo'}</button>}
              </div>
            )}
          </div>

          <Comments work={work} uid={uid} />

          <div className="lib-v-sec danger">
            {f && <button className="btn btn-danger-soft btn-sm" onClick={removeFile} disabled={!!busy}><Trash2 />Quitar este archivo</button>}
            {lk && <button className="btn btn-danger-soft btn-sm" onClick={removeLinkNow} disabled={!!busy}><Trash2 />Quitar este enlace</button>}
            <button className="btn btn-danger-soft btn-sm" onClick={removeWork} disabled={!!busy}><Trash2 />Eliminar trabajo</button>
          </div>
        </aside>
      </div>

      {modal?.t === 'edit' && <EditModal work={work} uid={uid} root={root} onClose={() => setModal(null)} />}
      {modal?.t === 'thumb' && <ThumbPicker work={work} uid={uid} target={modal.target} onClose={() => setModal(null)} ensure={ensure} />}
    </div>
  );
}

// ── Editar título, etiquetas y corte ──
function EditModal({ work, uid, root, onClose }) {
  const career = work.career || 'main';
  const subject = useMemo(() => (careerData(root, career).studyPlan?.[work.semester]?.subjects || []).find(s => String(s.id) === String(work.subjectId)), [root, career, work]);
  const cortes = useMemo(() => cortesOf(root, career, work.semester, subject), [root, career, work, subject]);
  const [title, setTitle] = useState(work.title), [tags, setTags] = useState((work.tags || []).join(', ')), [comp, setComp] = useState(work.componentId || '');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      const list = [...new Set(tags.split(',').map(t => t.trim().replace(/^#/, '')).filter(Boolean))];
      const c = cortes.find(x => x.id === comp);
      await updateWorkMeta(uid, work, { title: cleanName(title), tags: list, component: cortes.length ? (c || null) : undefined });
      toast('Cambios guardados'); onClose();
    } catch (e) { toast(e?.message || 'No se pudo guardar.', 'error'); setSaving(false); }
  };
  return (
    <Modal title="Editar trabajo" onClose={onClose} z={1300}>
      <div className="lib-up">
        <div className="form-group"><label className="form-label">Título</label><input className="form-control" value={title} onChange={e => setTitle(e.target.value)} /></div>
        <div className="form-group"><label className="form-label">Etiquetas (separadas por coma)</label><input className="form-control" value={tags} onChange={e => setTags(e.target.value)} /></div>
        {cortes.length > 0 && (
          <div className="form-group"><label className="form-label">Corte</label>
            <select className="form-control" value={comp} onChange={e => setComp(e.target.value)}>
              <option value="">Solo ligado a la materia</option>
              {cortes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.weight}%)</option>)}
            </select></div>
        )}
        <p className="lib-hint">La materia no se cambia aquí porque los archivos viven en su carpeta de Drive.</p>
        <div className="lib-up-actions"><button className="btn btn-primary" disabled={saving || !title.trim()} onClick={save}>{saving ? 'Guardando…' : 'Guardar cambios'}</button></div>
      </div>
    </Modal>
  );
}

// ── Miniatura a mano: subir una imagen/PDF exportado o tomar una imagen de otro archivo del trabajo ──
export function ThumbPicker({ work, uid, target, onClose, ensure }) {
  const input = useRef(null), [busy, setBusy] = useState(false);
  const files = originals(work);
  // Si el archivo no tenía vista previa, lo elegido también pasa a ser su vista previa en el visor
  const asPreview = !!target && !previewOf(work, target.driveId) && target.kind !== 'image';
  const apply = async getSource => {
    setBusy(true);
    try { await ensure(); await setCustomThumb({ uid, work, source: await getSource(), targetId: target?.driveId, asPreview }); toast('Miniatura actualizada'); onClose(); }
    catch (e) { toast(e?.message || 'No se pudo cambiar la miniatura.', 'error'); setBusy(false); }
  };
  const candidates = files.filter(x => previewOf(work, x.driveId) || x.kind === 'image');
  return (
    <Modal title={work.thumb ? 'Cambiar miniatura' : 'Elegir miniatura'} subtitle="Se usa en la galería y en la tarjeta del trabajo" onClose={onClose} z={1300}>
      <div className="lib-up">
        <button className="btn btn-primary" disabled={busy} onClick={() => input.current?.click()}><Upload />Subir imagen o PDF exportado</button>
        <input ref={input} type="file" accept="image/*,application/pdf" hidden onChange={e => { const x = e.target.files?.[0]; e.target.value = ''; if (x) apply(async () => x); }} />
        {candidates.length > 0 && (
          <>
            <h4 className="lib-pick-h">O usa un archivo de este trabajo</h4>
            <ul className="lib-v-files">
              {candidates.map(x => (
                <li key={x.driveId}><button disabled={busy} onClick={() => apply(async () => downloadBlob(previewOf(work, x.driveId)?.driveId || x.driveId))}>
                  <KindIcon kind={x.kind} /><span><strong>{x.name}</strong><small>{KIND_LABEL[x.kind]}</small></span>
                </button></li>
              ))}
            </ul>
          </>
        )}
        {busy && <p className="lib-hint"><RefreshCw className="spin" /> Generando miniatura…</p>}
      </div>
    </Modal>
  );
}
