import { useEffect, useRef, useState } from 'react';
import { RefreshCw, TriangleAlert, ZoomIn, ZoomOut, Maximize } from 'lucide-react';
import { downloadBlob, isAuthError } from '../lib/drive';

// pdf.js se carga solo cuando se abre un PDF
let lib = null;
async function pdfjs() {
  if (!lib) {
    const mod = await import('pdfjs-dist/build/pdf'); lib = mod.getDocument ? mod : mod.default;
    lib.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.js?url')).default;
  }
  return lib;
}
const MAX_PIXELS = 12e6; // límite de píxeles por página (evita que el celular se quede sin memoria)

// Una página: se dibuja solo cuando está cerca de la pantalla y se libera al alejarse
function Page({ doc, n, width, ratio, root }) {
  const host = useRef(null), cv = useRef(null);
  const [vis, setVis] = useState(n <= 2), [own, setOwn] = useState(0);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVis(e.isIntersecting), { root: root.current, rootMargin: '900px 0px' });
    io.observe(host.current); return () => io.disconnect();
  }, [root]);
  useEffect(() => {
    const c = cv.current; if (!c) return undefined;
    if (!vis) { c.width = 0; c.height = 0; return undefined; }
    let dead = false, task = null;
    (async () => {
      const page = await doc.getPage(n), v1 = page.getViewport({ scale: 1 });
      if (dead) return;
      setOwn(v1.height / v1.width);
      const base = width / v1.width, dpr = Math.min(window.devicePixelRatio || 1, 2);
      let vp = page.getViewport({ scale: base * dpr });
      if (vp.width * vp.height > MAX_PIXELS) vp = page.getViewport({ scale: base * dpr * Math.sqrt(MAX_PIXELS / (vp.width * vp.height)) });
      c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      c.style.width = `${width}px`; c.style.height = `${Math.round(width * v1.height / v1.width)}px`;
      task = page.render({ canvasContext: c.getContext('2d'), viewport: vp });
      await task.promise;
    })().catch(() => {});
    return () => { dead = true; task?.cancel?.(); };
  }, [vis, doc, n, width]);
  return <div ref={host} className="lib-pdf-page" data-page={n} style={{ width, height: Math.round(width * (own || ratio)) }}><canvas ref={cv} /></div>;
}

// Visor de PDF con todas las páginas: se baja el archivo una vez y se dibujan solo las páginas que vas viendo
export default function PdfPages({ id, nonce, onFallback, onRetry }) {
  const [st, setSt] = useState({ doc: null, err: null, ratio: 1.414 });
  const [zoom, setZoom] = useState(1), [cur, setCur] = useState(1), [w, setW] = useState(0);
  const box = useRef(null), raf = useRef(0);

  useEffect(() => {
    let dead = false, d = null; setSt({ doc: null, err: null, ratio: 1.414 }); setZoom(1); setCur(1);
    (async () => {
      const [blob, P] = await Promise.all([downloadBlob(id), pdfjs()]);
      d = await P.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
      const p1 = await d.getPage(1), v = p1.getViewport({ scale: 1 });
      if (dead) { d.destroy?.(); return; }
      setSt({ doc: d, err: null, ratio: v.height / v.width });
    })().catch(err => { if (!dead) setSt({ doc: null, err, ratio: 1.414 }); });
    return () => { dead = true; d?.destroy?.(); };
  }, [id, nonce]);

  useEffect(() => {
    const el = box.current; if (!el) return undefined;
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth);
    return () => ro.disconnect();
  }, [st.doc]);

  // Ctrl/⌘ + rueda = zoom
  useEffect(() => {
    const el = box.current; if (!el) return undefined;
    const h = e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); setZoom(z => Math.min(4, Math.max(0.5, z * Math.exp(-e.deltaY * 0.01)))); };
    el.addEventListener('wheel', h, { passive: false }); return () => el.removeEventListener('wheel', h);
  }, [st.doc]);

  const onScroll = () => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const el = box.current; if (!el) return;
      const mid = el.getBoundingClientRect().top + el.clientHeight * 0.35;
      for (const p of el.querySelectorAll('.lib-pdf-page')) { if (p.getBoundingClientRect().bottom > mid) { setCur(+p.dataset.page); return; } }
    });
  };

  if (st.err) {
    const auth = isAuthError(st.err);
    return (
      <div className="lib-v-msg"><TriangleAlert /><p>{auth ? 'Conecta Drive para ver este PDF.' : st.err.message || 'No se pudo abrir el PDF.'}</p>
        <button className="btn btn-primary btn-sm" onClick={onRetry}>{auth ? 'Conectar Drive' : 'Reintentar'}</button>
        {!auth && <button className="btn btn-secondary btn-sm" onClick={onFallback}>Ver con el visor de Drive</button>}</div>
    );
  }
  if (!st.doc) return <div className="lib-v-msg"><RefreshCw className="spin" /><p>Cargando PDF desde Drive…</p></div>;

  const total = st.doc.numPages, width = Math.max(120, Math.round((w - 24) * zoom));
  return (
    <div className="lib-pdf">
      <div className="lib-pdf-scroll" ref={box} onScroll={onScroll}>
        <div className="lib-pdf-pages">
          {Array.from({ length: total }, (_, i) => <Page key={i + 1} doc={st.doc} n={i + 1} width={width} ratio={st.ratio} root={box} />)}
        </div>
      </div>
      <div className="lib-zoom-ctl">
        <button aria-label="Alejar" onClick={() => setZoom(z => Math.max(0.5, +(z / 1.25).toFixed(2)))}><ZoomOut /></button>
        <span>{cur} / {total}</span>
        <button aria-label="Acercar" onClick={() => setZoom(z => Math.min(4, +(z * 1.25).toFixed(2)))}><ZoomIn /></button>
        <button aria-label="Ajustar al ancho" onClick={() => setZoom(1)}><Maximize /></button>
      </div>
    </div>
  );
}
