import { useState } from 'react';
import { useList, useNow } from '../lib/hooks';
import { fmtDuration, monthKey, ms, summarize, toCsv } from '../lib/time';
import { ErrorNote, Loading, MonthPicker, Stat } from '../ui.jsx';
import ShiftList from '../ShiftList.jsx';
import EditShift from './EditShift.jsx';

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Stats() {
  const [month, setMonth] = useState(monthKey);
  const [openId, setOpenId] = useState(null);
  const [editing, setEditing] = useState(null);
  const now = useNow(30000);
  const { data: shifts, error } = useList('shifts', [['month', '==', month]]);
  const rows = shifts ? summarize(shifts, now) : [];
  const sum = (key) => rows.reduce((total, r) => total + r[key], 0);
  const max = Math.max(1, ...rows.map((r) => r.total));
  const exportCsv = () => {
    const sorted = [...shifts].sort((a, b) => a.name.localeCompare(b.name, 'pl') || ms(a.start) - ms(b.start));
    download(`czas-pracy-${month}.csv`, toCsv(sorted, now));
  };

  return (
    <>
      <div className="card row wrap">
        <MonthPicker value={month} onChange={setMonth} />
        <button type="button" className="btn" disabled={!rows.length} onClick={exportCsv}>Pobierz CSV do Excela</button>
      </div>
      <ErrorNote>{error}</ErrorNote>
      {!shifts && !error && <Loading />}
      {shifts && !rows.length && <p className="empty">W tym miesiącu nie ma żadnych zmian.</p>}
      {rows.length > 0 && (
        <>
          <div className="stats">
            <Stat label="Praca bez przerw" value={fmtDuration(sum('work'))} />
            <Stat label="Przerwy" value={fmtDuration(sum('pause'))} />
            <Stat label="Zmiany" value={shifts.length} />
          </div>
          <section className="card">
            <p className="legend small"><span className="key work" /> Praca <span className="key pause" /> Przerwy</p>
            <ul className="list">
              {rows.map((r) => (
                <li key={r.uid}>
                  <button type="button" className="person" aria-expanded={openId === r.uid} onClick={() => setOpenId(openId === r.uid ? null : r.uid)}>
                    <span className="row"><strong>{r.name}</strong><strong>{fmtDuration(r.work)}</strong></span>
                    <span className="meter" aria-hidden="true">
                      <span className="work" style={{ width: `${(r.work / max) * 100}%` }} /><span className="pause" style={{ width: `${(r.pause / max) * 100}%` }} />
                    </span>
                    <span className="muted small">Dni pracy: {r.days} · zmiany: {r.shifts.length} · przerwy: {fmtDuration(r.pause)} ({r.breakCount})</span>
                  </button>
                  {openId === r.uid && <ShiftList shifts={r.shifts} now={now} onEdit={setEditing} />}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      {editing && <EditShift shift={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
