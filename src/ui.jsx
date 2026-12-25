import { useEffect, useRef, useState } from 'react';
import { signOut } from 'firebase/auth';
import { auth } from './lib/firebase';
import { errorText } from './lib/api';
import { monthKey, monthLabel, shiftMonth } from './lib/time';
import { Backdrop, Icon } from './visuals.jsx';

export const Brand = () => <p className="brand"><Icon name="clock" />Czas pracy</p>;

export const Loading = () => <div className="center" role="status"><p className="loading">Wczytywanie<i /><i /><i /></p></div>;

export const Message = ({ title, children }) => (
  <main className="center"><Backdrop /><section className="card narrow stack"><Brand /><h1>{title}</h1><div className="stack">{children}</div></section></main>
);

export const ErrorNote = ({ children }) => (children ? <p className="error" role="alert">{children}</p> : null);

export const SignOutButton = ({ className = 'btn quiet' }) => (
  <button type="button" className={className} onClick={() => signOut(auth)}>Wyloguj się</button>
);

/** Blokuje przycisk na czas operacji i zbiera błąd. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, setError };
}

export function Field({ label, ...props }) {
  return <label className="field"><span>{label}</span><input {...props} /></label>;
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <nav className="tabs" aria-label="Sekcje" style={{ '--count': tabs.length, '--index': tabs.findIndex((t) => t.id === value) }}>
      {tabs.map(({ id, label, badge }) => (
        <button key={id} type="button" aria-current={value === id ? 'page' : undefined} onClick={() => onChange(id)}>
          {label}{badge ? <span className="badge">{badge}</span> : null}
        </button>
      ))}
    </nav>
  );
}

export function MonthPicker({ value, onChange }) {
  return (
    <div className="month">
      <button type="button" className="btn quiet" aria-label="Poprzedni miesiąc" onClick={() => onChange(shiftMonth(value, -1))}>‹</button>
      <strong>{monthLabel(value)}</strong>
      <button type="button" className="btn quiet" aria-label="Następny miesiąc" disabled={value >= monthKey()} onClick={() => onChange(shiftMonth(value, 1))}>›</button>
    </div>
  );
}

export const Stat = ({ label, value }) => <div className="stat"><span>{label}</span><strong>{value}</strong></div>;

export function Dialog({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el.open) el.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="stack"><h2>{title}</h2>{children}</div>
    </dialog>
  );
}
