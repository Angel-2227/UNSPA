import { useMemo, useState } from 'react';
import { Plus, Save, Trash2, Pencil, X } from 'lucide-react';
import Modal from './Modal';
import { toast } from '../ui.jsx';
import { norm, uid } from '../lib/plan';
import { DAYS, applyHorarios, manualList, startMin } from '../lib/schedule';

const blankSlot = () => ({ dia: 'LUNES', inicio: '07:00', fin: '09:00', edificio: '', salon: '' });
const blankGroup = n => ({ numero: n, profesor: '', horarios: [blankSlot()] });

// Formulario para agregar (o editar) una materia con sus horarios a mano.
// Queda en «horariosData» como cualquier cronograma, así aparece al armar un horario.
export function ManualModal({ data, update, init, onClose, z }) {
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
    const entry = { id, manual: true, codigo: code.trim() || '—', nombre, grupos };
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

// Lista de materias manuales con editar / eliminar (se muestra en Cronogramas)
export function ManualSection({ data, update }) {
  const [form, setForm] = useState(null);
  const list = manualList(data);
  const del = h => {
    if (!confirm(`¿Eliminar «${h.nombre}» de tus horarios? Si estaba en un horario guardado, dejará de aparecer ahí.`)) return;
    update({ horariosData: (data.horariosData || []).filter(x => x.id !== h.id) });
  };
  return (
    <section className="card man-card">
      <div className="man-card-head">
        <h2 className="card-title"><Pencil />Materias agregadas a mano</h2>
        <button className="btn btn-primary btn-sm" onClick={() => setForm({})}><Plus />Agregar materia</button>
      </div>
      {!list.length ? <p className="muted">Aquí puedes crear una materia con sus días y horas sin subir ningún archivo. Sale al instante cuando armas un horario.</p>
        : <div className="man-list">{list.map(h => (
          <div key={h.id} className="man-item">
            <div><strong>{h.nombre}</strong><small>{h.codigo && h.codigo !== '—' ? h.codigo + ' · ' : ''}{h.grupos.length} grupo{h.grupos.length !== 1 ? 's' : ''} · {h.grupos.flatMap(g => g.horarios).map(s => `${s.dia.slice(0, 3)} ${s.inicio}-${s.fin}`).join(', ')}</small></div>
            <div className="man-item-actions">
              <button className="icon-btn" title="Editar" aria-label="Editar" onClick={() => setForm(h)}><Pencil /></button>
              <button className="icon-btn danger" title="Eliminar" aria-label="Eliminar" onClick={() => del(h)}><Trash2 /></button>
            </div>
          </div>))}</div>}
      {form && <ManualModal data={data} update={update} init={form.id ? form : null} onClose={() => setForm(null)} />}
    </section>
  );
}
