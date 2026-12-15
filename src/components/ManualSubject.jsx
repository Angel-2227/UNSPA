import { useEffect, useMemo, useState } from 'react';
import { Plus, Save, Trash2, Pencil, X, GripVertical, FolderInput, Folder, GraduationCap } from 'lucide-react';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import Modal from './Modal';
import { toast } from '../ui.jsx';
import { norm, uid } from '../lib/plan';
import { cdb } from '../lib/cronogramas';
import { DAYS, applyHorarios, manualList, startMin } from '../lib/schedule';

// Dónde "vive" una materia a mano dentro de Cronogramas: h.ruta = { carreraId, carreraNombre, semId?, semNombre? } (sin ruta = afuera, en la raíz)
export const MAN_MIME = 'application/x-manual-subject';
export const inRuta = (h, carreraId, semId) => (!carreraId ? !h.ruta : h.ruta?.carreraId === carreraId && (semId ? h.ruta.semId === semId : !h.ruta.semId));
export const countIn = (data, carreraId, semId) => manualList(data).filter(h => inRuta(h, carreraId, semId)).length;
// Mueve una materia a mano a otra carpeta (ruta = null → vuelve afuera)
export function moveManual(data, update, id, ruta) {
  update({ horariosData: (data.horariosData || []).map(h => { if (h.id !== id) return h; const { ruta: _old, ...rest } = h; return ruta ? { ...rest, ruta } : rest; }) });
}
export const rutaText = r => (r ? [r.carreraNombre, r.semNombre].filter(Boolean).join(' / ') : 'Afuera (sin carpeta)');

const blankSlot = () => ({ dia: 'LUNES', inicio: '07:00', fin: '09:00', edificio: '', salon: '' });
const blankGroup = n => ({ numero: n, profesor: '', horarios: [blankSlot()] });

// Formulario para agregar (o editar) una materia con sus horarios a mano.
// Queda en «horariosData» como cualquier cronograma, así aparece al armar un horario.
export function ManualModal({ data, update, init, onClose, z, ruta }) {
  const plan = data.studyPlan || {};
  const [name, setName] = useState(init?.nombre || ''), [code, setCode] = useState(init?.codigo && init.codigo !== '—' ? init.codigo : '');
  const [groups, setGroups] = useState(() => (init?.grupos?.length ? init.grupos.map(g => ({ numero: g.numero, profesor: g.profesor || '', horarios: (g.horarios || []).map(h => ({ edificio: '', salon: '', ...h })) })) : [blankGroup(1)]));
  const fromPlan = useMemo(() => Object.entries(plan).flatMap(([n, s]) => s.subjects.map(x => ({ ...x, sem: n }))).sort((a, b) => a.name.localeCompare(b.name)), [plan]);

  const pickPlan = id => { const x = fromPlan.find(s => s.id === id); if (x) { setName(x.name); if (x.code) setCode(x.code); } };
  const setG = (i, p) => setGroups(gs => gs.map((g, j) => (j === i ? { ...g, ...p } : g)));
  const setS = (i, k, p) => setGroups(gs => gs.map((g, j) => (j === i ? { ...g, horarios: g.horarios.map((h, m) => (m === k ? { ...h, ...p } : h)) } : g)));

  function save() {
    const nombre = name.trim();
    if (!nombre) return toast('Escribe el nombre de la materia', 'error');
    const grupos = groups.map((g, i) => ({
      numero: parseInt(g.numero) || i + 1, profesor: g.profesor.trim(),
      horarios: g.horarios.filter(h => h.dia && h.inicio && h.fin).map(h => ({ dia: h.dia, inicio: h.inicio, fin: h.fin, ...(h.salon.trim() && { salon: h.salon.trim() }), ...(h.edificio.trim() && { edificio: h.edificio.trim() }) }))
    })).filter(g => g.horarios.length);
    if (!grupos.length) return toast('Agrega al menos un horario con día, hora de inicio y de fin', 'error');
    if (grupos.some(g => g.horarios.some(h => startMin(h.fin) <= startMin(h.inicio)))) return toast('La hora de fin debe ser después de la de inicio', 'error');
    const id = init?.id || 'man:' + uid(), list = data.horariosData || [];
    const clash = list.find(h => h.id !== id && norm(h.nombre) === norm(nombre));
    if (clash && !clash.manual && !confirm(`Ya hay una materia «${clash.nombre}» en tus horarios cargados. Los horarios que escribes aquí la reemplazan. ¿Continuar?`)) return;
    const r = init?.ruta || ruta; // al editar se conserva su carpeta; si se crea dentro de una carpeta, queda ahí
    const entry = { id, manual: true, codigo: code.trim() || '—', nombre, grupos, ...(r && { ruta: r }) };
    const next = [...list.filter(h => h.id !== id && norm(h.nombre) !== norm(nombre)), entry];
    applyHorarios(data, update, next, 'set'); // 'set' = la lista exacta, sin conservar otras manuales
    toast(init ? 'Materia actualizada' : 'Materia agregada: ya sale al armar tu horario');
    onClose();
  }

  return (
    <Modal id="manualSubjectModal" z={z} title={init ? 'Editar materia manual' : 'Agregar materia con horario'} subtitle="Para materias que no están en el cronograma (por ejemplo, de otra universidad)" onClose={onClose} wide={720}>
      {fromPlan.length > 0 && !init && (
        <div className="form-group"><label className="form-label">Usar una materia de mi plan <span className="muted">(opcional)</span></label>
          <select className="form-control" defaultValue="" onChange={e => pickPlan(e.target.value)}>
            <option value="">— Escribir a mano —</option>
            {fromPlan.map(x => <option key={x.id} value={x.id}>{x.name}{x.ext ? ' · movilidad' : ''} (Sem. {x.sem})</option>)}
          </select></div>)}
      <div className="form-row">
        <div className="form-group"><label className="form-label">Materia</label><input className="form-control" autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="ej: Laboratorio Dos: Pensamiento Algorítmico" /></div>
        <div className="form-group"><label className="form-label">Código / NRC</label><input className="form-control" value={code} onChange={e => setCode(e.target.value)} placeholder="ej: DISO2311" /></div>
      </div>
      {groups.map((g, i) => (
        <div key={i} className="man-group">
          <div className="man-group-head">
            <strong>Grupo</strong>
            <input className="form-control man-num" type="number" min="0" value={g.numero} onChange={e => setG(i, { numero: e.target.value })} />
            <input className="form-control" placeholder="Profesor (opcional)" value={g.profesor} onChange={e => setG(i, { profesor: e.target.value })} />
            {groups.length > 1 && <button type="button" className="icon-btn danger" title="Quitar grupo" aria-label="Quitar grupo" onClick={() => setGroups(gs => gs.filter((_, j) => j !== i))}><Trash2 /></button>}
          </div>
          {g.horarios.map((h, k) => (
            <div key={k} className="man-slot">
              <select className="form-control" value={h.dia} onChange={e => setS(i, k, { dia: e.target.value })}>{DAYS.map(d => <option key={d}>{d}</option>)}</select>
              <input className="form-control" type="time" value={h.inicio} onChange={e => setS(i, k, { inicio: e.target.value })} aria-label="Hora de inicio" />
              <input className="form-control" type="time" value={h.fin} onChange={e => setS(i, k, { fin: e.target.value })} aria-label="Hora de fin" />
              <input className="form-control" placeholder="Edificio" value={h.edificio} onChange={e => setS(i, k, { edificio: e.target.value })} />
              <input className="form-control" placeholder="Salón" value={h.salon} onChange={e => setS(i, k, { salon: e.target.value })} />
              {g.horarios.length > 1 && <button type="button" className="icon-btn" title="Quitar horario" aria-label="Quitar horario" onClick={() => setG(i, { horarios: g.horarios.filter((_, m) => m !== k) })}><X /></button>}
            </div>))}
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setG(i, { horarios: [...g.horarios, blankSlot()] })}><Plus />Otro día u horario</button>
        </div>))}
      <button type="button" className="btn btn-secondary btn-sm" style={{ marginTop: 8 }} onClick={() => setGroups(gs => [...gs, blankGroup(gs.length + 1)])}><Plus />Otro grupo</button>
      <div className="form-actions">
        <button className="btn btn-primary" onClick={save}><Save />Guardar materia</button>
        <button className="btn btn-secondary" onClick={onClose}>Cancelar</button>
      </div>
    </Modal>
  );
}

// Mover a otra carpeta sin arrastrar (sirve en celular): carrera → semestre
function MoveModal({ item, carreras, onSave, onClose }) {
  const [cid, setCid] = useState(item.ruta?.carreraId || ''), [sid, setSid] = useState(item.ruta?.semId || '');
  const [sems, setSems] = useState([]), [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!cid) { setSems([]); return; }
    let off = false; setBusy(true);
    getDocs(query(collection(cdb, 'carreras', cid, 'semestres'), orderBy('creadoEn', 'desc')))
      .then(r => { if (!off) { setSems(r.docs.map(d => ({ id: d.id, nombre: d.data().nombre || d.id }))); setBusy(false); } })
      .catch(() => { if (!off) { setSems([]); setBusy(false); } });
    return () => { off = true; };
  }, [cid]);
  const save = () => {
    if (!cid) return onSave(null);
    const c = carreras.find(x => x.id === cid), sm = sems.find(x => x.id === sid);
    onSave({ carreraId: cid, carreraNombre: c?.nombre || item.ruta?.carreraNombre || cid, ...(sid && { semId: sid, semNombre: sm?.nombre || item.ruta?.semNombre || sid }) });
  };
  return (
    <Modal id="moveManualModal" title="Mover materia" subtitle={item.nombre} onClose={onClose}>
      <p className="muted">Ahora está en: <strong>{rutaText(item.ruta)}</strong></p>
      <div className="form-group"><label className="form-label">Carrera</label>
        <select className="form-control" value={cid} onChange={e => { setCid(e.target.value); setSid(''); }}>
          <option value="">— Afuera (sin carpeta) —</option>
          {carreras.map(c => <option key={c.id} value={c.id}>{c.nombre || c.id}</option>)}
          {item.ruta && !carreras.some(c => c.id === item.ruta.carreraId) && <option value={item.ruta.carreraId}>{item.ruta.carreraNombre}</option>}
        </select></div>
      {cid && <div className="form-group"><label className="form-label">Semestre <span className="muted">(opcional)</span></label>
        <select className="form-control" value={sid} onChange={e => setSid(e.target.value)} disabled={busy}>
          <option value="">{busy ? 'Cargando…' : '— Solo en la carrera —'}</option>
          {sems.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}
          {sid && !sems.some(x => x.id === sid) && !busy && <option value={sid}>{item.ruta?.semNombre || sid}</option>}
        </select></div>}
      <div className="form-actions">
        <button className="btn btn-primary" onClick={save}><FolderInput />Mover aquí</button>
        <button className="btn btn-secondary" onClick={onClose}>Cancelar</button>
      </div>
    </Modal>
  );
}

// Lista de materias manuales con editar / mover / eliminar.
// scope = { carrera, sem } indica en qué carpeta de Cronogramas se muestra (sin scope = afuera).
// Se pueden arrastrar sobre una carpeta de carrera/semestre, o usar «Mover» (celular).
export function ManualSection({ data, update, scope = {}, carreras = [], alwaysShow }) {
  const [form, setForm] = useState(null), [moving, setMoving] = useState(null);
  const { carrera, sem } = scope;
  const list = manualList(data).filter(h => inRuta(h, carrera?.id, sem?.id));
  const here = carrera ? { carreraId: carrera.id, carreraNombre: carrera.nombre || carrera.id, ...(sem && { semId: sem.id, semNombre: sem.nombre || sem.id }) } : undefined;
  const del = h => {
    if (!confirm(`¿Eliminar «${h.nombre}» de tus horarios? Si estaba en un horario guardado, dejará de aparecer ahí.`)) return;
    update({ horariosData: (data.horariosData || []).filter(x => x.id !== h.id) });
  };
  if (!list.length && !alwaysShow && !carrera) return null;
  return (
    <section className="card man-card">
      <div className="man-card-head">
        <h2 className="card-title"><Pencil />{carrera ? 'Agregadas a mano aquí' : 'Materias agregadas a mano'}</h2>
        <button className="btn btn-primary btn-sm" onClick={() => setForm({})}><Plus />Agregar materia</button>
      </div>
      {!list.length ? <p className="muted">{carrera ? 'Arrastra aquí una materia a mano (o usa «Mover») para ordenarla en esta carpeta.' : 'Aquí puedes crear una materia con sus días y horas sin subir ningún archivo. Sale al instante cuando armas un horario. Arrástrala a una carrera o semestre para ordenarla.'}</p>
        : <div className="man-list">{list.map(h => (
          <div key={h.id} className="man-item" draggable onDragStart={e => { e.dataTransfer.setData(MAN_MIME, h.id); e.dataTransfer.setData('text/plain', h.nombre); e.dataTransfer.effectAllowed = 'move'; }}>
            <GripVertical className="man-grip" aria-hidden="true" />
            <div className="man-item-main"><strong>{h.nombre}</strong><small>{h.codigo && h.codigo !== '—' ? h.codigo + ' · ' : ''}{h.grupos.length} grupo{h.grupos.length !== 1 ? 's' : ''} · {h.grupos.flatMap(g => g.horarios).map(s => `${s.dia.slice(0, 3)} ${s.inicio}-${s.fin}`).join(', ')}</small></div>
            <div className="man-item-actions">
              <button className="icon-btn" title="Mover a otra carpeta" aria-label="Mover a otra carpeta" onClick={() => setMoving(h)}><FolderInput /></button>
              <button className="icon-btn" title="Editar" aria-label="Editar" onClick={() => setForm(h)}><Pencil /></button>
              <button className="icon-btn danger" title="Eliminar" aria-label="Eliminar" onClick={() => del(h)}><Trash2 /></button>
            </div>
          </div>))}</div>}
      {form && <ManualModal data={data} update={update} init={form.id ? form : null} ruta={here} onClose={() => setForm(null)} />}
      {moving && <MoveModal item={moving} carreras={carreras} onClose={() => setMoving(null)} onSave={r => { moveManual(data, update, moving.id, r); toast(r ? `Movida a ${rutaText(r)}` : 'Movida afuera'); setMoving(null); }} />}
    </section>
  );
}
