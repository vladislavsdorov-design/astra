import { useState } from 'react';
import { useDoc, useList, useNow, useTab } from '../lib/hooks';
import { setBreak } from '../lib/api';
import { DEFAULT_BREAK_LIMIT, fmtClock, fmtDuration, fmtTime, monthKey, ms, summarize, totals } from '../lib/time';
import { ErrorNote, Loading, MonthPicker, SignOutButton, Stat, Tabs, useAction } from '../ui.jsx';
import { Backdrop, Digits } from '../visuals.jsx';
import ShiftList from '../ShiftList.jsx';
import QrPass from './QrPass.jsx';

const TABS = [{ id: 'praca', label: 'Praca' }, { id: 'godziny', label: 'Moje godziny' }];

export default function Employee({ profile }) {
  const [tab, setTab] = useTab(TABS.map((t) => t.id));
  return (
    <div className="phone">
      <Backdrop still />
      <header className="bar"><strong>{profile.name}</strong><SignOutButton className="link" /></header>
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      <main key={tab} className="stack">{tab === 'praca' ? <Work profile={profile} /> : <Hours uid={profile.id} />}</main>
    </div>
  );
}

function Work({ profile }) {
  const { activeShiftId } = profile;
  const { data: shift, error } = useDoc(activeShiftId ? `shifts/${activeShiftId}` : null);
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (activeShiftId && shift === undefined) return <Loading />;
  if (shift && !shift.end) return <OnShift key={shift.id} uid={profile.id} shift={shift} />;
  return (
    <section className="card stack centered">
      <h1>Zacznij pracę</h1>
      <p className="muted">Pokaż ten kod kamerze tabletu.</p>
      <QrPass uid={profile.id} />
    </section>
  );
}

function OnShift({ uid, shift }) {
  const now = useNow();
  const [showQr, setShowQr] = useState(false);
  const { busy, error, run } = useAction();
  const { data: settings } = useDoc('settings/main');
  const onBreak = Boolean(shift.currentBreak);
  const t = totals(shift, now);
  const breakStart = onBreak ? ms(shift.breaks[shift.currentBreak].start) : null;
  const limit = settings?.breakLimitMin ?? DEFAULT_BREAK_LIMIT;

  return (
    <>
      <section className={`card stack centered status ${onBreak ? 'on-break' : 'on-work'}`}>
        <p className="state">{onBreak ? 'Przerwa' : 'W pracy'}</p>
        <Digits className="timer" value={fmtClock(onBreak ? now - breakStart : t.work)} />
        <p>{onBreak ? `Przerwa od ${fmtTime(breakStart)}` : `Początek pracy: ${fmtTime(shift.start)}`}</p>
        <button type="button" className="btn big" disabled={busy} onClick={() => run(() => setBreak(shift.id, !onBreak))}>
          {onBreak ? 'Zakończ przerwę' : 'Rozpocznij przerwę'}
        </button>
        <ErrorNote>{error}</ErrorNote>
      </section>
      <div className="stats">
        <Stat label="Praca bez przerw" value={fmtDuration(t.work)} />
        <Stat label={`Przerwy (limit ${limit} min)`} value={fmtDuration(t.pause)} />
      </div>
      <section className="card stack centered">
        {showQr
          ? <><h2>Zakończ pracę</h2><p className="muted">Pokaż ten kod kamerze tabletu i potwierdź koniec na ekranie.</p><QrPass uid={uid} /><button type="button" className="btn quiet" onClick={() => setShowQr(false)}>Ukryj kod</button></>
          : <button type="button" className="btn" onClick={() => setShowQr(true)}>Zakończ pracę – pokaż kod QR</button>}
      </section>
    </>
  );
}

function Hours({ uid }) {
  const [month, setMonth] = useState(monthKey);
  const now = useNow(30000);
  const { data: shifts, error } = useList('shifts', [['uid', '==', uid], ['month', '==', month]]);
  const sum = shifts && summarize(shifts, now)[0];
  return (
    <>
      <div className="card centered-row"><MonthPicker value={month} onChange={setMonth} /></div>
      <ErrorNote>{error}</ErrorNote>
      {!shifts && !error && <Loading />}
      {shifts && !sum && <p className="empty">W tym miesiącu nie ma jeszcze żadnych zmian.</p>}
      {sum && (
        <>
          <div className="stats">
            <Stat label="Praca bez przerw" value={fmtDuration(sum.work)} />
            <Stat label="Przerwy" value={fmtDuration(sum.pause)} />
            <Stat label="Dni pracy" value={sum.days} />
          </div>
          <section className="card"><ShiftList shifts={shifts} now={now} /></section>
        </>
      )}
    </>
  );
}
