import {
  createUserWithEmailAndPassword, EmailAuthProvider, reauthenticateWithCredential,
} from 'firebase/auth';
import {
  collection, deleteDoc, doc, getDoc, runTransaction, serverTimestamp, setDoc, Timestamp, updateDoc,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { isTokenValid, monthKey, ms } from './time';

export const TOKEN_ROTATE_MS = 30_000;
const QR_PREFIX = 'CP1';

/** Błąd z gotowym komunikatem dla użytkownika. */
export class AppError extends Error {}

export function errorText(e) {
  if (e instanceof AppError) return e.message;
  const map = {
    'auth/invalid-credential': 'Nieprawidłowy e-mail lub hasło.',
    'auth/wrong-password': 'Nieprawidłowe hasło.',
    'auth/user-not-found': 'Nieprawidłowy e-mail lub hasło.',
    'auth/email-already-in-use': 'Konto z tym adresem e-mail już istnieje. Zaloguj się.',
    'auth/weak-password': 'Hasło musi mieć co najmniej 6 znaków.',
    'auth/invalid-email': 'Nieprawidłowy adres e-mail.',
    'auth/too-many-requests': 'Zbyt wiele prób. Odczekaj chwilę i spróbuj ponownie.',
    'auth/network-request-failed': 'Brak połączenia z internetem.',
    'auth/operation-not-allowed': 'Logowanie e-mailem nie jest włączone w Firebase.',
    'permission-denied': 'Brak uprawnień do tej operacji.',
    unavailable: 'Brak połączenia z internetem. Spróbuj ponownie.',
  };
  console.error(e);
  return map[e?.code] ?? 'Coś poszło nie tak. Spróbuj ponownie.';
}

// ---------- konta ----------

export function createProfile(user, name) {
  return setDoc(doc(db, 'users', user.uid), {
    name: name.trim(), email: user.email, role: 'employee', status: 'pending',
    activeShiftId: null, createdAt: serverTimestamp(),
  });
}

export async function register(name, email, password) {
  const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await createProfile(user, name);
}

export const updateUser = (uid, patch) => updateDoc(doc(db, 'users', uid), patch);

export const checkPassword = (password) =>
  reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(auth.currentUser.email, password));

export const saveSettings = (patch) => setDoc(doc(db, 'settings', 'main'), patch, { merge: true });

// ---------- kod QR pracownika ----------

const randomHalf = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * Zapisuje nowy kod. W bazie trzymamy parę „poprzedni + obecny” (2 × 16 znaków), żeby kod
 * zeskanowany dokładnie w chwili zmiany nie został odrzucony.
 */
export async function issueToken(uid, previous) {
  const current = randomHalf();
  await setDoc(doc(db, 'qrTokens', uid), { token: (previous ?? randomHalf()) + current, createdAt: serverTimestamp() });
  return { current, code: `${QR_PREFIX}:${uid}:${current}` };
}

// ---------- tablet ----------

/** Różnica między zegarem serwera a zegarem tabletu. */
export async function measureClockOffset() {
  const ref = doc(db, 'clocks', auth.currentUser.uid);
  await setDoc(ref, { at: serverTimestamp() });
  const received = Date.now();
  return (await getDoc(ref)).data().at.toMillis() - received;
}

/** Skan kodu: rozpoczyna zmianę albo zwraca trwającą zmianę do potwierdzenia końca. */
export async function handleScan(raw, clockOffset) {
  const [prefix, uid, token, extra] = String(raw).split(':');
  if (prefix !== QR_PREFIX || !/^[\w-]{1,128}$/.test(uid ?? '') || !token || extra !== undefined) {
    throw new AppError('To nie jest kod z aplikacji Czas pracy.');
  }
  const userRef = doc(db, 'users', uid);
  const tokenRef = doc(db, 'qrTokens', uid);
  const now = Date.now() + clockOffset;

  return runTransaction(db, async (tx) => {
    const [userSnap, tokenSnap] = await Promise.all([tx.get(userRef), tx.get(tokenRef)]);
    const user = userSnap.data();
    if (!user) throw new AppError('Nie znaleziono pracownika.');
    if (user.status !== 'active') throw new AppError('To konto nie jest zatwierdzone przez menedżera.');
    const saved = tokenSnap.data();
    if (!saved || !isTokenValid(saved.token, token, now - saved.createdAt.toMillis())) {
      throw new AppError('Kod wygasł. Poczekaj na nowy kod w telefonie i zeskanuj go ponownie.');
    }
    if (user.activeShiftId) {
      const shiftSnap = await tx.get(doc(db, 'shifts', user.activeShiftId));
      if (shiftSnap.exists() && !shiftSnap.data().end) {
        tx.delete(tokenRef);
        return { type: 'confirm', name: user.name, shift: { id: shiftSnap.id, ...shiftSnap.data() } };
      }
    }
    const shiftRef = doc(collection(db, 'shifts'));
    tx.set(shiftRef, {
      uid, name: user.name, month: monthKey(now), start: serverTimestamp(), end: null,
      breaks: {}, currentBreak: null, scannedBy: auth.currentUser.uid,
    });
    tx.update(userRef, { activeShiftId: shiftRef.id });
    tx.delete(tokenRef);
    return { type: 'started', name: user.name, at: now };
  });
}

// ---------- zmiany ----------

/** Kończy zmianę teraz (bez `times`) albo zapisuje poprawione godziny. byManager = ręcznie z panelu, nie skanem. */
export function saveShift(shiftId, times, byManager = Boolean(times)) {
  const ref = doc(db, 'shifts', shiftId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const shift = snap.data();
    if (!shift) throw new AppError('Ta zmiana już nie istnieje.');
    if (!times && shift.end) throw new AppError('Ta zmiana jest już zakończona.');
    const userRef = doc(db, 'users', shift.uid);
    const user = (await tx.get(userRef)).data();

    const patch = {};
    const end = times ? times.end : 'now';
    if (times) {
      patch.start = Timestamp.fromMillis(times.start);
      patch.month = monthKey(times.start);
    }
    if (byManager) {
      patch.editedAt = serverTimestamp();
      patch.editedBy = auth.currentUser.uid;
    }
    if (end) {
      patch.end = end === 'now' ? serverTimestamp() : Timestamp.fromMillis(end);
      const open = shift.currentBreak;
      if (open) {
        patch[`breaks.${open}.end`] =
          end === 'now' ? serverTimestamp() : Timestamp.fromMillis(Math.max(end, ms(shift.breaks[open].start)));
        patch.currentBreak = null;
      }
      if (user?.activeShiftId === shiftId) tx.update(userRef, { activeShiftId: null });
    }
    tx.update(ref, patch);
  });
}

export const deleteShift = (id) => deleteDoc(doc(db, 'shifts', id));

/** Przerwa: zapis w transakcji, żeby bez internetu od razu pokazać błąd. */
export function setBreak(shiftId, open) {
  const ref = doc(db, 'shifts', shiftId);
  return runTransaction(db, async (tx) => {
    const shift = (await tx.get(ref)).data();
    if (!shift || shift.end) throw new AppError('Ta zmiana jest już zakończona.');
    if (open === Boolean(shift.currentBreak)) return;
    if (open) {
      const id = `b${Date.now()}`;
      tx.update(ref, { [`breaks.${id}`]: { start: serverTimestamp(), end: null }, currentBreak: id });
    } else {
      tx.update(ref, { [`breaks.${shift.currentBreak}.end`]: serverTimestamp(), currentBreak: null });
    }
  });
}
