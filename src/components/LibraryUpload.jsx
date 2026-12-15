import { useMemo, useRef, useState } from 'react';
import { CloudUpload, X, RotateCcw, CircleCheck, TriangleAlert, ImagePlus, Globe, Plus, RefreshCw, Play } from 'lucide-react';
import Modal from './Modal.jsx';
import { toast } from '../ui.jsx';
import { careerData } from '../lib/double';
import { ensureToken, isConnected } from '../lib/drive';
import { addFilesToWork, cortesOf, semFolderName, cleanName, normalizeUrl, hostOf } from '../lib/library';
import { kindOf, fmtSize, KIND_LABEL } from '../lib/previews';
import { getLinkPreview } from '../lib/linkPreview';
import { embedOf } from '../lib/embeds';
import { KindIcon } from './LibraryBits.jsx';

let seq = 0;
const mk = file => ({ key: ++seq, file, status: 'idle', pct: 0, msg: '' });

// Subida de uno o varios archivos a un trabajo. Crea carpetas, genera miniatura/preview y guarda el índice.
export default function LibraryUpload({ root, uid, cfg, career, works, accountEmail, preset, quota, onClose, onNeedThumb }) {
  const plan = useMemo(() => careerData(root, career).studyPlan || {}, [root, career]);
  const sems = Object.keys(plan).filter(n => plan[n].subjects?.length).sort((a, b) => a - b);
  const [items, setItems] = useState([]);
  // Si viene de un trabajo ya subido (preset.workId), los archivos se agregan a ESE trabajo: materia y título quedan fijos
  const target = preset?.workId ? works.find(w => w.id === preset.workId) : null;
  const [pick, setPick] = useState(preset && !target ? `${preset.sem}|${preset.subId}` : '');
  const [title, setTitle] = useState(target ? target.title : '');
  const [links, setLinks] = useState([]);
  const [linkText, setLinkText] = useState('');
  const [tagText, setTagText] = useState('');
  const [tags, setTags] = useState([]);
  const [compId, setCompId] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const input = useRef(null), ctl = useRef(null);
  const [drag, setDrag] = useState(false);

  const [sem, subId] = target ? [String(target.semester), String(target.subjectId)] : pick.split('|');
  const subject = plan[sem]?.subjects.find(x => String(x.id) === subId) || (target ? { id: target.subjectId, name: target.subjectName } : undefined);
  const cortes = useMemo(() => (target ? [] : cortesOf(root, career, sem, subject)), [root, career, sem, subject, target]);
  const sameSubject = works.filter(w => String(w.subjectId) === String(subId) && (w.career || 'main') === career);
  const allTags = useMemo(() => [...new Set(works.flatMap(w => w.tags || []))].sort(), [works]);
  const existing = sameSubject.find(w => w.title.toLowerCase() === cleanName(title).toLowerCase());

  const add = list => setItems(a => [...a, ...[...list].map(mk)]);
  const patch = (i, p) => setItems(a => a.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const addTag = t => { const v = t.trim().replace(/^#/, '').slice(0, 30); if (v && !tags.includes(v)) setTags(a => [...a, v]); setTagText(''); };
  // Al agregar un enlace se pide su vista previa en el acto, para verla antes de subir
  const fetchPv = u => getLinkPreview(u).then(pv => setLinks(a => a.map(l => (l.url === u ? { ...l, pv: { status: pv.thumb ? 'ok' : 'none', ...pv } } : l))));
  const addLink = () => {
    const u = normalizeUrl(linkText);
    if (!u) { toast('Ese enlace no parece válido. Ejemplo: https://mipagina.com', 'error'); return false; }
    if (!links.some(l => l.url === u)) { setLinks(a => [...a, { url: u, title: hostOf(u), pv: { status: 'loading' } }]); fetchPv(u); }
    setLinkText(''); return true;
  };
  const ready = !!subject && title.trim() && (items.some(x => x.status === 'idle' || x.status === 'error') || links.length > 0 || linkText.trim());

  const start = async () => {
    setResult(null);
    // Lo primero, dentro del toque: si el token venció, esto puede abrir el popup de Google
    try { if (!isConnected()) await ensureToken(accountEmail); } catch (e) { toast(e.message, 'error'); return; }
    let finalLinks = links;
    if (linkText.trim()) { // enlace escrito pero sin confirmar: se incluye
      const u = normalizeUrl(linkText);
      if (!u) { toast('Ese enlace no parece válido. Ejemplo: https://mipagina.com', 'error'); return; }
      if (!links.some(l => l.url === u)) finalLinks = [...links, { url: u, title: hostOf(u), pv: { status: 'loading' } }];
      setLinks(finalLinks); setLinkText('');
    }
    const pending = items.map((x, i) => [x, i]).filter(([x]) => x.status === 'idle' || x.status === 'error');
    const files = pending.map(([x]) => x.file), idx = pending.map(([, i]) => i);
    setRunning(true); ctl.current = new AbortController();
    const finalTags = tagText.trim() ? [...new Set([...tags, tagText.trim().replace(/^#/, '')])] : tags;
    try {
      const r = await addFilesToWork({
        uid, cfg, root, career, sem, subject, title, tags: finalTags, files, links: finalLinks, work: target || null, signal: ctl.current.signal,
        component: cortes.find(c => c.id === compId) || null,
        onItem: (i, p) => patch(idx[i], p)
      });
      setResult(r);
      if (!files.length) toast('Enlace guardado'); else if (r.hasThumb) toast('Archivos subidos');
    } catch (e) { toast(e?.message || 'No se pudo subir.', 'error'); }
    finally { setRunning(false); }
  };

  // ¿Caben en lo que queda de Drive? (si la cuenta no tiene límite, no hay aviso)
  const pendingBytes = items.filter(x => x.status === 'idle' || x.status === 'error').reduce((a, x) => a + (x.file.size || 0), 0);
  const free = quota?.limit ? +quota.limit - +quota.usage : null;
  const tooBig = free !== null && pendingBytes > free;
  const full = items.some(x => x.status === 'error' && /lleno/i.test(x.msg));
  const failed = items.filter(x => x.status === 'error').length;
  const done = items.filter(x => x.status === 'done').length;
  const finished = !running && (done > 0 || (!!result && items.length === 0)) && !items.some(x => x.status === 'idle' || x.status === 'uploading' || x.status === 'preparing');

  return (
    <Modal title={target ? 'Agregar a este trabajo' : 'Subir trabajo'} subtitle={target ? `«${target.title}» · ${target.subjectName}` : 'Los archivos quedan en tu Google Drive, dentro de la carpeta de la materia'} z={1300} onClose={() => { if (!running || confirm('Hay una subida en curso. ¿Cancelarla?')) { ctl.current?.abort(); onClose(); } }} wide={640}>
      <div className="lib-up">
        {!target && <><div className="form-group">
          <label className="form-label">Materia</label>
          <select className="form-control" value={pick} disabled={running} onChange={e => { setPick(e.target.value); setCompId(''); }}>
            <option value="">Elige una materia…</option>
            {sems.map(n => (
              <optgroup key={n} label={semFolderName(n)}>
                {plan[n].subjects.map(s => <option key={s.id} value={`${n}|${s.id}`}>{s.name}</option>)}
              </optgroup>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label className="form-label">Título del trabajo</label>
          <input className="form-control" list="lib-titles" placeholder="ej: Ejercicio estético 2 – Cartografía" value={title} disabled={running} onChange={e => setTitle(e.target.value)} />
          <datalist id="lib-titles">{sameSubject.map(w => <option key={w.id} value={w.title} />)}</datalist>
          {existing && <small className="lib-hint">Ya existe este trabajo: los archivos se agregan a él.</small>}
        </div></>}

        {cortes.length > 0 && (
          <div className="form-group">
            <label className="form-label">Corte al que pertenece <span className="lib-opt">(opcional)</span></label>
            <select className="form-control" value={compId} disabled={running} onChange={e => setCompId(e.target.value)}>
              <option value="">Solo ligado a la materia</option>
              {cortes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.weight}%)</option>)}
            </select>
          </div>
        )}

        <div className="form-group">
          <label className="form-label">Etiquetas <span className="lib-opt">(opcional)</span></label>
          <div className="lib-tagbox">
            {tags.map(t => <span key={t} className="lib-tag">{t}<button type="button" aria-label={`Quitar ${t}`} onClick={() => setTags(a => a.filter(x => x !== t))}><X /></button></span>)}
            <input list="lib-alltags" value={tagText} disabled={running} placeholder={tags.length ? '' : 'ej: cartografía, boceto'}
              onChange={e => { const v = e.target.value; if (v.endsWith(',')) addTag(v.slice(0, -1)); else setTagText(v); }}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(tagText); } else if (e.key === 'Backspace' && !tagText) setTags(a => a.slice(0, -1)); }}
              onBlur={() => tagText.trim() && addTag(tagText)} />
            <datalist id="lib-alltags">{allTags.map(t => <option key={t} value={t} />)}</datalist>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Enlace a página web o video <span className="lib-opt">(opcional)</span></label>
          {links.length > 0 && <ul className="lib-linklist">{links.map(l => (
            <li key={l.url} className="has-pv">
              <span className="lib-link-pv">{l.pv?.thumb ? <img src={l.pv.thumb} alt="" /> : l.pv?.status === 'loading' ? <RefreshCw className="spin" /> : embedOf(l.url) ? <Play /> : <Globe />}</span>
              <span title={l.url}>{l.pv?.title || l.title}<small>{l.pv?.status === 'loading' ? 'Buscando la vista previa…' : l.pv?.status === 'none' ? `Sin vista previa${l.pv.reason ? `: ${l.pv.reason}` : ''} (se puede generar después desde el visor)` : l.url}</small></span>
              <button type="button" className="icon-btn" aria-label="Quitar enlace" disabled={running} onClick={() => setLinks(a => a.filter(x => x !== l))}><X /></button>
            </li>))}</ul>}
          <div className="lib-linkrow">
            <input className="form-control" type="url" inputMode="url" autoCapitalize="off" autoCorrect="off" placeholder="https://mi-pagina.com" value={linkText} disabled={running}
              onChange={e => setLinkText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addLink(); } }} />
            <button type="button" className="btn btn-secondary" disabled={running || !linkText.trim()} onClick={addLink}><Plus />Agregar</button>
          </div>
          <small className="lib-hint">Para trabajos que son una página web o un video: pega el link (página, YouTube, Vimeo o un video de Drive) y se ve directamente dentro del visor. Los videos de Drive deben estar compartidos con «cualquiera con el enlace» o abrirse con la misma cuenta.</small>
        </div>

        <div className={'lib-drop' + (drag ? ' on' : '')}
          onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); setDrag(false); if (!running) add(e.dataTransfer.files); }}>
          <CloudUpload />
          <p>Arrastra tus archivos aquí</p>
          <button type="button" className="btn btn-secondary btn-sm" disabled={running} onClick={() => input.current?.click()}>Elegir archivos</button>
          <input ref={input} type="file" multiple hidden onChange={e => { add(e.target.files); e.target.value = ''; }} />
          <small>Cualquier tipo: imágenes, PDF, PSD, AI, RAW, Word, Excel…</small>
        </div>

        {items.length > 0 && (
          <ul className="lib-files">
            {items.map((x, i) => {
              const k = kindOf(x.file);
              return (
                <li key={x.key} className={'lib-file st-' + x.status}>
                  <KindIcon kind={k} />
                  <div className="lib-file-main">
                    <strong title={x.file.name}>{x.file.name}</strong>
                    <small>{KIND_LABEL[k]} · {fmtSize(x.file.size)}{x.status === 'preparing' ? ' · Preparando vista previa…' : x.status === 'uploading' ? ` · Subiendo ${Math.round(x.pct * 100)}%` : ''}</small>
                    {(x.status === 'uploading' || x.status === 'preparing' || x.status === 'done') && <div className="lib-bar"><i style={{ width: `${Math.round((x.status === 'preparing' ? 0.02 : x.pct) * 100)}%` }} /></div>}
                    {x.status === 'error' && <small className="lib-err">{x.msg}</small>}
                    {x.status === 'done' && x.msg && <small className="lib-warn">Sin miniatura: {x.msg}</small>}
                  </div>
                  {x.status === 'done' && <CircleCheck className="lib-ok" />}
                  {x.status === 'error' && <TriangleAlert className="lib-err-ico" />}
                  {!running && x.status !== 'done' && <button className="icon-btn" aria-label="Quitar" onClick={() => setItems(a => a.filter((_, n) => n !== i))}><X /></button>}
                </li>
              );
            })}
          </ul>
        )}

        {(tooBig || full) && !running && (
          <div className="lib-alert" role="alert"><TriangleAlert /><span>{tooBig ? `Estos archivos pesan ${fmtSize(pendingBytes)} y en tu Drive solo quedan ${fmtSize(Math.max(0, free))}. ` : 'Tu Google Drive está lleno. '}Libera espacio en <a href="https://drive.google.com/settings/storage" target="_blank" rel="noreferrer">drive.google.com/settings/storage</a> (el espacio se comparte con Gmail y Fotos).</span></div>
        )}

        {finished && result && !result.hasThumb && (
          <div className="lib-callout">
            <ImagePlus />
            <div><strong>Este trabajo aún no tiene miniatura</strong><small>{items.length ? 'No se pudo generar una con estos archivos.' : 'Un trabajo con solo enlace no tiene miniatura automática.'} Elige tú una imagen o PDF exportado.</small></div>
            <button className="btn btn-primary btn-sm" onClick={() => { onNeedThumb(result.workId); onClose(); }}>Elegir miniatura</button>
          </div>
        )}

        <div className="lib-up-actions">
          {running
            ? <button className="btn btn-secondary" onClick={() => ctl.current?.abort()}>Cancelar subida</button>
            : finished && !failed
              ? <button className="btn btn-primary" onClick={onClose}>Listo</button>
              : <button className="btn btn-primary" disabled={!ready} onClick={start}>{failed ? <><RotateCcw />Reintentar los que fallaron</> : <>{items.length || !(links.length || linkText.trim()) ? <><CloudUpload />Subir {items.length || ''} {items.length === 1 ? 'archivo' : 'archivos'}</> : <><Globe />Guardar enlace</>}</>}</button>}
        </div>
      </div>
    </Modal>
  );
}
