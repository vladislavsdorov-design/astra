import test, { before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, getDoc, getDocs, deleteDoc, collection, query, where, serverTimestamp, Timestamp } from 'firebase/firestore';

let env;
const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@test.pl` }).firestore();
const profile = (o) => ({ name: 'Jan Test', email: 'x', role: 'employee', status: 'active', activeShiftId: null, ...o });
const past = Timestamp.fromMillis(Date.now() - 3600000);

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-rules-test',
    firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await setDoc(doc(d, 'users/boss'), profile({ role: 'manager' }));
    await setDoc(doc(d, 'users/anna'), profile({ activeShiftId: 's1' }));
    await setDoc(doc(d, 'users/piotr'), profile());
    await setDoc(doc(d, 'users/nowy'), profile({ status: 'pending' }));
    await setDoc(doc(d, 'qrTokens/anna'), { token: 'a'.repeat(32), createdAt: past });
    await setDoc(doc(d, 'shifts/s1'), { uid: 'anna', name: 'Anna', month: '2026-12', start: past, end: null, breaks: { b0: { start: past, end: past } }, currentBreak: null });
  });
});

const reg = (o) => ({ name: 'Ola Nowak', email: 'ola@test.pl', role: 'employee', status: 'pending', activeShiftId: null, createdAt: serverTimestamp(), ...o });

test('rejestracja tylko jako oczekujący pracownik', async () => {
  await assertFails(setDoc(doc(as('ola'), 'users/ola'), reg({ role: 'manager' })));
  await assertFails(setDoc(doc(as('ola'), 'users/ola'), reg({ status: 'active' })));
  await assertFails(setDoc(doc(as('ola'), 'users/ola'), reg({ email: 'inny@test.pl' })));
  await assertFails(setDoc(doc(as('ola'), 'users/kto'), reg()));
  await assertSucceeds(setDoc(doc(as('ola'), 'users/ola'), reg()));
});
test('pracownik nie zmieni swojego statusu ani roli', async () => {
  await assertFails(updateDoc(doc(as('nowy'), 'users/nowy'), { status: 'active' }));
  await assertFails(updateDoc(doc(as('anna'), 'users/anna'), { role: 'manager' }));
});
test('menedżer zatwierdza, ale nie zdegraduje siebie', async () => {
  await assertSucceeds(updateDoc(doc(as('boss'), 'users/nowy'), { status: 'active' }));
  await assertFails(updateDoc(doc(as('boss'), 'users/boss'), { role: 'employee' }));
  await assertFails(updateDoc(doc(as('boss'), 'users/nowy'), { email: 'zmiana' }));
});
test('dane innych osób są niewidoczne dla pracownika', async () => {
  await assertSucceeds(getDoc(doc(as('anna'), 'users/anna')));
  await assertFails(getDoc(doc(as('piotr'), 'users/anna')));
  await assertFails(getDoc(doc(as('piotr'), 'shifts/s1')));
  await assertFails(getDocs(collection(as('anna'), 'shifts')));
  await assertFails(getDoc(doc(as('piotr'), 'qrTokens/anna')));
  await assertSucceeds(getDocs(query(collection(as('anna'), 'shifts'), where('uid', '==', 'anna'), where('month', '==', '2026-12'))));
  await assertSucceeds(getDocs(collection(as('boss'), 'shifts')));
});
test('kod QR: tylko własny, tylko aktywne konto, czas serwera', async () => {
  const t = (o) => ({ token: 'f'.repeat(32), createdAt: serverTimestamp(), ...o });
  await assertSucceeds(setDoc(doc(as('anna'), 'qrTokens/anna'), t()));
  await assertFails(setDoc(doc(as('piotr'), 'qrTokens/anna'), t()));
  await assertFails(setDoc(doc(as('nowy'), 'qrTokens/nowy'), t()));
  await assertFails(setDoc(doc(as('anna'), 'qrTokens/anna'), t({ createdAt: Timestamp.fromMillis(Date.now() + 9e6) })));
});
test('pracownik nie utworzy, nie zakończy ani nie zmieni zmiany', async () => {
  const s = doc(as('anna'), 'shifts/s1');
  await assertFails(setDoc(doc(as('piotr'), 'shifts/x'), { uid: 'piotr', start: past, end: null, breaks: {}, currentBreak: null }));
  await assertFails(updateDoc(s, { end: serverTimestamp() }));
  await assertFails(updateDoc(s, { start: Timestamp.fromMillis(Date.now() - 9e6) }));
  await assertFails(updateDoc(s, { 'breaks.b0.end': serverTimestamp() }));
  await assertFails(deleteDoc(s));
});
test('przerwa: start i koniec tylko z czasem serwera', async () => {
  const s = doc(as('anna'), 'shifts/s1');
  await assertFails(updateDoc(s, { 'breaks.b1': { start: past, end: null }, currentBreak: 'b1' }));
  await assertFails(updateDoc(s, { 'breaks.b0': { start: serverTimestamp(), end: null }, currentBreak: 'b0' }));
  await assertFails(updateDoc(doc(as('piotr'), 'shifts/s1'), { 'breaks.b1': { start: serverTimestamp(), end: null }, currentBreak: 'b1' }));
  await assertSucceeds(updateDoc(s, { 'breaks.b1': { start: serverTimestamp(), end: null }, currentBreak: 'b1' }));
  await assertFails(updateDoc(s, { 'breaks.b2': { start: serverTimestamp(), end: null }, currentBreak: 'b2' }));
  await assertFails(updateDoc(s, { currentBreak: null }));
  await assertFails(updateDoc(s, { 'breaks.b1.end': past, currentBreak: null }));
  await assertFails(updateDoc(s, { 'breaks.b1': { start: serverTimestamp(), end: serverTimestamp() }, currentBreak: null }));
  await assertSucceeds(updateDoc(s, { 'breaks.b1.end': serverTimestamp(), currentBreak: null }));
});
test('zablokowany pracownik traci dostęp', async () => {
  await updateDoc(doc(as('boss'), 'users/anna'), { status: 'blocked' });
  await assertFails(getDoc(doc(as('anna'), 'shifts/s1')));
  await assertFails(updateDoc(doc(as('anna'), 'shifts/s1'), { 'breaks.b1': { start: serverTimestamp(), end: null }, currentBreak: 'b1' }));
});
test('menedżer kończy zmianę; usunąć można tylko zakończoną', async () => {
  const s = doc(as('boss'), 'shifts/s1');
  await assertFails(deleteDoc(s));
  await assertSucceeds(updateDoc(s, { end: serverTimestamp() }));
  await assertSucceeds(deleteDoc(s));
});
test('ustawienia zmienia tylko menedżer', async () => {
  await assertFails(setDoc(doc(as('anna'), 'settings/main'), { breakLimitMin: 999 }));
  await assertSucceeds(setDoc(doc(as('boss'), 'settings/main'), { breakLimitMin: 30 }));
  await assertSucceeds(getDoc(doc(as('anna'), 'settings/main')));
  await assertFails(getDoc(doc(as('nowy'), 'settings/main')));
});
