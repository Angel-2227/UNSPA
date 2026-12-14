import { useMemo, useState } from 'react';
import { Pencil, Trash2, Send, Check, X, GraduationCap } from 'lucide-react';
import { toast } from '../ui.jsx';
import { gradeOf, addComment, editComment, deleteComment } from '../lib/library';

// Colores claros: el visor siempre es oscuro
const gTone = g => (g == null ? '' : g >= 4.5 ? 'g5' : g >= 4 ? 'g4' : g >= 3.5 ? 'g3' : g >= 3 ? 'g2' : 'g1');
const f2 = v => (v == null ? '—' : v.toFixed(2));

// ── Nota del trabajo, leída en vivo de las notas de UNSPA (nunca se copia) ──
export function GradePanel({ root, work }) {
  const g = useMemo(() => gradeOf(root, work), [root, work.career, work.subjectId, work.componentId, work.componentName, work.subjectName]);
  let body;
  if (g.state === 'missing') {
    body = <p className="lib-g-note">La materia «{g.name}» ya no está en tu plan. El trabajo se conserva con el nombre guardado{work.componentName ? ` (corte «${work.componentName}»)` : ''}.</p>;
  } else if (g.state === 'pf') {
    body = (
      <div className="lib-g-row">
        <span className={'lib-g-pf ' + (g.status || '')}>{g.status === 'approved' ? 'Aprobada' : g.status === 'failed' ? 'Reprobada' : 'Sin registrar'}</span>
        <small>Materia de solo aprobado/reprobado</small>
      </div>
    );
  } else if (g.state === 'component') {
    body = (
      <>
        <div className="lib-g-row">
          <span className={'lib-g-val ' + gTone(g.grade)}>{f2(g.grade)}</span>
          <div className="lib-g-meta"><strong>{g.corte}</strong><small>Peso {g.weight}%{g.contrib != null ? ` · Aporte ${g.contrib.toFixed(3)}` : ' · Aún sin nota'}</small></div>
        </div>
        <small className="lib-g-sub">Promedio de la materia{g.partial ? ' (parcial)' : ''}: <b className={gTone(g.avg)}>{f2(g.avg)}</b></small>
      </>
    );
  } else {
    body = (
      <>
        {g.state === 'component_gone' && <p className="lib-g-note">El corte «{g.savedName}» ya no existe en tus notas; se muestra el promedio de la materia.</p>}
        <div className="lib-g-row">
          <span className={'lib-g-val ' + gTone(g.avg)}>{f2(g.avg)}</span>
          <div className="lib-g-meta"><strong>Promedio de la materia</strong><small>{g.avg == null ? 'Sin notas registradas' : g.partial ? 'Parcial: faltan cortes por calificar' : 'Todos los cortes calificados'}</small></div>
        </div>
      </>
    );
  }
  return (
    <div className="lib-v-sec">
      <h4 className="lib-v-h"><GraduationCap />Nota</h4>
      {body}
    </div>
  );
}

// ── Comentarios del trabajo ──
const fmt = at => new Date(at).toLocaleString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export function Comments({ work, uid }) {
  const list = useMemo(() => [...(work.comments || [])].sort((a, b) => a.at - b.at), [work.comments]);
  const [text, setText] = useState(''), [edit, setEdit] = useState(null), [busy, setBusy] = useState(false);

  const run = async fn => { setBusy(true); try { await fn(); } catch (e) { toast(e?.code === 'permission-denied' ? 'Firestore no deja guardar: falta la regla de users/{uid}/library.' : (e?.message || 'No se pudo guardar el comentario.'), 'error'); } finally { setBusy(false); } };
  const send = () => text.trim() && run(async () => { await addComment(uid, work, text); setText(''); });
  const saveEdit = () => run(async () => { await editComment(uid, work, edit.id, edit.text); setEdit(null); });
  const remove = c => confirm('¿Borrar este comentario?') && run(() => deleteComment(uid, work, c.id));
  const onKey = (e, fn) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); fn(); } };

  return (
    <div className="lib-v-sec">
      <h4 className="lib-v-h">Comentarios{list.length ? ` (${list.length})` : ''}</h4>
      {list.length === 0 && <p className="lib-g-note">Aún no hay comentarios. Anota correcciones, ideas o lo que dijo el profesor.</p>}
      <ul className="lib-cmts">
        {list.map(c => (
          <li key={c.id} className="lib-cmt">
            {edit?.id === c.id ? (
              <>
                <textarea className="lib-cmt-in" rows={3} maxLength={1500} value={edit.text} autoFocus onChange={e => setEdit({ ...edit, text: e.target.value })} onKeyDown={e => onKey(e, saveEdit)} />
                <div className="lib-cmt-act">
                  <button className="btn btn-primary btn-sm" disabled={busy || !edit.text.trim()} onClick={saveEdit}><Check />Guardar</button>
                  <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setEdit(null)}><X />Cancelar</button>
                </div>
              </>
            ) : (
              <>
                <p>{c.text}</p>
                <div className="lib-cmt-foot">
                  <small>{fmt(c.at)}{c.edited ? ' · editado' : ''}</small>
                  <span>
                    <button aria-label="Editar comentario" disabled={busy} onClick={() => setEdit({ id: c.id, text: c.text })}><Pencil /></button>
                    <button aria-label="Borrar comentario" disabled={busy} onClick={() => remove(c)}><Trash2 /></button>
                  </span>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="lib-cmt-new">
        <textarea className="lib-cmt-in" rows={2} maxLength={1500} placeholder="Escribe un comentario…" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => onKey(e, send)} />
        <button className="btn btn-primary btn-sm" disabled={busy || !text.trim()} onClick={send} aria-label="Agregar comentario"><Send />Comentar</button>
      </div>
    </div>
  );
}
