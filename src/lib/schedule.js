import { norm, mapPlan } from './plan';

export const DAYS = ['LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO'];
export const DAY_BY_INDEX = ['DOMINGO', 'LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO'];
export const COLORS = ['#2e7d32', '#1565c0', '#6a1b9a', '#c62828', '#e65100', '#00695c', '#283593', '#558b2f', '#4527a0', '#00838f'];

export const canonDay = d => DAYS.find(x => norm(x) === norm(d)) || null;
const parseT = t => { const [h, m] = String(t).split(':'); return { h: parseInt(h) || 0, m: parseInt(m) || 0 }; };
export const startMin = t => { const { h, m } = parseT(t); return h * 60 + m; };
export const startHour = t => parseT(t).h;
export const endHour = t => { const { h, m } = parseT(t); return m > 0 ? h + 1 : h; };

// Los grupos/horarios salen del JSON de horarios (data.horariosData); si no está, de lo guardado antes en la materia
export function groupsFor(data, subject) {
  if (!subject) return [];
  const n = norm(subject.name);
  const h = (data.horariosData || []).find(x => norm(x.nombre) === n);
  if (h?.grupos?.length) return h.grupos;
  if (subject.horariosInfo?.length) return subject.horariosInfo;
  const b = (data.subjectBank || []).find(x => x.id === subject.id || norm(x.name) === n);
  return b?.horariosInfo?.length ? b.horariosInfo : [];
}

export function findSubject(data, id) {
  for (const s of Object.values(data.studyPlan || {})) { const f = (s.subjects || []).find(x => x.id === id); if (f) return f; }
  const b = (data.subjectBank || []).find(x => x.id === id);
  if (b) return b;
  const m = (data.horariosData || []).find(h => h.manual && h.id === id); // materia agregada a mano en Cronogramas
  return m ? { id: m.id, name: m.nombre, code: m.codigo === '—' ? '' : m.codigo, credits: 0, type: 'MANUAL', manual: true } : null;
}

// Materias con horario agregadas a mano (viven en horariosData con manual: true)
export const manualList = data => (data.horariosData || []).filter(h => h.manual);
// Las manuales que no coinciden por nombre con ninguna materia del plan (las otras ya salen como materia del plan)
export function manualLoose(data) {
  const names = new Set();
  Object.values(data.studyPlan || {}).forEach(s => (s.subjects || []).forEach(x => names.add(norm(x.name))));
  return manualList(data).filter(h => !names.has(norm(h.nombre)) && h.grupos?.length);
}

// ── Salón / edificio ──
// Se guardan dentro del horario: schedule.rooms = { 'idMateria|DÍA': { edificio, salon } }.
// Si el archivo de horarios ya trae salon/aula/edificio en cada franja, se usa como valor por defecto.
export const roomKey = (id, dia) => `${id}|${dia}`;
export function roomOf(rooms, id, dia, h) {
  const r = (rooms && rooms[roomKey(id, dia)]) || {}, t = v => (v === undefined || v === null ? '' : String(v).trim());
  return { edificio: t(r.edificio) || t(h?.edificio), salon: t(r.salon) || t(h?.salon) || t(h?.aula) };
}
// "Edif. 404 · Salón 212" (si ya escribiste "Edificio 404" o "Aula A", lo respeta tal cual)
export const roomText = ({ edificio, salon } = {}) => [
  edificio && (/^\d/.test(edificio) ? `Edif. ${edificio}` : edificio),
  salon && (/^\d/.test(salon) ? `Salón ${salon}` : salon)
].filter(Boolean).join(' · ');

// { subjectId: groupIdx } → bloques de clase listos para dibujar (rooms: schedule.rooms, opcional)
export function buildBlocks(data, selection, rooms) {
  const blocks = [];
  Object.entries(selection || {}).forEach(([id, idx], i) => {
    const subject = findSubject(data, id);
    const grupo = subject && groupsFor(data, subject)[idx];
    if (!grupo) return;
    (grupo.horarios || []).forEach(h => {
      const dia = canonDay(h.dia);
      if (!dia) return;
      const sm = startMin(h.inicio), em = startMin(h.fin) > sm ? startMin(h.fin) : sm + 60; // s/e en minutos: la clase se dibuja a su hora exacta
      blocks.push({ id, subject, grupo, dia, inicio: h.inicio, fin: h.fin, ...roomOf(rooms, id, dia, h), s: sm, e: em, sH: startHour(h.inicio), eH: Math.max(endHour(h.fin), startHour(h.inicio) + 1), color: COLORS[i % COLORS.length] });
    });
  });
  return blocks;
}

// Solo los días con clase y solo el rango de horas donde hay clase
export function layout(blocks) {
  if (!blocks.length) return { days: DAYS, hours: Array.from({ length: 14 }, (_, i) => 7 + i) };
  const used = new Set(blocks.map(b => b.dia));
  const min = Math.min(...blocks.map(b => b.sH)), max = Math.max(...blocks.map(b => b.eH));
  return { days: DAYS.filter(d => used.has(d)), hours: Array.from({ length: max - min }, (_, i) => min + i) };
}

// Bloques que se pisan (mismo día, minutos que se cruzan, materias distintas). 11:30–13:00 y 13:00–14:00 NO chocan.
export function conflicts(blocks) {
  const bad = new Set();
  blocks.forEach((a, i) => blocks.forEach((b, j) => { if (j > i && a.dia === b.dia && a.id !== b.id && a.s < b.e && b.s < a.e) { bad.add(a); bad.add(b); } }));
  return bad;
}
export const hasConflict = (b, bad) => bad.has(b);
export const shortProf = n => { if (!n) return ''; const p = n.trim().split(' '); return p.length <= 2 ? n : `${p[0]} ${p[p.length - 1]}`; };

// Carga una lista de materias con horarios (formato del JSON de horarios / de la página de cronogramas)
// mode: 'replace' (conserva lo agregado a mano) | 'set' (lista exacta) | 'merge' (combina por nombre; lo nuevo pisa lo anterior — útil con doble programa)
export function applyHorarios(data, update, hd, mode = 'replace') {
  let list = hd;
  if (mode === 'replace') { // lo agregado a mano no se pierde al reemplazar el cronograma
    const names = new Set(hd.map(h => norm(h.nombre)));
    list = [...hd, ...(data.horariosData || []).filter(h => h.manual && !names.has(norm(h.nombre)))];
  }
  if (mode === 'merge') {
    const m = new Map((data.horariosData || []).map(h => [norm(h.nombre), h]));
    hd.forEach(h => m.set(norm(h.nombre), h));
    list = [...m.values()];
  }
  const byName = new Map(list.map(h => [norm(h.nombre), h]));
  let found = 0;
  const strip = ({ horariosInfo, ...x }) => x; // los horarios viven una sola vez, en horariosData
  const bank = (data.subjectBank || []).map(s => { const h = byName.get(norm(s.name)), x = strip(s); if (h) { found++; if (!x.code) x.code = h.codigo; } return x; });
  const plan = mapPlan(data.studyPlan || {}, s => { const h = byName.get(norm(s.name)), x = strip(s); return h && h.codigo && h.codigo !== '—' ? { ...x, code: h.codigo } : x; });
  update({ horariosData: list, subjectBank: bank, studyPlan: plan });
  return { total: list.length, found };
}
