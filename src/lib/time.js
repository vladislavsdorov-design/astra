// Czyste funkcje czasu – bez Firebase, żeby dało się je testować.
export const DEFAULT_BREAK_LIMIT = 30; // minuty na zmianę, dopóki menedżer nie ustawi innego
export const ms = (t) => (t == null ? null : typeof t === 'number' ? t : t.toMillis());

const pad = (n) => String(n).padStart(2, '0');

export function monthKey(t = Date.now()) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function shiftMonth(key, delta) {
  const [y, m] = key.split('-').map(Number);
  return monthKey(new Date(y, m - 1 + delta, 1).getTime());
}

export const monthLabel = (key) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' });
};

export const fmtTime = (t) =>
  t == null ? '—' : new Date(ms(t)).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });

export const fmtDate = (t) =>
  new Date(ms(t)).toLocaleDateString('pl-PL', { weekday: 'short', day: '2-digit', month: '2-digit' });

export function fmtDuration(value) {
  const min = Math.floor(Math.max(0, value) / 60000);
  const h = Math.floor(min / 60);
  return h ? `${h} h ${pad(min % 60)} min` : `${min} min`;
}

export function fmtClock(value) {
  const s = Math.floor(Math.max(0, value) / 1000);
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}

export function toInput(t) {
  if (t == null) return '';
  const d = new Date(ms(t));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const startOfToday = (now = Date.now()) => new Date(now).setHours(0, 0, 0, 0);

/** Lista przerw przycięta do czasu trwania zmiany. */
export function breaksOf(shift, now = Date.now()) {
  const from = ms(shift.start);
  const to = ms(shift.end) ?? now;
  return Object.entries(shift.breaks ?? {})
    .map(([id, b]) => {
      const start = Math.min(Math.max(ms(b.start), from), to);
      const end = Math.max(start, Math.min(ms(b.end) ?? to, to));
      return { id, start, end, open: b.end == null && shift.end == null, length: end - start };
    })
    .sort((a, b) => a.start - b.start);
}

/** total = obecność, pause = przerwy, work = obecność bez przerw */
export function totals(shift, now = Date.now()) {
  const total = Math.max(0, (ms(shift.end) ?? now) - ms(shift.start));
  const list = breaksOf(shift, now);
  const pause = list.reduce((sum, b) => sum + b.length, 0);
  return { total, pause, work: Math.max(0, total - pause), breakCount: list.length };
}

export function summarize(shifts, now = Date.now()) {
  const byUser = new Map();
  for (const s of shifts) {
    const row = byUser.get(s.uid) ?? {
      uid: s.uid, name: s.name, shifts: [], days: new Set(), total: 0, pause: 0, work: 0, breakCount: 0,
    };
    const t = totals(s, now);
    row.shifts.push(s);
    row.days.add(new Date(ms(s.start)).toDateString());
    for (const k of ['total', 'pause', 'work', 'breakCount']) row[k] += t[k];
    byUser.set(s.uid, row);
  }
  return [...byUser.values()]
    .map((r) => ({ ...r, days: r.days.size }))
    .sort((a, b) => b.work - a.work);
}

/** CSV dla polskiego Excela (średnik, przecinek dziesiętny). */
export function toCsv(shifts, now = Date.now()) {
  const cell = (v) => {
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // nazwisko nie może stać się formułą
    return `"${s.replaceAll('"', '""')}"`;
  };
  const hours = (v) => (v / 3600000).toFixed(2).replace('.', ',');
  const rows = [['Pracownik', 'Data', 'Początek', 'Koniec', 'Obecność (h)', 'Przerwy (min)', 'Liczba przerw', 'Praca bez przerw (h)', 'Poprawione']];
  for (const s of shifts) {
    const t = totals(s, now);
    rows.push([
      s.name, new Date(ms(s.start)).toLocaleDateString('pl-PL'), fmtTime(s.start), s.end ? fmtTime(s.end) : 'w trakcie',
      hours(t.total), Math.floor(t.pause / 60000), t.breakCount, hours(t.work), s.editedAt ? 'tak' : 'nie',
    ]);
  }
  return '\ufeff' + rows.map((r) => r.map(cell).join(';')).join('\r\n');
}

const TOKEN_MAX_AGE_MS = 60_000;
const TOKEN_GRACE_MS = 10_000;

/** saved = 16 znaków poprzedniego kodu + 16 znaków obecnego; age = wiek obecnego kodu */
export function isTokenValid(saved, token, age) {
  if (token.length !== 16) return false;
  if (token === saved.slice(16)) return age <= TOKEN_MAX_AGE_MS;
  return token === saved.slice(0, 16) && age <= TOKEN_GRACE_MS;
}
