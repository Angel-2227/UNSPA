import { Save } from 'lucide-react';
import { useState } from 'react';
import Modal from './Modal';
import { typesOf } from '../lib/plan';
import { LE } from '../lib/double';

const lastUni = () => { try { return localStorage.getItem('extUni') || ''; } catch { return ''; } };

// Formulario de materia compartido por el Resumen y el Banco
export default function SubjectModal({ subject, config, onSave, onClose }) {
  const [v, setV] = useState({ name: '', type: 'DISCIPLINAR OBLIGATORIA', credits: 3, code: '', group: '', professor: '', ...(subject || {}) });
  const set = (k, val) => setV(x => ({ ...x, [k]: val }));
  const types = typesOf(config, [v.type]), isExt = !!v.ext;
  const toggleExt = on => setV(x => (on ? { ...x, type: LE, ext: { uni: lastUni(), ...(x.ext || {}) } } : { ...x, ext: null }));
  const F = (k, label, type = 'text', extra = {}) => (
    <div className="form-group"><label className="form-label">{label}</label>
      <input className="form-control" type={type} value={v[k] ?? ''} onChange={e => set(k, e.target.value)} {...extra} /></div>);
  return (
    <Modal id="subjectModal" title={subject ? 'Editar Materia' : 'Nueva Materia'} onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); if (v.ext?.uni) { try { localStorage.setItem('extUni', v.ext.uni.trim()); } catch { /* sin almacenamiento */ } } onSave({ ...v, name: v.name.trim(), credits: parseInt(v.credits) || 0, ext: v.ext ? { ...v.ext, uni: (v.ext.uni || '').trim() } : null }); }}>
        {F('name', 'Nombre de la Materia', 'text', { required: true, autoFocus: true })}
        <div className="form-row">
          <div className="form-group"><label className="form-label">Tipología</label>
            <select className="form-control" value={v.type} disabled={isExt} onChange={e => set('type', e.target.value)}>{types.map(t => <option key={t}>{t}</option>)}</select></div>
          {F('credits', 'Créditos', 'number', { min: 0, max: 12, required: true })}
        </div>
        <label className="ext-toggle"><input type="checkbox" checked={isExt} onChange={e => toggleExt(e.target.checked)} /><span><strong>Materia de movilidad</strong> (la cursas en otra universidad)</span></label>
        {isExt && <div className="ext-box">
          <div className="form-group"><label className="form-label">Universidad</label>
            <input className="form-control" value={v.ext.uni || ''} placeholder="ej: Universidad de los Andes" onChange={e => set('ext', { ...v.ext, uni: e.target.value })} /></div>
          <p className="hm-note">Cuenta como <strong>libre elección</strong> mientras no la homologues. Cuando sepas con qué materia de tu carrera se homologa, lo eliges desde la materia en «Mi plan» y se fusiona con esa, que conserva su tipología.</p>
        </div>}
        <div className="form-row">{F('code', isExt ? 'Código en esa universidad' : 'Código')}{F('group', 'Grupo', 'text', { placeholder: 'ej: 1, 2, 3...' })}</div>
        {F('professor', 'Profesor')}
        <div className="form-actions">
          <button className="btn btn-primary"><Save />Guardar</button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </Modal>
  );
}
