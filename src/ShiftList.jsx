import { breaksOf, fmtDate, fmtDuration, fmtTime, ms, totals } from './lib/time';

/** Lista zmian z przerwami; onEdit pojawia się tylko u menedżera. */
export default function ShiftList({ shifts, now, onEdit }) {
  return (
    <ul className="shifts">
      {[...shifts].sort((a, b) => ms(b.start) - ms(a.start)).map((s) => {
        const t = totals(s, now);
        return (
          <li key={s.id}>
            <div className="row">
              <span><strong>{fmtDate(s.start)}</strong> {fmtTime(s.start)}–{s.end ? fmtTime(s.end) : 'trwa'}</span>
              <strong>{fmtDuration(t.work)}</strong>
            </div>
            <div className="row muted small">
              <span>
                {t.breakCount
                  ? <>Przerwy {fmtDuration(t.pause)}: {breaksOf(s, now).map((b) => `${fmtTime(b.start)}–${b.open ? 'trwa' : fmtTime(b.end)}`).join(', ')}</>
                  : 'Bez przerw'}
                {s.editedAt && ' · poprawione przez menedżera'}
              </span>
              {onEdit && <button type="button" className="link" onClick={() => onEdit(s)}>Popraw</button>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
