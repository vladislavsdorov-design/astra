import { useState } from 'react';
import { useDoc, useList, useNow } from '../lib/hooks';
import { saveSettings } from '../lib/api';
import { DEFAULT_BREAK_LIMIT, fmtClock, fmtDuration, fmtTime, ms, startOfToday, totals } from '../lib/time';
import { ErrorNote, Loading, Stat, useAction } from '../ui.jsx';
import { Digits } from '../visuals.jsx';
import ShiftList from '../ShiftList.jsx';
import EditShift from './EditShift.jsx';


export default function Live() {
  const now = useNow();
  const [editing, setEditing] = useState(null);
  const { data: open, error } = useList('shifts', [['end', '==', null]]);
  const { data: ended, error: endedError } = useList('shifts', [['end', '>=', startOfToday(now)]]);
  const { data: settings } = useDoc('settings/main');
  const limit = settings?.breakLimitMin ?? DEFAULT_BREAK_LIMIT;

  if (error || endedError) return <ErrorNote>{error || endedError}</ErrorNote>;
  if (!open || !ended || settings === undefined) return <Loading />;
  const onBreak = open.filter((s) => s.currentBreak).length;

  return (
    <>
      <div className="stats">
        <Stat label="W pracy" value={open.length - onBreak} />
        <Stat label="Na przerwie" value={onBreak} />
        <Stat label="Zakończone dziś" value={ended.length} />
      </div>
      {open.length === 0
        ? <p className="empty">Nikt teraz nie pracuje. Zmiana pojawi się tutaj, gdy pracownik zeskanuje kod na tablecie.</p>
        : (
          <ul className="people">
            {[...open].sort((a, b) => a.name.localeCompare(b.name, 'pl')).map((s) => {
              const t = totals(s, now);
              const over = t.pause > limit * 60000;
              return (
                <li key={s.id} className={`card stack ${s.currentBreak ? 'on-break' : 'on-work'}`}>
                  <div className="row"><strong>{s.name}</strong><span className="state">{s.currentBreak ? 'Przerwa' : 'W pracy'}</span></div>
                  <Digits className="timer mid" value={fmtClock(s.currentBreak ? now - ms(s.breaks[s.currentBreak].start) : t.work)} />
                  <p className="small">Od {fmtTime(s.start)} · przerwy łącznie {fmtDuration(t.pause)} ({t.breakCount})</p>
                  {over && <p className="error">Przekroczony limit przerw ({limit} min)</p>}
                  <button type="button" className="btn quiet" onClick={() => setEditing(s)}>Popraw lub zakończ zmianę</button>
                </li>
              );
            })}
          </ul>
        )}
      {ended.length > 0 && (
        <section className="card stack">
          <h2>Zakończone dziś</h2>
          {[...ended].sort((a, b) => ms(b.end) - ms(a.end)).map((s) => (
            <div key={s.id}><strong>{s.name}</strong><ShiftList shifts={[s]} now={now} onEdit={setEditing} /></div>
          ))}
        </section>
      )}
      <BreakLimit key={limit} limit={limit} />
      {editing && <EditShift shift={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function BreakLimit({ limit }) {
  const [value, setValue] = useState(String(limit));
  const { busy, error, run } = useAction();
  return (
    <form className="card row wrap" onSubmit={(e) => { e.preventDefault(); run(() => saveSettings({ breakLimitMin: Number(value) })); }}>
      <label className="row">Limit przerw na zmianę (min)
        <input className="short" type="number" min="1" max="600" required value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <button className="btn" disabled={busy || Number(value) === limit}>Zapisz limit</button>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}
