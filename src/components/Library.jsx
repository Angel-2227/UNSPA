import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { FolderOpen, HardDrive, RefreshCw, Unplug, ExternalLink, TriangleAlert, CloudUpload, DatabaseBackup } from 'lucide-react';
import { PageHeader, Seg, Empty, toast } from '../ui.jsx';
import { careerData, careerName } from '../lib/double';
import { hasClientId, isConnected, getSession, connectDrive, disconnectDrive, folderUrl, getAbout, tokenExpiresAt, autoConnect, renewToken, probeAutoReconnect, preloadGis, canAutoReconnect, autoReconnectState } from '../lib/drive';
import { loadConfig, saveAccount, resetConfig, ensureRoot, watchWorks, countsOf, sameCounts, syncCounts } from '../lib/library';
import LibraryBrowse from './LibraryBrowse.jsx';
import LibraryUpload from './LibraryUpload.jsx';
import LibraryRebuild from './LibraryRebuild.jsx';
import LibraryViewer, { ThumbPicker } from './LibraryViewer.jsx';
import { originals } from './LibraryBits.jsx';

const gb = n => (n / 1024 ** 3).toFixed(1);

// Mensaje legible para errores de Drive, Google o Firestore
const msgOf = e => {
  if (e?.code === 'permission-denied') return 'Firestore no deja guardar la biblioteca: falta la regla para users/{uid}/library (ver instrucciones).';
  return e?.message || 'Ocurrió un error inesperado.';
};

export default function Library({ root, user, jump }) {
  const uid = user.uid;
  const cfgRef = useRef(null);
  const [, bump] = useReducer(x => x + 1, 0);
  const [conn, setConn] = useState(() => (isConnected() ? { status: 'on', ...getSession() } : { status: 'off' }));
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [career, setCareer] = useState(jump?.career || 'main');
  const [rebuild, setRebuild] = useState(false);
  const [works, setWorks] = useState(null);
  const [viewer, setViewer] = useState(null);   // { ids, cur }
  const [upload, setUpload] = useState(null);   // { preset }
  const [thumbFor, setThumbFor] = useState(null);

  useEffect(() => { if (jump?.career) setCareer(jump.career); }, [jump?.k]); // eslint-disable-line
  const careers = root.doble ? ['main', 'second'] : ['main'];
  const act = careers.includes(career) ? career : 'main';
  const plan = useMemo(() => careerData(root, act).studyPlan || {}, [root, act]);
  const on = conn.status === 'on';
  const cfg = cfgRef.current;
  const knownEmail = cfg?.accountEmail || '';

  const prepareRoots = async c => { for (const k of careers) await ensureRoot(uid, c, root, k); bump(); };

  // Al abrir: configuración + trabajos en vivo (las miniaturas vienen de Firestore, no hace falta Drive para verlas)
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const c = await loadConfig(uid);
        if (!alive) return;
        cfgRef.current = c; bump();
        preloadGis();
        await probeAutoReconnect(); // ¿hay conexión guardada en el servidor? (antes de cualquier toque)
        if (!alive) return;
        // Reconexión automática: si ya había una conexión guardada, queda conectado sin tocar nada
        if (!isConnected()) { const s = await autoConnect(); if (!alive) return; if (s) setConn({ status: 'on', ...s, at: Date.now() }); else bump(); }
        if (isConnected()) await prepareRoots(c);
      } catch (e) { if (alive) setErr(msgOf(e)); }
    })();
    const stop = watchWorks(uid, l => alive && setWorks(l), e => { if (alive) { setWorks([]); setErr(msgOf(e)); } });
    return () => { alive = false; stop(); };
  }, [uid]); // eslint-disable-line

  // Siempre desde un toque del usuario (el selector de cuenta es un popup)
  const connect = async (choose = true) => {
    setBusy('connect'); setErr('');
    try {
      let c = cfgRef.current || await loadConfig(uid);
      const s = await connectDrive({ chooseAccount: choose, hint: c.accountEmail });
      if (c.accountEmail && s.email && c.accountEmail.toLowerCase() !== s.email.toLowerCase()) {
        const ok = confirm(`Tu biblioteca estaba en ${c.accountEmail}.\n\n¿Crear una nueva en ${s.email}? Las carpetas anteriores se quedan en la otra cuenta.`);
        if (!ok) { disconnectDrive(); setConn({ status: 'off' }); return false; }
        await resetConfig(uid, s.email);
        c = { roots: {}, folders: {}, accountEmail: s.email };
      } else if (!c.accountEmail && s.email) {
        await saveAccount(uid, s.email);
        c = { ...c, accountEmail: s.email };
      }
      cfgRef.current = c; setConn({ status: 'on', ...s, at: Date.now() });
      await prepareRoots(c);
      toast('Drive conectado');
      return true;
    } catch (e) { setErr(msgOf(e)); toast(msgOf(e), 'error'); return false; }
    finally { setBusy(''); }
  };
  const disconnect = () => { disconnectDrive(); setConn({ status: 'off' }); };

  // El token de Drive dura ~1 h: se renueva solo 2 min antes de vencer (servidor, sin popup). Solo si no se puede, pasa a «sesión vencida».
  useEffect(() => {
    if (conn.status !== 'on') return undefined;
    const left = tokenExpiresAt() - Date.now();
    const wait = left > 125000 ? left - 120000 : Math.max(1000, Math.min(20000, left - 5000));
    const t = setTimeout(async () => {
      const ok = await renewToken();
      setConn(c => (ok || isConnected() ? { ...c, at: Date.now() } : { ...c, status: 'off', expired: true }));
    }, wait);
    return () => clearTimeout(t);
  }, [conn]);
  // Al volver a la pestaña (o recuperar internet) tras dormir el equipo, los temporizadores se pausan: reconecta aquí
  const connRef = useRef(conn); connRef.current = conn;
  useEffect(() => {
    const back = async () => {
      if (document.visibilityState === 'hidden' || isConnected()) return;
      const c = connRef.current;
      if (c.status !== 'on' && !c.expired && !canAutoReconnect()) return;
      const s = await autoConnect();
      if (s) setConn(x => ({ ...x, ...s, status: 'on', expired: false, at: Date.now() }));
      else if (c.status === 'on') setConn(x => ({ ...x, status: 'off', expired: true }));
    };
    document.addEventListener('visibilitychange', back); addEventListener('online', back); addEventListener('focus', back);
    return () => { document.removeEventListener('visibilitychange', back); removeEventListener('online', back); removeEventListener('focus', back); };
  }, []);
  // Cuota de Drive al día después de subir o borrar
  const refreshQuota = () => { if (isConnected()) getAbout().then(a => setConn(c => (c.status === 'on' ? { ...c, quota: a.storageQuota || c.quota } : c))).catch(() => {}); };

  // Los contadores «N trabajos» de Malla y Notas se corrigen solos si no coinciden con los trabajos reales
  useEffect(() => {
    const c = cfgRef.current;
    if (!c || works === null) return;
    const real = countsOf(works);
    if (!sameCounts(c.counts, real)) { c.counts = real; syncCounts(uid, works).catch(() => {}); }
  }, [works, cfg]); // eslint-disable-line

  // Para el visor y el selector de miniatura: reconectar sin selector de cuenta; falla si es otra cuenta
  const reconnect = async () => {
    const c = cfgRef.current || await loadConfig(uid);
    const auto = await autoConnect(); // primero sin popup
    if (auto) { setConn({ status: 'on', ...auto, at: Date.now() }); return; }
    const s = await connectDrive({ chooseAccount: false, hint: c.accountEmail });
    if (c.accountEmail && s.email && c.accountEmail.toLowerCase() !== s.email.toLowerCase()) {
      disconnectDrive(); setConn({ status: 'off' });
      throw new Error(`Esta biblioteca está en ${c.accountEmail}. Conecta esa cuenta.`);
    }
    cfgRef.current = c; setConn({ status: 'on', ...s, at: Date.now() });
  };

  // El botón de subir también conecta si hace falta (todo dentro del mismo toque)
  const startUpload = async preset => {
    if (!isConnected()) {
      const auto = canAutoReconnect() ? await autoConnect() : null; // sin popup si hay conexión guardada
      if (auto) setConn({ status: 'on', ...auto, at: Date.now() });
      else if (!(await connect(!knownEmail))) return;
    }
    setUpload({ preset: preset || null });
  };

  const mine = useMemo(() => (works || []).filter(w => (w.career || 'main') === act), [works, act]);
  const openViewer = (list, i) => setViewer({ ids: list.map(w => w.id), cur: list[i].id });
  const vList = useMemo(() => (viewer ? viewer.ids.map(id => (works || []).find(w => w.id === id)).filter(Boolean) : []), [viewer, works]);
  const vIndex = viewer ? Math.max(0, vList.findIndex(w => w.id === viewer.cur)) : 0;
  useEffect(() => { if (viewer && works && !vList.length) setViewer(null); }, [viewer, works, vList.length]);
  const thumbWork = thumbFor && (works || []).find(w => w.id === thumbFor);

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

  const quota = conn.quota, rootId = cfg?.roots?.[act];
  const loading = !cfg || works === null;
  const firstTime = !loading && !on && !knownEmail && mine.length === 0;

  return (
    <>
      <PageHeader title="Biblioteca" subtitle="Tus trabajos de la carrera, guardados en tu Google Drive">
        {root.doble && <Seg value={act} onChange={setCareer} options={careers.map(k => ({ value: k, label: careerName(root, k) }))} />}
        {!firstTime && <button className="btn btn-primary" disabled={loading || busy === 'connect'} onClick={() => startUpload(null)}><CloudUpload /><span>Subir trabajo</span></button>}
      </PageHeader>

      {err && <div className="lib-alert" role="alert"><TriangleAlert /><span>{err}</span></div>}

      {firstTime ? (
        <section className="card lib-hello">
          <h2 className="card-title"><HardDrive />Conecta tu Google Drive</h2>
          <p className="lib-muted">Elige la cuenta de Google donde quieres guardar tus trabajos. La app crea sola la carpeta «Biblioteca» y solo puede ver lo que ella misma sube.</p>
          <button className="btn btn-primary" disabled={busy === 'connect'} onClick={() => connect(true)}><FolderOpen />{busy === 'connect' ? 'Conectando…' : 'Conectar Drive'}</button>
        </section>
      ) : !loading && (
        <>
          {on ? (
            <div className="lib-status">
              {conn.photo ? <img src={conn.photo} alt="" referrerPolicy="no-referrer" className="lib-avatar sm" /> : <span className="lib-avatar sm lib-avatar-fb">{(conn.email || '?')[0].toUpperCase()}</span>}
              <div className="lib-status-txt">
                <strong>{conn.email}</strong>
                {quota?.limit && <small>{gb(+quota.usage)} de {gb(+quota.limit)} GB usados (compartidos con Gmail y Fotos)</small>}
                {autoReconnectState() === 'on' && <small className="lib-auto">Reconexión automática activada</small>}
                {autoReconnectState() === 'ready' && <small className="lib-auto warn">Reconexión automática pendiente: toca «Cambiar cuenta», elige la misma cuenta y acepta el permiso una vez más.</small>}
              </div>
              <div className="lib-actions">
                {rootId && <a className="btn btn-secondary btn-sm" href={folderUrl(rootId)} target="_blank" rel="noreferrer"><ExternalLink />Abrir en Drive</a>}
                <button className="btn btn-secondary btn-sm" onClick={() => setRebuild(true)}><DatabaseBackup />Reconstruir desde Drive</button>
                <button className="btn btn-secondary btn-sm" disabled={busy === 'connect'} onClick={() => connect(true)}><RefreshCw />Cambiar cuenta</button>
                <button className="btn btn-secondary btn-sm" onClick={disconnect}><Unplug />Desconectar</button>
              </div>
            </div>
          ) : (
            <div className="lib-status off">
              <HardDrive />
              <div className="lib-status-txt">
                <strong>{conn.expired ? 'La sesión de Drive venció' : 'Drive desconectado'}</strong>
                <small>{conn.expired ? 'No se pudo renovar la sesión automáticamente. Toca «Reconectar» y sigues donde estabas.' : `Ves tus miniaturas sin conexión. Para subir o abrir originales, reconecta${knownEmail ? ` (${knownEmail})` : ''}.`}</small>
              </div>
              <div className="lib-actions">
                <button className="btn btn-primary btn-sm" disabled={busy === 'connect'} onClick={() => connect(!knownEmail)}>{busy === 'connect' ? 'Conectando…' : 'Reconectar'}</button>
                {knownEmail && <button className="btn btn-secondary btn-sm" disabled={busy === 'connect'} onClick={() => connect(true)}>Usar otra cuenta</button>}
              </div>
            </div>
          )}

          {on && works.length === 0 && (
            <div className="lib-callout">
              <DatabaseBackup />
              <div><strong>¿Ya tenías trabajos en Drive?</strong><small>Si tu biblioteca estaba aquí y se vació, puedes recuperarla leyendo las carpetas de Drive.</small></div>
              <button className="btn btn-secondary btn-sm" onClick={() => setRebuild(true)}>Buscar en Drive</button>
            </div>
          )}

          <LibraryBrowse works={mine} plan={plan} onOpen={openViewer} onUpload={startUpload} focus={jump} />
        </>
      )}

      {upload && cfg && (
        <LibraryUpload root={root} uid={uid} cfg={cfg} career={act} works={mine} accountEmail={knownEmail} preset={upload.preset} quota={conn.quota}
          onClose={() => { setUpload(null); refreshQuota(); }} onNeedThumb={id => setThumbFor(id)} />
      )}

      {viewer && vList.length > 0 && (
        <LibraryViewer works={vList} index={vIndex} onIndex={n => setViewer(v => ({ ...v, cur: vList[n].id }))} onClose={() => setViewer(null)}
          uid={uid} root={root} accountEmail={knownEmail} onReconnect={reconnect} blocked={!!upload || rebuild}
          onAdd={w => startUpload({ workId: w.id, sem: String(w.semester), subId: String(w.subjectId) })} />
      )}

      {rebuild && <LibraryRebuild uid={uid} root={root} works={works || []} accountEmail={knownEmail} onClose={() => setRebuild(false)} />}

      {thumbWork && (
        <ThumbPicker work={thumbWork} uid={uid} target={originals(thumbWork).find(f => !(thumbWork.files || []).some(x => x.role === 'preview' && x.forId === f.driveId)) || originals(thumbWork)[0]}
          onClose={() => setThumbFor(null)} ensure={async () => { if (!isConnected()) await reconnect(); }} />
      )}
    </>
  );
}
