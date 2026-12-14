import { useCallback, useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, Maximize } from 'lucide-react';

// ─────────────────────────────────────────────────────────────────────────────
// Panel con zoom y desplazamiento, para imágenes y páginas de PDF.
//  • Al abrir, el contenido se ve ENTERO (ajustado a la pantalla). Zoom 100 % = ajustado.
//  • Rueda del mouse = acercar / alejar (centrado donde está el cursor).
//  • Clic derecho + arrastrar = moverse por el archivo (también clic central, o clic izquierdo si hay zoom).
//  • Celular / tablet: pellizco para zoom, un dedo para mover, doble toque para acercar / ajustar.
//  • Teclado: + / − para el zoom, 0 para ajustar.
// `children` puede ser una función ({ w, h }) => nodo, con el tamaño disponible del panel, para dibujar el contenido ya ajustado.
// El contenido debe tener tamaño propio (width/height): con él se limita el desplazamiento para que nunca se pierda de vista.
// ─────────────────────────────────────────────────────────────────────────────
export const MAX_ZOOM = 16;
const clampS = s => Math.min(MAX_ZOOM, Math.max(1, s));

export default function ZoomPane({ children, resetKey, before, onScale, hint = true }) {
  const [t, setT] = useState({ x: 0, y: 0, s: 1 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [panning, setPanning] = useState(false);
  const box = useRef(null), inner = useRef(null), pts = useRef(new Map()), lastD = useRef(0), pan = useRef(null);
  const tRef = useRef(t); tRef.current = t;

  // Mantiene el contenido dentro de lo visible: si es más chico que el panel queda centrado; si es más grande, no se sale del borde
  const clampXY = useCallback((x, y, s) => {
    const b = box.current, c = inner.current?.firstElementChild;
    if (!b || !c || s <= 1) return { x: 0, y: 0, s: 1 };
    const lim = (content, view) => Math.max(0, (content * s - view) / 2);
    const mx = lim(c.offsetWidth, b.clientWidth), my = lim(c.offsetHeight, b.clientHeight);
    return { x: Math.min(mx, Math.max(-mx, x)), y: Math.min(my, Math.max(-my, y)), s };
  }, []);

  const zoomAt = useCallback((cx, cy, f) => setT(p => {
    const s = clampS(p.s * f);
    if (s <= 1.001) return { x: 0, y: 0, s: 1 };
    const k = s / p.s;
    return clampXY(cx - (cx - p.x) * k, cy - (cy - p.y) * k, s);
  }), [clampXY]);
  const fit = useCallback(() => setT({ x: 0, y: 0, s: 1 }), []);

  useEffect(() => { fit(); }, [resetKey, fit]);
  useEffect(() => { onScale?.(t.s); }, [t.s]); // eslint-disable-line

  // Tamaño disponible (y reajuste del desplazamiento si cambia la ventana)
  useEffect(() => {
    const el = box.current; if (!el) return undefined;
    const ro = new ResizeObserver(() => { setSize({ w: el.clientWidth, h: el.clientHeight }); setT(p => clampXY(p.x, p.y, p.s)); });
    ro.observe(el); setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, [clampXY]);

  const rel = e => { const r = box.current.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };

  // Rueda = zoom. (Listener nativo no pasivo para poder impedir que la página se desplace)
  useEffect(() => {
    const el = box.current; if (!el) return undefined;
    const h = e => {
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      const [cx, cy] = rel(e);
      zoomAt(cx, cy, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0016)));
    };
    el.addEventListener('wheel', h, { passive: false });
    return () => el.removeEventListener('wheel', h);
  }, [zoomAt]);

  // Teclado: + − 0
  useEffect(() => {
    const k = e => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return;
      if (e.key === '+' || e.key === '=') zoomAt(0, 0, 1.3);
      else if (e.key === '-' || e.key === '_') zoomAt(0, 0, 1 / 1.3);
      else if (e.key === '0') fit();
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [zoomAt, fit]);

  const down = e => {
    if (e.pointerType === 'mouse' && e.button === 0 && tRef.current.s <= 1) return; // ajustado: nada que mover
    box.current.setPointerCapture?.(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2) lastD.current = 0;
    pan.current = true; setPanning(true);
    if (e.button === 1) e.preventDefault(); // clic central: sin el cursor de autodesplazamiento
  };
  const move = e => {
    const p = pts.current.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()], d = Math.hypot(a.x - b.x, a.y - b.y), r = box.current.getBoundingClientRect();
      if (lastD.current) zoomAt((a.x + b.x) / 2 - r.left - r.width / 2, (a.y + b.y) / 2 - r.top - r.height / 2, d / lastD.current);
      lastD.current = d;
    } else setT(v => (v.s > 1 ? clampXY(v.x + dx, v.y + dy, v.s) : v));
  };
  const up = e => {
    pts.current.delete(e.pointerId); lastD.current = 0;
    if (!pts.current.size) { pan.current = null; setPanning(false); }
  };
  const dbl = e => { const [cx, cy] = rel(e); if (e.button !== 0) return; if (tRef.current.s > 1) fit(); else zoomAt(cx, cy, 2.5); };

  const content = typeof children === 'function' ? (size.w ? children(size) : null) : children;
  return (
    <div className="lib-zoomwrap">
      <div className={'lib-zoom' + (t.s > 1 ? ' can-pan' : '') + (panning ? ' panning' : '')} ref={box}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onContextMenu={e => e.preventDefault()} onAuxClick={e => e.preventDefault()} onDoubleClick={dbl}>
        <div className="lib-zoom-inner" ref={inner} style={{ transform: `translate(${t.x}px, ${t.y}px) scale(${t.s})` }}>{content}</div>
        {hint && <div className="lib-zoom-hint" aria-hidden="true">Rueda: zoom · Clic derecho + arrastrar: mover</div>}
      </div>
      <div className="lib-zoom-bar" onPointerDown={e => e.stopPropagation()}>
        {before}
        <button aria-label="Alejar" title="Alejar (−)" onClick={() => zoomAt(0, 0, 1 / 1.4)}><ZoomOut /></button>
        <span className="lib-zoom-pct">{Math.round(t.s * 100)}%</span>
        <button aria-label="Acercar" title="Acercar (+)" onClick={() => zoomAt(0, 0, 1.4)}><ZoomIn /></button>
        <button aria-label="Ajustar a la pantalla" title="Ajustar a la pantalla (0)" onClick={fit}><Maximize /></button>
      </div>
    </div>
  );
}

// Imagen ajustada al panel (se ve completa). Usa su tamaño real para calcular el ajuste; las que no traen tamaño (SVG) llenan el panel.
export function FitImg({ src, alt, w, h, onError }) {
  const [nat, setNat] = useState(null);
  useEffect(() => setNat(null), [src]);
  const pad = 8, aw = Math.max(40, w - pad * 2), ah = Math.max(40, h - pad * 2);
  let st = { width: aw, height: ah, objectFit: 'contain' };
  if (nat) { const k = Math.min(aw / nat[0], ah / nat[1], 3); st = { width: Math.max(1, Math.round(nat[0] * k)), height: Math.max(1, Math.round(nat[1] * k)) }; }
  return (
    <img src={src} alt={alt} draggable={false} onError={onError} style={st}
      onLoad={e => { const i = e.currentTarget; if (i.naturalWidth && i.naturalHeight) setNat([i.naturalWidth, i.naturalHeight]); }} />
  );
}
