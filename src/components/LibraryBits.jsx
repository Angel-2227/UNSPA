import { File, FileText, FileImage, Film, Music, Layers, Camera, FileSpreadsheet, PenTool, Shapes, Paperclip, Globe } from 'lucide-react';
import { KIND_LABEL } from '../lib/previews';
import { embedOf } from '../lib/embeds';

const ICONS = { image: FileImage, pdf: FileText, psd: Layers, ai: PenTool, raw: Camera, office: FileSpreadsheet, affinity: Shapes, web: Globe, video: Film, audio: Music, other: File };
export const KindIcon = ({ kind }) => { const I = ICONS[kind] || File; return <span className={'lib-kind k-' + kind}><I /></span>; };

export const originals = w => (w.files || []).filter(f => f.role === 'original');
export const previewOf = (w, id) => (w.files || []).find(f => f.role === 'preview' && f.forId === id);
export const kindsOf = w => [...new Set([...originals(w).map(f => f.kind || 'other'), ...(w.links || []).map(l => (embedOf(l.url) ? 'video' : 'web'))])];

// Tarjeta de un trabajo en la galería
export function WorkCard({ w, onOpen, showSubject }) {
  const files = originals(w), kinds = kindsOf(w);
  return (
    <button className="lib-card" onClick={onOpen}>
      <div className="lib-cover">
        {w.thumb
          ? <img src={w.thumb} alt="" loading="lazy" decoding="async" />
          : <div className="lib-nothumb"><KindIcon kind={kinds[0] || 'other'} /><small>{kinds[0] ? KIND_LABEL[kinds[0]] : 'Sin archivos'}</small></div>}
        {files.length + (w.links || []).length > 1 && <span className="lib-count"><Paperclip />{files.length + (w.links || []).length}</span>}
      </div>
      <div className="lib-card-body">
        <strong>{w.title}</strong>
        <small>{showSubject ? `${w.subjectName} · Sem. ${w.semester}` : kinds.map(k => KIND_LABEL[k]).join(', ') || 'Sin archivos'}</small>
        {(w.tags || []).length > 0 && <span className="lib-tags">{w.tags.slice(0, 3).map(t => <em key={t}>{t}</em>)}{w.tags.length > 3 && <em>+{w.tags.length - 3}</em>}</span>}
      </div>
    </button>
  );
}
