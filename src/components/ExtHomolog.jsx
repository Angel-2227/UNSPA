import { Check, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import Modal from './Modal';
import { norm, typeClass, patchSubject } from '../lib/plan';
import { LE } from '../lib/double';
import { toast } from '../ui.jsx';

const ST = { completed: 'vista', current: 'cursando', pending: 'pendiente' };

// Homologa una materia de movilidad (cursada en otra universidad) con una materia de TU plan.
// Al homologar, la de movilidad deja de contar como libre elección y se fusiona con la elegida,
// que conserva su tipología y sus créditos. Se puede deshacer en cualquier momento.
export function ExtHomologModal({ data, update, dbl, subject, onClose }) {
  const plan = data.studyPlan || {}, [q, setQ] = useState(''), [pick, setPick] = useState(null);
  const current = subject.ext?.homologTo ? dbl.idx.get(subject.ext.homologTo) : null;

  const options = useMemo(() => {
    const taken = new Set(Object.values(plan).flatMap(s => s.subjects.filter(x => x.ext?.homologTo && x.id !== subject.id).map(x => x.ext.homologTo)));
    const mine = norm(subject.name), list = [];
    Object.entries(plan).forEach(([sem, s]) => s.subjects.forEach(x => {
      if (x.ext || x.id === subject.id || taken.has(x.id) || (q && !norm(x.name).includes(norm(q)))) return;
      list.push({ x, sem, status: dbl.eff.get(x.id) || s.status, le: x.type === LE, same: norm(x.name) === mine });
    }));
    return list.sort((a, b) => (b.same - a.same) || (a.le - b.le) || (a.status === 'completed') - (b.status === 'completed') || a.sem - b.sem).slice(0, 80);
  }, [plan, q, subject, dbl.eff]); // eslint-disable-line

  const set = target => {
    update(patchSubject(data, subject.id, x => ({ ...x, ext: { ...x.ext, homologTo: target } })));
    toast(target ? 'Materia homologada' : 'Homologación deshecha');
    onClose();
  };

  return (
    <Modal title={subject.name} subtitle={`Movilidad${subject.ext?.uni ? ' · ' + subject.ext.uni : ''} · ${subject.credits} créditos`} onClose={onClose}>
      {current ? <>
        <div className="hm-linked"><strong>{current.subject.name}</strong><span>Sem. {current.sem} · {current.subject.type} · {current.subject.credits} cr</span></div>
        <p className="hm-note">Está fusionada con esa materia: cuenta como ella (con su tipología y créditos) y ya no cuenta como libre elección.</p>
        <button className="btn btn-danger btn-sm" onClick={() => set(null)}>Quitar homologación</button>
      </> : pick ? <>
        <p className="muted">Vas a homologar <strong>{subject.name}</strong> con:</p>
        <div className="hm-linked"><strong>{pick.x.name}</strong><span>Sem. {pick.sem} · {pick.x.type} · {pick.x.credits} cr</span></div>
        <p className="hm-note">{subject.name} dejará de contar como libre elección y se fusiona con {pick.x.name}, que conserva su tipología ({pick.x.type}) y sus {pick.x.credits} créditos. Tomará el estado de la materia de movilidad (cursando o vista).</p>
        {(+subject.credits || 0) !== (+pick.x.credits || 0) && <p className="hm-note" style={{ color: 'var(--unal-orange, #e65100)' }}>Ojo: los créditos son distintos ({subject.credits} vs {pick.x.credits}). Contarán los de {pick.x.name}.</p>}
        <div className="form-actions"><button className="btn btn-primary" onClick={() => set(pick.x.id)}><Check />Homologar</button><button className="btn btn-secondary" onClick={() => setPick(null)}>Elegir otra</button></div>
      </> : <>
        <p className="hm-note">Elige la materia de tu carrera con la que se va a homologar. Mientras no lo hagas, sigue contando como libre elección.</p>
        <div className="search"><Search /><input autoFocus placeholder="Buscar en mi plan…" value={q} onChange={e => setQ(e.target.value)} /></div>
        <div className="hm-list" style={{ marginTop: 8 }}>{!options.length ? <p className="hm-note">Sin materias disponibles.</p> : options.map(o => (
          <button key={o.x.id} className="hm-opt" onClick={() => setPick(o)}>
            <span className="hm-opt-name">{o.same && <span className="hm-same">mismo nombre</span>}{o.x.name}</span>
            <span className="hm-opt-meta"><span className={'type-badge ' + typeClass(o.x.type)}>{o.x.type}</span> Sem. {o.sem} · {o.x.credits} cr · {ST[o.status] || 'pendiente'}</span>
          </button>))}</div>
        <div className="form-actions"><button className="btn btn-secondary" onClick={onClose}>Cancelar</button></div>
      </>}
    </Modal>
  );
}
