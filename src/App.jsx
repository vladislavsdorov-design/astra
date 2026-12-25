import { lazy, Suspense, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, configured } from './lib/firebase';
import { useDoc } from './lib/hooks';
import { enterFullscreen, leaveFullscreen } from './lib/fullscreen';
import { Loading, Message, SignOutButton } from './ui.jsx';
import { AuthScreen, FinishProfile } from './AuthScreen.jsx';
import Employee from './employee/Employee.jsx';

const Manager = lazy(() => import('./manager/Manager.jsx'));
const Kiosk = lazy(() => import('./manager/Kiosk.jsx'));
const KIOSK_KEY = 'czas-pracy:tablet';

export default function App() {
  const [user, setUser] = useState(undefined);
  const [registering, setRegistering] = useState(false);
  const [kiosk, setKioskState] = useState(() => localStorage.getItem(KIOSK_KEY) === '1');
  useEffect(() => (configured ? onAuthStateChanged(auth, setUser) : undefined), []);
  const { data: profile, error } = useDoc(user ? `users/${user.uid}` : null);

  // Tryb tabletu przetrwa odświeżenie strony – wyjście tylko po podaniu hasła
  const setKiosk = (on) => {
    if (on) enterFullscreen();
    else leaveFullscreen();
    if (on) localStorage.setItem(KIOSK_KEY, '1');
    else localStorage.removeItem(KIOSK_KEY);
    setKioskState(on);
  };

  if (!configured) {
    return (
      <Message title="Brak konfiguracji Firebase">
        Uzupełnij zmienne <code>VITE_FIREBASE_…</code> w pliku <code>.env</code> (lub w ustawieniach Vercel) i uruchom aplikację ponownie.
      </Message>
    );
  }
  if (user === undefined) return <Loading />;
  if (!user || registering) return <AuthScreen onRegistering={setRegistering} />;
  if (error) return <Message title="Nie udało się wczytać konta">{error}<SignOutButton /></Message>;
  if (profile === undefined) return <Loading />;
  if (profile === null) return <FinishProfile user={user} />;
  if (profile.status === 'pending') {
    return (
      <Message title="Czekasz na zatwierdzenie">
        Cześć, {profile.name}! Menedżer musi potwierdzić, że tu pracujesz. Ten ekran zmieni się sam, gdy to zrobi.
        <SignOutButton />
      </Message>
    );
  }
  if (profile.status !== 'active') {
    return <Message title="Konto nieaktywne">Twoje konto zostało zablokowane. Skontaktuj się z menedżerem.<SignOutButton /></Message>;
  }
  if (profile.role !== 'manager') return <Employee profile={profile} />;
  return (
    <Suspense fallback={<Loading />}>
      {kiosk ? <Kiosk onExit={() => setKiosk(false)} /> : <Manager profile={profile} onKiosk={() => setKiosk(true)} />}
    </Suspense>
  );
}
