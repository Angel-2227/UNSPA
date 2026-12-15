import { useEffect, useState } from 'react';
import { DAY_BY_INDEX, canonDay, layout, roomText, shortProf, startMin } from '../lib/schedule';

export const useNow = () => {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
  return now;
};
export const nowMin = now => now.getHours() * 60 + now.getMinutes();
export const isNowIn = (b, now) => canonDay(DAY_BY_INDEX[now.getDay()]) === b.dia && nowMin(now) >= startMin(b.inicio) && nowMin(now) < startMin(b.fin);

const pad = n => String(n).padStart(2, '0');

// Clases que se pisan en el mismo día se reparten lado a lado (cada una en su "carril")
function lanesOf(list) {
  const sorted = list.map(b => ({ b, lane: 0, lanes: 1 })).sort((x, y) => x.b.s - y.b.s || x.b.e - y.b.e);
  let cluster = [], end = 0;
  const flush = () => {
    const cols = [];
    cluster.forEach(it => { let i = cols.findIndex(c => c <= it.b.s); if (i < 0) { i = cols.length; cols.push(0); } cols[i] = it.b.e; it.lane = i; });
    cluster.forEach(it => { it.lanes = cols.length; });
    cluster = [];
  };
  sorted.forEach(it => { if (cluster.length && it.b.s >= end) { flush(); end = 0; } cluster.push(it); end = Math.max(end, it.b.e); });
  if (cluster.length) flush();
  return sorted;
}

// Cuadrícula semanal: cada clase se dibuja en su hora EXACTA (12:30 empieza a mitad de la fila de las 12),
// marca la clase en curso, el bloque de la hora actual y una línea con el minuto actual.
export default function WeekGrid({ blocks, now, bad, compact }) {
  const { days, hours } = layout(blocks), base = hours[0], total = hours.length * 60;
  const today = canonDay(DAY_BY_INDEX[now.getDay()]), nm = nowMin(now);
  const inRange = nm >= base * 60 && nm < base * 60 + total;
  const pct = m => ((m - base * 60) / total) * 100;
  const dayName = d => (compact && days.length > 3 ? d.substring(0, 3) : d);
  const label = compact ? 44 : 56, minCol = compact ? 0 : 90;

  return (
    <div className={'sv' + (compact ? ' sv--compact' : '')} style={{ gridTemplateColumns: `${label}px repeat(${days.length}, minmax(${minCol}px, 1fr))`, minWidth: compact ? undefined : label + days.length * minCol, '--rows': hours.length }}>
      <div className="sv-corner" style={{ gridRow: 1, gridColumn: 1 }} />
      {days.map((d, c) => (
        <div key={d} className={'sv-head' + (d === today ? ' sv-head--today' : '')} style={{ gridRow: 1, gridColumn: c + 2 }}>
          {dayName(d)}{d === today && <span className="current-day-indicator">HOY</span>}
        </div>))}

      <div className="sv-times" style={{ gridRow: 2, gridColumn: 1 }}>
        {hours.map(h => <div key={h} className={'sv-time' + (inRange && today && h === now.getHours() ? ' current-time' : '')}>{h}:00</div>)}
      </div>

      {days.map((d, c) => (
        <div key={d} className={'sv-col' + (d === today ? ' sv-col--today' : '')} style={{ gridRow: 2, gridColumn: c + 2 }}>
          {d === today && inRange && <>
            <div className="sv-nowband" style={{ top: pct(now.getHours() * 60) + '%', height: (60 / total) * 100 + '%' }} />
            <div className="sv-nowline" style={{ top: pct(nm) + '%' }}><span>{now.getHours()}:{pad(now.getMinutes())}</span></div>
          </>}
          {lanesOf(blocks.filter(b => b.dia === d)).map(({ b, lane, lanes }, i) => {
            const room = roomText(b), dur = b.e - b.s, cur = isNowIn(b, now);
            return (
              <div key={i} className={'sv-block' + (cur ? ' current-class' : '') + (bad?.has(b) ? ' sv-conflict' : '') + (dur < 60 || compact ? ' sv-short' : '')}
                title={`${b.subject.name} · ${b.inicio}–${b.fin}${room ? ' · ' + room : ''}`}
                style={{ top: pct(b.s) + '%', height: (dur / total) * 100 + '%', left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)`, '--class-color': b.color }}>
                <div className="class-block-name">{b.subject.name}</div>
                <div className="class-block-info">G{b.grupo.numero} · {b.inicio}–{b.fin}</div>
                {room && !compact && <div className="class-block-room">{room}</div>}
                {!compact && <div className="class-block-prof">{shortProf(b.grupo.profesor)}</div>}
              </div>);
          })}
        </div>))}
    </div>
  );
}
