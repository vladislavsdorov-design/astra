import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { errorText } from './api';

export function useNow(interval = 1000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(id);
  }, [interval]);
  return now;
}

/** Trzyma ostatnią wartość jeszcze przez chwilę, żeby element mógł płynnie zniknąć. */
export function useLeaving(value, duration) {
  const [kept, setKept] = useState(value);
  useEffect(() => {
    if (value) {
      setKept(value);
      return undefined;
    }
    const id = setTimeout(() => setKept(null), duration);
    return () => clearTimeout(id);
  }, [value, duration]);
  return { shown: value ?? kept, leaving: !value && Boolean(kept) };
}

/** Zakładka zapisana w adresie (#/nazwa), żeby działał przycisk „wstecz”. */
export function useTab(tabs) {
  const read = () => {
    const id = window.location.hash.slice(2);
    return tabs.includes(id) ? id : tabs[0];
  };
  const [tab, setTab] = useState(read);
  useEffect(() => {
    const onChange = () => setTab(read());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  });
  return [tab, (id) => { window.location.hash = `/${id}`; }];
}

/** data: undefined = ładowanie, null = brak dokumentu */
export function useDoc(path) {
  const [state, setState] = useState({});
  useEffect(() => {
    if (!path) return undefined;
    return onSnapshot(
      doc(db, path),
      (s) => setState({ path, data: s.exists() ? { id: s.id, ...s.data() } : null }),
      (e) => setState({ path, error: errorText(e) }),
    );
  }, [path]);
  return state.path === path ? state : {};
}

/** filters: [[pole, operator, wartość], ...] */
export function useList(name, filters = []) {
  const key = JSON.stringify([name, filters]);
  const [state, setState] = useState({});
  useEffect(() => {
    const [n, f] = JSON.parse(key);
    // Liczby w filtrach to daty w milisekundach
    const conditions = f.map(([a, op, v]) => where(a, op, typeof v === 'number' ? new Date(v) : v));
    return onSnapshot(
      query(collection(db, n), ...conditions),
      (s) => setState({ key, data: s.docs.map((d) => ({ id: d.id, ...d.data() })) }),
      (e) => setState({ key, error: errorText(e) }),
    );
  }, [key]);
  return state.key === key ? state : {};
}
