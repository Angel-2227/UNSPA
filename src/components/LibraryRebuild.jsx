import { useRef, useState } from 'react';
import { DatabaseBackup, CircleCheck, TriangleAlert } from 'lucide-react';
import Modal from './Modal.jsx';
import { toast } from '../ui.jsx';
import { ensureToken, isConnected } from '../lib/drive';
import { rebuildIndex } from '../lib/libraryRebuild';

// Ventana para reconstruir el índice de la Biblioteca leyendo las carpetas de Drive
export default function LibraryRebuild({ uid, root, works, accountEmail, onClose }) {
  const [state, setState] = useState('idle');   // idle | running | done | error
  const [prog, setProg] = useState({ phase: '', pct: 0 });
  const [res, setRes] = useState(null), [err, setErr] = useState('');
  const ctl = useRef(null);

  const start = async () => {
    setErr('');
    try { if (!isConnected()) await ensureToken(accountEmail); } catch (e) { setErr(e.message); return; } // dentro del toque: puede abrir el popup de Google
    setState('running'); ctl.current = new AbortController();
    try {
      const r = await rebuildIndex({ uid, root, works, signal: ctl.current.signal, onProgress: setProg });
      setRes(r); setState('done'); toast('Biblioteca reconstruida');
    } catch (e) {
      if (e?.reason === 'aborted') { setState('idle'); return; }
      setErr(e?.code === 'permission-denied' ? 'Firestore no deja guardar: falta la regla de users/{uid}/library.' : (e?.message || 'No se pudo reconstruir.')); setState('error');
    }
  };
  const close = () => { if (state !== 'running' || confirm('La reconstrucción sigue en curso. ¿Cancelarla?')) { ctl.current?.abort(); onClose(); } };

  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  return (
    <Modal title="Reconstruir desde Drive" subtitle="Vuelve a armar el índice leyendo tus carpetas" onClose={close} wide={560} z={1000}>
      <div className="lib-up">
        {state === 'idle' || state === 'error' ? (
          <>
            <p className="lib-muted">La app lee las carpetas y archivos que ella misma creó en tu Drive y recupera los trabajos que falten en la biblioteca: materia, título, etiquetas, corte y archivos. Los trabajos que ya están bien no se tocan.</p>
            <p className="lib-hint">Lo que solo se guarda en UNSPA no vuelve: los comentarios y las miniaturas elegidas a mano. Las miniaturas automáticas se generan otra vez.</p>
            {err && <div className="lib-alert" role="alert"><TriangleAlert /><span>{err}</span></div>}
            <div className="lib-up-actions"><button className="btn btn-primary" onClick={start}><DatabaseBackup />{state === 'error' ? 'Reintentar' : 'Buscar en Drive'}</button></div>
          </>
        ) : state === 'running' ? (
          <>
            <p className="lib-muted">{prog.phase || 'Preparando…'}</p>
            <div className="lib-bar big"><i style={{ width: `${Math.round(prog.pct * 100)}%` }} /></div>
            <div className="lib-up-actions"><button className="btn btn-secondary" onClick={() => ctl.current?.abort()}>Cancelar</button></div>
          </>
        ) : (
          <>
            <div className="lib-callout"><CircleCheck /><div><strong>Listo</strong>
              <small>
                {res.restoredWorks ? `${plural(res.restoredWorks, 'trabajo recuperado', 'trabajos recuperados')}. ` : 'No faltaba ningún trabajo. '}
                {res.addedFiles ? `${plural(res.addedFiles, 'archivo agregado', 'archivos agregados')} al índice. ` : ''}
                {res.removedFiles ? `${plural(res.removedFiles, 'archivo ya no existía', 'archivos ya no existían')} en Drive y se quitó del índice. ` : ''}
                {res.thumbs ? `${plural(res.thumbs, 'miniatura generada', 'miniaturas generadas')}. ` : ''}
                {res.noThumb ? `${plural(res.noThumb, 'trabajo quedó', 'trabajos quedaron')} sin miniatura: elígela desde el visor. ` : ''}
                {res.orphanWorks ? `${plural(res.orphanWorks, 'trabajo del índice no tiene', 'trabajos del índice no tienen')} carpeta en Drive (se dejaron como están).` : ''}
              </small></div></div>
            <div className="lib-up-actions"><button className="btn btn-primary" onClick={onClose}>Cerrar</button></div>
          </>
        )}
      </div>
    </Modal>
  );
}
