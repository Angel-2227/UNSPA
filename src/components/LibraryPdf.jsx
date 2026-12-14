import { useEffect, useRef, useState } from 'react';
import { RefreshCw, TriangleAlert, ChevronLeft, ChevronRight, PanelLeft } from 'lucide-react';
import { downloadBlob, isAuthError } from '../lib/drive';
import ZoomPane from './LibraryZoom.jsx';

// pdf.js se carga solo cuando se abre un PDF
let lib = null;
async function pdfjs() {
  if (!lib) {
    const mod = await import('pdfjs-dist/build/pdf'); lib = mod.getDocument ? mod : mod.default;
    lib.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.js?url')).default;
  }
  return lib;
}
const MAX_PIXELS = 16e6; // límite de píxeles por página (evita que el celular se quede sin memoria)
const PAD = 8;           // margen alrededor de la página ajustada

// Una página ajustada al panel (se ve ENTERA). Al acercar con la rueda se vuelve a dibujar con más detalle, así no se pixela.
function PageCanvas({ doc, n, w, h, scale, size }) {
  const cv = useRef(null), [busy, setBusy] = useState(true);
  // Resolución pedida: sube en pasos mientras haces zoom; se espera un instante para no redibujar en cada giro de la rueda
  const [rs, setRs] = useState(1);
  useEffect(() => {
    const want = Math.min(6, Math.max(1, Math.ceil(scale * 2) / 2));
    if (want === rs) return undefined;
    const id = setTimeout(() => setRs(want), want < rs ? 400 : 180);
    return () => clearTimeout(id);
  }, [scale, rs]);

  const [pw, ph] = size || [1, 1.414];
  const k = Math.max(0.05, Math.min((w - PAD * 2) / pw, (h - PAD * 2) / ph));
  const cssW = Math.round(pw * k), cssH = Math.round(ph * k);

  useEffect(() => {
    let dead = false, task = null;
    setBusy(true);
    (async () => {
      const page = await doc.getPage(n);
      if (dead) return;
      const v1 = page.getViewport({ scale: 1 });
      const fitK = Math.max(0.05, Math.min((w - PAD * 2) / v1.width, (h - PAD * 2) / v1.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      let vp = page.getViewport({ scale: fitK * dpr * rs });
      if (vp.width * vp.height > MAX_PIXELS) vp = page.getViewport({ scale: fitK * dpr * rs * Math.sqrt(MAX_PIXELS / (vp.width * vp.height)) });
      const off = document.createElement('canvas'); off.width = Math.ceil(vp.width); off.height = Math.ceil(vp.height);
      const g = off.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, off.width, off.height);
      task = page.render({ canvasContext: g, viewport: vp });
      await task.promise;
      if (dead) return;
      const c = cv.current; if (!c) return;
      c.width = off.width; c.height = off.height; c.getContext('2d').drawImage(off, 0, 0); // se cambia de golpe: sin parpadeo
      setBusy(false);
    })().catch(() => { if (!dead) setBusy(false); });
    return () => { dead = true; task?.cancel?.(); };
  }, [doc, n, Math.round(w), Math.round(h), rs]); // eslint-disable-line

  return (
    <div className="lib-pdf-page" style={{ width: cssW, height: cssH }}>
      <canvas ref={cv} style={{ width: '100%', height: '100%' }} />
      {busy && <RefreshCw className="spin lib-pdf-busy" />}
    </div>
  );
}

// Miniatura de una página (se dibuja solo cuando entra en la barra visible)
function Thumb({ doc, n, on, ratio, rail, onPick }) {
  const host = useRef(null), cv = useRef(null), done = useRef(false);
  const [vis, setVis] = useState(n <= 6), [own, setOwn] = useState(0);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVis(true), { root: rail.current, rootMargin: '300px 0px' });
    io.observe(host.current); return () => io.disconnect();
  }, [rail]);
  useEffect(() => {
    if (!vis || done.current) return undefined;
    let dead = false;
    (async () => {
      const page = await doc.getPage(n), v1 = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: (96 * Math.min(window.devicePixelRatio || 1, 2)) / v1.width });
      const c = cv.current; if (!c || dead) return;
      setOwn(v1.height / v1.width); // cada página con su propia proporción (hay PDF con páginas horizontales)
      c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: g, viewport: vp }).promise;
      done.current = true;
    })().catch(() => {});
    return () => { dead = true; };
  }, [vis, doc, n]);
  useEffect(() => { if (on) host.current?.scrollIntoView({ block: 'nearest' }); }, [on]);
  return (
    <button ref={host} className={'lib-pdf-thumb' + (on ? ' on' : '')} onClick={() => onPick(n)} aria-label={`Página ${n}`} aria-current={on ? 'page' : undefined}>
      <span className="lib-pdf-thumb-img" style={{ aspectRatio: `1 / ${own || ratio}` }}><canvas ref={cv} /></span>
      <small>{n}</small>
    </button>
  );
}

// Visor de PDF: una página a la vez, ajustada a la pantalla, con todas las páginas a un toque (barra lateral, botones y teclado)
export default function PdfPages({ id, nonce, onFallback, onRetry }) {
  const [st, setSt] = useState({ doc: null, err: null, size: null });
  const [page, setPage] = useState(1), [scale, setScale] = useState(1), [typed, setTyped] = useState('1');
  const [rail, setRail] = useState(() => window.innerWidth > 1180);
  const railRef = useRef(null);

  useEffect(() => {
    let dead = false, d = null; setSt({ doc: null, err: null, size: null }); setPage(1); setTyped('1');
    (async () => {
      const [blob, P] = await Promise.all([downloadBlob(id), pdfjs()]);
      d = await P.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
      const p1 = await d.getPage(1), v = p1.getViewport({ scale: 1 });
      if (dead) { d.destroy?.(); return; }
      setSt({ doc: d, err: null, size: [v.width, v.height] });
    })().catch(err => { if (!dead) setSt({ doc: null, err, size: null }); });
    return () => { dead = true; d?.destroy?.(); };
  }, [id, nonce]);

  const total = st.doc?.numPages || 0;
  const go = n => { if (!total) return; const v = Math.min(total, Math.max(1, Math.round(+n) || 1)); setPage(v); setTyped(String(v)); };

  // Tamaño de la página actual (las páginas de un PDF pueden diferir): se pide al cambiar de página
  const [pageSize, setPageSize] = useState(null);
  useEffect(() => {
    if (!st.doc) return undefined; let dead = false;
    st.doc.getPage(page).then(p => { const v = p.getViewport({ scale: 1 }); if (!dead) setPageSize([v.width, v.height]); }).catch(() => {});
    return () => { dead = true; };
  }, [st.doc, page]);

  // Teclado: RePág / AvPág / Inicio / Fin (y ↑ ↓ cuando la página está ajustada)
  useEffect(() => {
    if (!total) return undefined;
    const k = e => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return;
      const fitted = scale <= 1.001;
      if (e.key === 'PageDown' || (fitted && e.key === 'ArrowDown')) { e.preventDefault(); go(page + 1); }
      else if (e.key === 'PageUp' || (fitted && e.key === 'ArrowUp')) { e.preventDefault(); go(page - 1); }
      else if (e.key === 'Home') { e.preventDefault(); go(1); }
      else if (e.key === 'End') { e.preventDefault(); go(total); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [total, page, scale]); // eslint-disable-line

  if (st.err) {
    const auth = isAuthError(st.err);
    return (
      <div className="lib-v-msg"><TriangleAlert /><p>{auth ? 'Conecta Drive para ver este PDF.' : st.err.message || 'No se pudo abrir el PDF.'}</p>
        <button className="btn btn-primary btn-sm" onClick={onRetry}>{auth ? 'Conectar Drive' : 'Reintentar'}</button>
        {!auth && <button className="btn btn-secondary btn-sm" onClick={onFallback}>Ver con el visor de Drive</button>}</div>
    );
  }
  if (!st.doc) return <div className="lib-v-msg"><RefreshCw className="spin" /><p>Cargando PDF desde Drive…</p></div>;

  const ratio = st.size ? st.size[1] / st.size[0] : 1.414;
  const nav = (
    <>
      {total > 1 && <button className={'lib-pdf-railbtn' + (rail ? ' on' : '')} aria-label="Mostrar páginas" aria-pressed={rail} title="Páginas" onClick={() => setRail(r => !r)}><PanelLeft /></button>}
      <button aria-label="Página anterior" title="Página anterior (RePág)" disabled={page <= 1} onClick={() => go(page - 1)}><ChevronLeft /></button>
      <span className="lib-pdf-pg">
        <input aria-label="Número de página" inputMode="numeric" value={typed} onChange={e => setTyped(e.target.value.replace(/\D/g, ''))}
          onFocus={e => e.target.select()} onBlur={() => go(typed)} onKeyDown={e => { if (e.key === 'Enter') { go(typed); e.target.blur(); } }} />
        <em>/ {total}</em>
      </span>
      <button aria-label="Página siguiente" title="Página siguiente (AvPág)" disabled={page >= total} onClick={() => go(page + 1)}><ChevronRight /></button>
      <i className="lib-zoom-sep" />
    </>
  );

  return (
    <div className="lib-pdf">
      {rail && total > 1 && (
        <div className="lib-pdf-rail" ref={railRef} aria-label="Páginas del PDF">
          {Array.from({ length: total }, (_, i) => <Thumb key={i + 1} doc={st.doc} n={i + 1} on={page === i + 1} ratio={ratio} rail={railRef} onPick={go} />)}
        </div>
      )}
      <div className="lib-pdf-stage">
        <ZoomPane resetKey={page} onScale={setScale} before={nav}>
          {({ w, h }) => <PageCanvas key={page} doc={st.doc} n={page} w={w} h={h} scale={scale} size={pageSize || st.size} />}
        </ZoomPane>
      </div>
    </div>
  );
}
