import { useState } from 'react';
import { sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from './lib/firebase';
import { AppError, createProfile, register } from './lib/api';
import { Backdrop } from './visuals.jsx';
import { Brand, ErrorNote, Field, Message, SignOutButton, useAction } from './ui.jsx';

const checkName = (name) => {
  const length = name.trim().length;
  if (length < 3 || length > 80) throw new AppError('Podaj imię i nazwisko (od 3 do 80 znaków).');
};

export function AuthScreen({ onRegistering }) {
  const [isNew, setIsNew] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [info, setInfo] = useState('');
  const { busy, error, run, setError } = useAction();

  const submit = (e) => {
    e.preventDefault();
    setInfo('');
    run(async () => {
      if (!isNew) {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        return;
      }
      checkName(name);
      onRegistering(true);
      try {
        await register(name, email, password);
      } finally {
        onRegistering(false);
      }
    });
  };

  const reset = async () => {
    setInfo('');
    if (!email.trim()) {
      setError('Wpisz najpierw swój adres e-mail.');
      return;
    }
    if (await run(() => sendPasswordResetEmail(auth, email.trim()))) {
      setInfo('Jeśli konto istnieje, wysłaliśmy link do zmiany hasła.');
    }
  };

  return (
    <main className="center">
      <Backdrop />
      <form className="card narrow stack" onSubmit={submit}>
        <Brand />
        <h1>{isNew ? 'Załóż konto' : 'Zaloguj się'}</h1>
        {isNew && <Field label="Imię i nazwisko" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} required />}
        <Field label="E-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        <Field label="Hasło" type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={isNew ? 6 : undefined} autoComplete={isNew ? 'new-password' : 'current-password'} required />
        <ErrorNote>{error}</ErrorNote>
        {info && <p className="info" role="status">{info}</p>}
        <button className="btn primary" disabled={busy}>{isNew ? 'Zarejestruj się' : 'Zaloguj się'}</button>
        <button type="button" className="btn quiet" onClick={() => { setIsNew(!isNew); setError(''); setInfo(''); }}>
          {isNew ? 'Mam już konto' : 'Nie mam konta – zarejestruj mnie'}
        </button>
        {!isNew && <button type="button" className="link" disabled={busy} onClick={reset}>Nie pamiętam hasła</button>}
      </form>
    </main>
  );
}

/** Konto logowania istnieje, ale zapis profilu się nie udał (np. zerwane połączenie). */
export function FinishProfile({ user }) {
  const [name, setName] = useState('');
  const { busy, error, run } = useAction();
  return (
    <Message title="Dokończ rejestrację">
      <form className="stack" onSubmit={(e) => { e.preventDefault(); run(async () => { checkName(name); await createProfile(user, name); }); }}>
        <Field label="Imię i nazwisko" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} required />
        <ErrorNote>{error}</ErrorNote>
        <button className="btn primary" disabled={busy}>Zapisz</button>
      </form>
      <SignOutButton />
    </Message>
  );
}
