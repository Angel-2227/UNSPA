import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { FolderOpen, HardDrive, RefreshCw, Unplug, ExternalLink, FolderPlus, TriangleAlert, CircleCheck } from 'lucide-react';
import { PageHeader, Seg, Empty, toast } from '../ui.jsx';
import { careerData, careerName } from '../lib/double';
import {
  hasClientId, isConnected, getSession, connectDrive, disconnectDrive, folderUrl
} from '../lib/drive';
import {
  loadConfig, saveAccount, resetConfig, ensureRoot, ensureWork, rootName, semFolderName
} from '../lib/library';

const gb = n => (n / 1024 ** 3).toFixed(1);

// Mensaje legible para errores de Drive, Google o Firestore
const msgOf = e => {
  if (e?.code === 'permission-denied') return 'Firestore no deja guardar la biblioteca: falta la regla para users/{uid}/library (ver instrucciones).';
  return e?.message || 'Ocurrió un error inesperado.';
};

export default function Library({ root, user }) {
  const uid = user.uid;
  const cfgRef = useRef(null);
  const [, bump] = useReducer(x => x + 1, 0);
  const [conn, setConn] = useState(() => (isConnected() ? { status: 'on', ...getSession() } : { status: 'off' }));
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [career, setCareer] = useState('main');
  const [pick, setPick] = useState('');
  const [title, setTitle] = useState('');
  const [made, setMade] = useState(null);

  const careers = root.doble ? ['main', 'second'] : ['main'];
  const act = careers.includes(career) ? career : 'main';
  const plan = useMemo(() => careerData(root, act).studyPlan || {}, [root, act]);
  const sems = Object.keys(plan).filter(n => plan[n].subjects?.length).sort((a, b) => a - b);
  const on = conn.status === 'on';
  const cfg = cfgRef.current;

  // Verifica / crea las carpetas raíz (de todas las carreras)
  const prepareRoots = async c => {
    for (const k of careers) await ensureRoot(uid, c, root, k);
    bump();
  };

  // Al abrir: leer la configuración; si ya hay sesión de Drive en memoria, comprobar las raíces
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const c = await loadConfig(uid);
        if (!alive) return;
        cfgRef.current = c; bump();
        if (isConnected()) await prepareRoots(c);
      } catch (e) { if (alive) setErr(msgOf(e)); }
    })();
    return () => { alive = false; };
  }, [uid]); // eslint-disable-line

  // Siempre desde un toque del usuario (el selector de cuenta es un popup)
  const connect = async (choose = true) => {
    setBusy('connect'); setErr('');
    try {
      const s = await connectDrive({ chooseAccount: choose });
      let c = cfgRef.current || await loadConfig(uid);
      if (c.accountEmail && s.email && c.accountEmail.toLowerCase() !== s.email.toLowerCase()) {
        const ok = confirm(`Tu biblioteca estaba en ${c.accountEmail}.\n\n¿Crear una nueva en ${s.email}? Las carpetas anteriores se quedan en la otra cuenta.`);
        if (!ok) { disconnectDrive(); setConn({ status: 'off' }); return; }
        await resetConfig(uid, s.email);
        c = { roots: {}, folders: {}, accountEmail: s.email };
      } else if (!c.accountEmail && s.email) {
        await saveAccount(uid, s.email);
        c = { ...c, accountEmail: s.email };
      }
      cfgRef.current = c; setConn({ status: 'on', ...s });
      await prepareRoots(c);
      toast('Drive conectado');
    } catch (e) { setErr(msgOf(e)); toast(msgOf(e), 'error'); }
    finally { setBusy(''); }
  };

  const disconnect = () => { disconnectDrive(); setConn({ status: 'off' }); setMade(null); };

  const createTest = async () => {
    const [sem, subId] = pick.split('|');
    const subject = plan[sem]?.subjects.find(x => String(x.id) === subId);
    if (!subject || !title.trim()) return;
    setBusy('test'); setErr(''); setMade(null);
    try {
      const r = await ensureWork(uid, cfgRef.current, root, act, sem, subject, title);
      setMade({ ...r, sem, subjectName: subject.name }); bump();
      toast('Carpetas listas en Drive');
    } catch (e) { setErr(msgOf(e)); toast(msgOf(e), 'error'); }
    finally { setBusy(''); }
  };

  if (!hasClientId()) {
    return (
      <>
        <PageHeader title="Biblioteca" subtitle="Tus trabajos de la carrera, guardados en tu Google Drive" />
        <Empty icon={TriangleAlert} title="Falta el Client ID de Google">
          <p>Crea el Client ID de OAuth en Google Cloud y pégalo en <code>src/lib/drive.js</code> (constante <code>CLIENT_ID</code>) o como variable <code>VITE_GOOGLE_CLIENT_ID</code> en Cloudflare Pages.</p>
        </Empty>
      </>
    );
  }

  const quota = conn.quota;
  return (
    <>
      <PageHeader title="Biblioteca" subtitle="Tus trabajos de la carrera, guardados en tu Google Drive">
        {root.doble && <Seg value={act} onChange={setCareer} options={careers.map(k => ({ value: k, label: careerName(root, k) }))} />}
      </PageHeader>

      {err && <div className="lib-alert" role="alert"><TriangleAlert /><span>{err}</span></div>}

      {/* ── Conexión ── */}
      <section className="card">
        <h2 className="card-title"><HardDrive />Conexión con Google Drive</h2>
        {!on ? (
          <div className="lib-connect">
            <p className="lib-muted">Elige la cuenta de Google donde quieres guardar tus trabajos. La app solo puede ver las carpetas y archivos que ella misma crea.</p>
            <button className="btn btn-primary" disabled={busy === 'connect'} onClick={() => connect(true)}>
              <FolderOpen />{busy === 'connect' ? 'Conectando…' : 'Conectar Drive'}
            </button>
          </div>
        ) : (
          <div className="lib-account">
            <div className="lib-account-info">
              {conn.photo ? <img src={conn.photo} alt="" referrerPolicy="no-referrer" className="lib-avatar" /> : <span className="lib-avatar lib-avatar-fb">{(conn.email || '?')[0].toUpperCase()}</span>}
              <div>
                <strong>{conn.name || conn.email}</strong>
                <small>{conn.email}</small>
                {quota?.limit && <small>{gb(+quota.usage)} GB de {gb(+quota.limit)} GB usados (compartidos con Gmail y Fotos)</small>}
              </div>
            </div>
            <div className="lib-actions">
              <button className="btn btn-secondary btn-sm" disabled={busy === 'connect'} onClick={() => connect(true)}><RefreshCw />Cambiar de cuenta</button>
              <button className="btn btn-secondary btn-sm" onClick={disconnect}><Unplug />Desconectar</button>
            </div>
          </div>
        )}
        <p className="lib-note">La sesión de Drive dura cerca de 1 hora. Si se vence, la app te pedirá tocar «Conectar Drive» de nuevo.</p>
      </section>

      {/* ── Carpeta raíz ── */}
      {on && (
        <section className="card">
          <h2 className="card-title"><FolderOpen />Carpeta raíz</h2>
          <ul className="lib-roots">
            {careers.map(k => {
              const id = cfg?.roots?.[k];
              return (
                <li key={k}>
                  <div><strong>{rootName(root, k)}</strong><small>{careerName(root, k)}</small></div>
                  {id
                    ? <a className="btn btn-secondary btn-sm" href={folderUrl(id)} target="_blank" rel="noreferrer"><ExternalLink />Abrir en Drive</a>
                    : <span className="lib-muted">Creando…</span>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* ── Prueba de estructura (etapa 1) ── */}
      {on && (
        <section className="card">
          <h2 className="card-title"><FolderPlus />Probar la estructura de carpetas</h2>
          <p className="lib-muted">Crea en Drive el camino completo para un trabajo de prueba: semestre → materia → trabajo → <em>original</em> y <em>preview</em>. Si repites el mismo título, reutiliza las carpetas (no duplica). En la etapa 2 esto pasa solo al subir un archivo.</p>
          {sems.length === 0 ? (
            <Empty compact title="Aún no hay materias en el plan">Carga tu plan en «Mi plan» para poder elegir materia.</Empty>
          ) : (
            <div className="lib-form">
              <div className="form-group">
                <label className="form-label">Materia</label>
                <select className="form-control" value={pick} onChange={e => setPick(e.target.value)}>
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
                <input className="form-control" placeholder="ej: Ejercicio estético 2 – Cartografía" value={title} onChange={e => setTitle(e.target.value)} />
              </div>
              <button className="btn btn-primary" disabled={!pick || !title.trim() || busy === 'test'} onClick={createTest}>
                <FolderPlus />{busy === 'test' ? 'Creando…' : 'Crear carpetas'}
              </button>
            </div>
          )}

          {made && (
            <ol className="lib-tree">
              <li><CircleCheck /><a href={folderUrl(made.rootId)} target="_blank" rel="noreferrer">{rootName(root, act)}</a></li>
              <li style={{ '--d': 1 }}><CircleCheck /><a href={folderUrl(made.semesterId)} target="_blank" rel="noreferrer">{semFolderName(made.sem)}</a></li>
              <li style={{ '--d': 2 }}><CircleCheck /><a href={folderUrl(made.subjectId)} target="_blank" rel="noreferrer">{made.subjectName}</a></li>
              <li style={{ '--d': 3 }}><CircleCheck /><a href={folderUrl(made.workId)} target="_blank" rel="noreferrer">{made.workName}</a></li>
              <li style={{ '--d': 4 }}><CircleCheck /><a href={folderUrl(made.originalId)} target="_blank" rel="noreferrer">original</a><span className="lib-sep">·</span><a href={folderUrl(made.previewId)} target="_blank" rel="noreferrer">preview</a></li>
            </ol>
          )}
        </section>
      )}
    </>
  );
}
