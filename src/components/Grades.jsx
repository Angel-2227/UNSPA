import { useMemo, useState } from 'react';
import { FolderOpen, ChevronDown, Trophy, Star, CircleCheck, TriangleAlert, CircleX, Check, Plus, X, ClipboardList, Globe, Merge } from 'lucide-react';
import { PageHeader, Empty, toast } from '../ui.jsx';
import { ensureGrades, subjectAvg, semAvg, overallAvg, missingSems, needed, gClass, gColor, gid, has_, mergeInfo, effEntry } from '../lib/grades';

// Icono según la nota (reemplaza los emojis)
const GIcon = ({ v }) => v == null ? null : v >= 4.5 ? <Trophy /> : v >= 4 ? <Star /> : v >= 3.5 ? <CircleCheck /> : v >= 3 ? <TriangleAlert /> : <CircleX />;

const chip = (v, l) => v == null ? null
  : v > 5 ? <span key={l} className="gn-chip gn-chip-impossible">{l} → imposible</span>
  : v < 0 ? <span key={l} className="gn-chip gn-chip-done"><Check />{l} → ya está</span>
  : <span key={l} className="gn-chip">{l} → <strong>{v.toFixed(2)}</strong></span>;
const f2 = v => (v === null ? '—' : v.toFixed(2));

// Componente de nivel superior (si se define dentro de Grades, los inputs pierden el foco en cada tecla)
function LibPill({ n, onGo }) {
  return n > 0 ? <button type="button" className="lib-pill" aria-label={`Ver ${n} ${n === 1 ? 'trabajo' : 'trabajos'} en la Biblioteca`} onClick={ev => { ev.stopPropagation(); onGo(); }}><FolderOpen />{n} {n === 1 ? 'trabajo' : 'trabajos'}</button> : null;
}

// Materia de movilidad ya fusionada: queda inactiva y sus notas viven en la materia homologada
function MergedCard({ sub, target }) {
  return (
    <div className="gn-card gn-card--merged"><div className="gn-card-top">
      <div>
        <div className="gn-sub-name">{sub.name}<span className="ext-badge"><Globe />Movilidad{sub.ext?.uni ? ` · ${sub.ext.uni}` : ''}</span></div>
        <div className="gn-sub-meta"><Merge />Fusionada con «{target.name}» · inactiva. Sus notas están en esa materia.</div>
      </div>
      <span className="gn-merged-tag">Inactiva</span>
    </div></div>
  );
}

// loc = dónde viven las notas ({ sem, key }); puede ser otra materia si esta recibe la nota de una de movilidad
function Card({ sem, sub, e, loc, from, isOpen, toggle, edit, libCount, openLib }) {
  const lib = <LibPill n={libCount(sub.id)} onGo={() => openLib(sem, sub.id)} />;
  const k = loc.key, esem = loc.sem;
  const via = from && <div className="gn-sub-meta gn-via"><Globe />Notas de «{from.name}»{from.ext?.uni ? ` · ${from.ext.uni}` : ''}</div>;
  if (e.type === 'pass_fail') {
    const pf = e.passFail;
    return (
      <div className="gn-card pf-card"><div className="gn-card-top">
        <div><div className="gn-sub-name">{sub.name}</div><div className="gn-sub-meta">{sub.credits} cr · Solo aprobado/reprobado</div>{via}{lib}</div>
        <select className={'gn-pf-select ' + (pf === 'approved' ? 'pf-yes' : pf === 'failed' ? 'pf-no' : '')} value={pf || ''} onChange={ev => edit(esem, k, x => { x.passFail = ev.target.value || null; })}>
          <option value="">— Sin registrar —</option><option value="approved">Aprobado</option><option value="failed">Reprobado</option>
        </select>
      </div></div>
    );
  }
  const avg = subjectAvg(e), tw = e.components.reduce((s, c) => s + +c.weight, 0), warn = Math.abs(tw - 100) > 0.5;
  const partial = e.components.some(c => !has_(c));
  const setC = (id, fn) => edit(esem, k, x => { fn(x.components.find(c => c.id === id)); });
  return (
    <div className="gn-card">
      <div className="gn-card-top gn-card-toggle" onClick={ev => { if (ev.target.closest('input, select, button, textarea')) return; toggle(); }}>
        <div className="gn-card-top-left"><div className="gn-sub-name">{sub.name}</div><div className="gn-sub-meta">{sub.credits} cr · {sub.type}</div>{via}{lib}</div>
        <div className="gn-card-top-right">
          <div className={'gn-avg-big ' + gClass(avg)}>{f2(avg)}</div>
          <div className="gn-avg-label">{avg !== null ? <><GIcon v={avg} />{partial ? 'parcial' : 'promedio'}</> : 'sin notas'}</div>
          <ChevronDown className={'gn-expand-icon' + (isOpen ? ' open' : '')} />
        </div>
      </div>
      {isOpen && <div className="gn-card-body open">
        <div className="gn-comps-header"><span>Corte</span><span>Peso</span><span>Nota</span><span>Aporte</span><span></span></div>
        {e.components.map(c => {
          const filled = has_(c), val = filled ? Math.min(5, Math.max(0, +c.grade)) : null;
          return (
            <div className="gn-comp-row" key={c.id}>
              <input className="gn-in gn-in-name" value={c.name} placeholder="Nombre" onChange={ev => setC(c.id, x => { x.name = ev.target.value; })} />
              <div className="gn-weight-wrap" data-l="Peso"><input className="gn-in gn-in-weight" type="number" min="0" max="100" step="1" value={c.weight} onChange={ev => setC(c.id, x => { x.weight = Math.min(100, Math.max(0, +ev.target.value || 0)); })} /><span className="gn-pct">%</span></div>
              <div className="gn-grade-wrap" data-l="Nota"><input className={'gn-in gn-in-grade ' + (filled ? gClass(val) : '')} type="number" min="0" max="5" step="0.01" placeholder="—" value={filled ? c.grade : ''} onChange={ev => setC(c.id, x => { x.grade = ev.target.value === '' ? null : Math.min(5, Math.max(0, +ev.target.value)); })} /></div>
              <span className="gn-contrib" data-l="Aporte">{filled ? ((val * c.weight) / 100).toFixed(3) : '—'}</span>
              <button className="gn-del-comp" title="Eliminar corte" onClick={() => e.components.length > 1 ? edit(esem, k, x => { x.components = x.components.filter(z => z.id !== c.id); }) : toast('Debe haber al menos 1 corte.', 'error')}><X /></button>
            </div>
          );
        })}
        <div className="gn-totals-row">
          <span className="gn-totals-label">Total</span>
          <span className={'gn-totals-weight ' + (warn ? 'gn-warn' : 'gn-ok')}>{tw.toFixed(0)}%{warn ? <TriangleAlert /> : <Check />}</span><span></span>
          <span className={'gn-totals-avg ' + gClass(avg)}>{avg !== null ? avg.toFixed(3) : '—'}</span><span></span>
        </div>
        <div className="gn-card-actions">
          <button className="btn btn-sm btn-secondary" onClick={() => edit(esem, k, x => { const used = x.components.reduce((s, c) => s + +c.weight, 0); x.components.push({ id: gid(), name: `Corte ${x.components.length + 1}`, weight: Math.max(0, Math.round(100 - used)), grade: null }); })}><Plus />Agregar corte</button>
          <div className="gn-chips">{(needed(e, 3) !== null || avg !== null) && <><span className="gn-chips-label">Para llegar a:</span>{chip(needed(e, 3), '3.0')}{chip(needed(e, 3.5), '3.5')}{chip(needed(e, 4), '4.0')}</>}</div>
        </div>
      </div>}
    </div>
  );
}

export default function Grades({ data, update, libCount = () => 0, openLib = () => {} }) {
  const plan = data.studyPlan, bank = data.subjectBank || [];
  const g = useMemo(() => ensureGrades(plan, data.gradesData || {}, bank), [plan, data.gradesData, bank]);
  const [openSem, setOpenSem] = useState({}), [openCard, setOpenCard] = useState({});
  const edit = (sem, key, fn) => { const e = structuredClone(g[sem][key]); fn(e); update({ gradesData: { ...g, [sem]: { ...g[sem], [key]: e } } }); };
  const overall = overallAvg(plan, g), missing = missingSems(plan, g), mi = useMemo(() => mergeInfo(plan), [plan]);
  const nums = Object.keys(plan).filter(n => plan[n].subjects?.length).sort((a, b) => a - b);

  return (
    <>
      <PageHeader title="Notas" subtitle="Registra tus notas, calcula promedios y simula resultados" />

      {!nums.length ? <Empty icon={ClipboardList} title="No hay materias cargadas todavía"><p>Importa tu plan de estudios desde <strong>Mi plan</strong> para comenzar a registrar notas.</p></Empty> : <>
        <div className="gn-banner">
          <div className="gn-banner-left">
            <div className="gn-banner-label">Promedio acumulado</div>
            <div className={'gn-banner-value ' + gClass(overall)}>{f2(overall)}</div>
            <div className="gn-banner-sub"><GIcon v={overall} />ponderado por créditos</div>
            {missing > 0 && <div className="gn-banner-warn"><TriangleAlert />{missing} semestre(s) completado(s) sin notas completas</div>}
          </div>
          <div className="gn-banner-bar-wrap">
            <div className="gn-banner-bar-labels"><span>0</span><span>1</span><span>2</span><span className="gn-min-mark">3 mín</span><span>4</span><span>5</span></div>
            <div className="gn-banner-track"><div className="gn-min-line" /><div className="gn-banner-fill" style={{ width: overall !== null ? (overall / 5) * 100 + '%' : 0, background: gColor(overall) }} /></div>
          </div>
        </div>
        {nums.map(n => {
          const s = plan[n], a = semAvg(plan, g, n), isOpen = openSem[n] ?? s.status === 'current';
          return (
            <div key={n} className={'gn-sem-block ' + s.status}>
              <div className={'gn-sem-header' + (s.status === 'current' ? ' gn-sem-header--current' : '')} onClick={() => setOpenSem({ ...openSem, [n]: !isOpen })}>
                <div className="gn-sem-left"><span className={'semester-status status-' + s.status}>{{ completed: 'Completado', current: 'Cursando', pending: 'Pendiente' }[s.status] || 'Pendiente'}</span><span className="gn-sem-title">Semestre {n}</span><span className="gn-sem-count">{s.subjects.length} materias</span></div>
                <div className="gn-sem-right"><span className={'gn-sem-avg ' + gClass(a)}>{a !== null ? 'Promedio ' + a.toFixed(2) : 'Sin notas'}</span><ChevronDown className={'gn-chevron' + (isOpen ? ' open' : '')} /></div>
              </div>
              {isOpen && <div className="gn-sem-body open"><div className="gn-cards-grid">
                {s.subjects.map(sub => {
                  const r = effEntry(plan, g, n, sub, mi);
                  if (r.merged) return <MergedCard key={sub.id} sub={sub} target={r.target} />;
                  return <Card key={sub.id} sem={n} sub={sub} e={r.entry} loc={r} from={r.from} isOpen={!!openCard[sub.id]} toggle={() => setOpenCard(o => ({ ...o, [sub.id]: !o[sub.id] }))} edit={edit} libCount={libCount} openLib={openLib} />;
                })}
              </div></div>}
            </div>
          );
        })}
      </>}
    </>
  );
}
