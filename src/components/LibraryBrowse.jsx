import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Search, X, ChevronRight, CloudUpload, FolderOpen } from 'lucide-react';
import { Empty } from '../ui.jsx';
import { norm } from '../lib/plan';
import { KIND_LABEL } from '../lib/previews';
import { WorkCard, kindsOf, originals } from './LibraryBits.jsx';

const byDate = (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0);

// Navegación: línea de carrera (semestres) → materias → trabajos. Con búsqueda o filtros activos muestra resultados de toda la carrera.
const PAGE = 48; // trabajos que se dibujan por tanda (rendimiento con bibliotecas grandes)

export default function LibraryBrowse({ works, plan, onOpen, onUpload, focus }) {
  const [q, setQ] = useState(''), [kind, setKind] = useState(''), [tag, setTag] = useState('');
  const [semF, setSemF] = useState(''), [subF, setSubF] = useState('');
  const [semSel, setSemSel] = useState(null), [subSel, setSubSel] = useState(null);
  const [limit, setLimit] = useState(PAGE);

  // «N trabajos» desde Malla o Notas: abre directo la galería de esa materia
  useEffect(() => {
    if (!focus) return;
    setQ(''); setKind(''); setTag(''); setSemF(''); setSubF('');
    setSemSel(String(focus.sem)); setSubSel(String(focus.subId));
  }, [focus?.k]); // eslint-disable-line

  // Semestres: los del plan + los que solo existen en los trabajos (por si el plan cambió)
  const sems = useMemo(() => {
    const s = new Set(Object.keys(plan).filter(n => plan[n].subjects?.length));
    works.forEach(w => s.add(String(w.semester)));
    return [...s].sort((a, b) => a - b);
  }, [plan, works]);
  const bySem = useMemo(() => { const m = {}; works.forEach(w => (m[String(w.semester)] ||= []).push(w)); Object.values(m).forEach(l => l.sort(byDate)); return m; }, [works]);
  const subjectsOf = sem => {
    const list = (plan[sem]?.subjects || []).map(s => ({ id: String(s.id), name: s.name }));
    (bySem[sem] || []).forEach(w => { if (!list.some(s => s.id === String(w.subjectId))) list.push({ id: String(w.subjectId), name: w.subjectName }); });
    return list;
  };

  const curSem = sems.includes(String(semSel)) ? String(semSel) : ([...sems].reverse().find(n => bySem[n]?.length) || sems[0]);
  const allKinds = useMemo(() => [...new Set(works.flatMap(kindsOf))], [works]);
  const allTags = useMemo(() => [...new Set(works.flatMap(w => w.tags || []))].sort(), [works]);
  const subOptions = semF ? subjectsOf(semF) : sems.flatMap(subjectsOf);

  const active = !!(q || kind || tag || semF || subF);
  const nq = norm(useDeferredValue(q));
  // Texto de búsqueda de cada trabajo, calculado una sola vez por cambio de datos (no en cada tecla)
  const hay = useMemo(() => new Map(works.map(w => [w.id, norm([w.title, w.subjectName, ...(w.tags || []), ...originals(w).map(f => f.name), ...(w.links || []).map(l => `${l.title} ${l.url}`)].join(' '))])), [works]);
  const results = useMemo(() => works.filter(w =>
    (!semF || String(w.semester) === semF) && (!subF || String(w.subjectId) === subF) &&
    (!kind || kindsOf(w).includes(kind)) && (!tag || (w.tags || []).includes(tag)) &&
    (!nq || hay.get(w.id).includes(nq))
  ).sort(byDate), [works, hay, semF, subF, kind, tag, nq]);
  useEffect(() => setLimit(PAGE), [q, kind, tag, semF, subF, subSel, semSel]);
  const clear = () => { setQ(''); setKind(''); setTag(''); setSemF(''); setSubF(''); };
  const More = ({ total }) => total > limit ? <div className="lib-more"><button className="btn btn-secondary" onClick={() => setLimit(l => l + PAGE)}>Ver más ({total - limit} restantes)</button></div> : null;

  const subjects = curSem ? subjectsOf(curSem) : [];
  const curSub = subSel && subjects.find(s => s.id === subSel);
  const subWorks = curSub ? (bySem[curSem] || []).filter(w => String(w.subjectId) === curSub.id) : [];
  const preset = curSub ? { sem: curSem, subId: curSub.id } : null;

  const open = (list, w) => onOpen(list, list.indexOf(w));

  return (
    <>
      <div className="lib-tools">
        <label className="lib-search">
          <Search />
          <input type="search" placeholder="Buscar por título, materia, etiqueta o archivo" value={q} onChange={e => setQ(e.target.value)} />
        </label>
        <select className="select-sm" value={semF} onChange={e => { setSemF(e.target.value); setSubF(''); }} aria-label="Semestre">
          <option value="">Todos los semestres</option>
          {sems.map(n => <option key={n} value={n}>Semestre {n}</option>)}
        </select>
        <select className="select-sm" value={subF} onChange={e => setSubF(e.target.value)} aria-label="Materia">
          <option value="">Todas las materias</option>
          {subOptions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {allTags.length > 0 && (
          <select className="select-sm" value={tag} onChange={e => setTag(e.target.value)} aria-label="Etiqueta">
            <option value="">Todas las etiquetas</option>
            {allTags.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        )}
      </div>
      {allKinds.length > 1 && (
        <div className="lib-chips" role="group" aria-label="Tipo de archivo">
          {allKinds.map(k => <button key={k} className={'lib-chip' + (kind === k ? ' on' : '')} aria-pressed={kind === k} onClick={() => setKind(kind === k ? '' : k)}>{KIND_LABEL[k]}</button>)}
        </div>
      )}

      {active ? (
        <section>
          <div className="lib-sec-head">
            <h2>{results.length} {results.length === 1 ? 'resultado' : 'resultados'}</h2>
            <button className="btn btn-secondary btn-sm" onClick={clear}><X />Limpiar filtros</button>
          </div>
          {results.length
            ? <><div className="lib-grid">{results.slice(0, limit).map(w => <WorkCard key={w.id} w={w} showSubject onOpen={() => open(results, w)} />)}</div><More total={results.length} /></>
            : <Empty compact title="Nada coincide">Prueba con otra palabra o quita algún filtro.</Empty>}
        </section>
      ) : (
        <>
          {/* ── Línea de carrera ── */}
          <div className="lib-line" role="tablist" aria-label="Semestres">
            {sems.map(n => {
              const l = bySem[n] || [], covers = l.filter(w => w.thumb).slice(0, 3);
              return (
                <button key={n} role="tab" aria-selected={n === curSem} className={'lib-sem' + (n === curSem ? ' on' : '') + (l.length ? '' : ' empty')} onClick={() => { setSemSel(n); setSubSel(null); }}>
                  <span className="lib-sem-n">{n}</span>
                  <span className="lib-sem-stack" aria-hidden="true">{covers.map((w, i) => <img key={w.id} src={w.thumb} alt="" style={{ '--i': i }} />)}</span>
                  <small>{l.length ? `${l.length} ${l.length === 1 ? 'trabajo' : 'trabajos'}` : 'Vacío'}</small>
                </button>
              );
            })}
          </div>

          {sems.length === 0 && <Empty icon={FolderOpen} title="Aún no hay materias">Carga tu plan en «Mi plan» para empezar a guardar trabajos por materia.</Empty>}

          {/* ── Materias del semestre ── */}
          {curSem && !curSub && (
            <section>
              <div className="lib-sec-head"><h2>Semestre {curSem}</h2></div>
              <div className="lib-subjects">
                {subjects.map(s => {
                  const l = (bySem[curSem] || []).filter(w => String(w.subjectId) === s.id), cover = l.find(w => w.thumb);
                  return (
                    <button key={s.id} className={'lib-subject' + (l.length ? '' : ' empty')} onClick={() => setSubSel(s.id)}>
                      <span className="lib-subject-cover">{cover ? <img src={cover.thumb} alt="" loading="lazy" decoding="async" /> : <FolderOpen />}</span>
                      <span className="lib-subject-txt"><strong>{s.name}</strong><small>{l.length ? `${l.length} ${l.length === 1 ? 'trabajo' : 'trabajos'}` : 'Sin trabajos'}</small></span>
                      <ChevronRight />
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* ── Galería de la materia ── */}
          {curSub && (
            <section>
              <nav className="lib-crumbs" aria-label="Ubicación">
                <button onClick={() => setSubSel(null)}>Semestre {curSem}</button><ChevronRight /><span>{curSub.name}</span>
              </nav>
              <div className="lib-sec-head">
                <h2>{curSub.name}</h2>
                <button className="btn btn-primary btn-sm" onClick={() => onUpload(preset)}><CloudUpload />Subir a esta materia</button>
              </div>
              {subWorks.length
                ? <><div className="lib-grid">{subWorks.slice(0, limit).map(w => <WorkCard key={w.id} w={w} onOpen={() => open(subWorks, w)} />)}</div><More total={subWorks.length} /></>
                : <Empty compact icon={CloudUpload} title="Esta materia aún no tiene trabajos">Sube el primero con el botón de arriba.</Empty>}
            </section>
          )}
        </>
      )}
    </>
  );
}
