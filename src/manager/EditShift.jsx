import { useState } from 'react';
import { AppError, deleteShift, saveShift } from '../lib/api';
import { toInput } from '../lib/time';
import { Dialog, ErrorNote, Field, useAction } from '../ui.jsx';

export default function EditShift({ shift, onClose }) {
  const [start, setStart] = useState(toInput(shift.start));
  const [end, setEnd] = useState(toInput(shift.end));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { busy, error, run } = useAction();
  const act = async (fn) => { if (await run(fn)) onClose(); };

  const save = (e) => {
    e.preventDefault();
    act(async () => {
      // Pole ma dokładność do minuty – niezmieniona wartość zachowuje sekundy
      const pick = (text, old) => (text === toInput(old) ? old?.toMillis() ?? null : new Date(text).getTime());
      const from = pick(start, shift.start);
      const to = pick(end, shift.end);
      const now = Date.now();
      if (from > now || (to && to > now)) throw new AppError('Godziny nie mogą być w przyszłości.');
      if (to && to <= from) throw new AppError('Koniec musi być później niż początek.');
      await saveShift(shift.id, { start: from, end: to });
    });
  };

  return (
    <Dialog title={shift.name} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label="Początek" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required />
        <Field label={shift.end ? 'Koniec' : 'Koniec (puste = zmiana trwa)'} type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} required={Boolean(shift.end)} />
        <p className="muted small">Zmiana zostanie oznaczona jako poprawiona przez menedżera.</p>
        <ErrorNote>{error}</ErrorNote>
        <button className="btn primary" disabled={busy}>Zapisz godziny</button>
        {!shift.end && <button type="button" className="btn" disabled={busy} onClick={() => act(() => saveShift(shift.id, null, true))}>Zakończ zmianę teraz</button>}
        {shift.end && (
          <button type="button" className="btn danger" disabled={busy} onClick={() => (confirmDelete ? act(() => deleteShift(shift.id)) : setConfirmDelete(true))}>
            {confirmDelete ? 'Na pewno usunąć? Tego nie da się cofnąć' : 'Usuń zmianę'}
          </button>
        )}
        <button type="button" className="btn quiet" onClick={onClose}>Anuluj</button>
      </form>
    </Dialog>
  );
}
