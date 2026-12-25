import test from 'node:test';
import assert from 'node:assert/strict';
import { totals, summarize, toCsv, fmtDuration, fmtClock, shiftMonth, monthKey, isTokenValid } from '../src/lib/time.js';

const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime();
const H = 3600000;

test('zmiana przez północ z dwiema przerwami', () => {
  const s = { start: at(1, 20), end: at(2, 4), breaks: { a: { start: at(1, 22), end: at(1, 22, 15) }, b: { start: at(2, 1), end: at(2, 1, 30) } } };
  assert.deepEqual(totals(s), { total: 8 * H, pause: 0.75 * H, work: 7.25 * H, breakCount: 2 });
});
test('otwarta przerwa liczy się do teraz', () => {
  const s = { start: at(1, 10), end: null, breaks: { a: { start: at(1, 12), end: null } } };
  assert.deepEqual(totals(s, at(1, 13)), { total: 3 * H, pause: H, work: 2 * H, breakCount: 1 });
});
test('przerwa jest przycinana po skróceniu zmiany', () => {
  const s = { start: at(1, 10), end: at(1, 12), breaks: { a: { start: at(1, 11, 30), end: at(1, 13) }, b: { start: at(1, 14), end: at(1, 15) } } };
  assert.equal(totals(s).pause, 0.5 * H);
});
test('podsumowanie liczy dni, nie zmiany', () => {
  const s = (d, a, b) => ({ uid: 'u', name: 'Anna', start: at(d, a), end: at(d, b), breaks: {} });
  const [r] = summarize([s(1, 8, 12), s(1, 14, 16), s(2, 8, 10)]);
  assert.equal(r.days, 2);
  assert.equal(r.work, 8 * H);
});
test('CSV neutralizuje formuły i cudzysłowy', () => {
  const csv = toCsv([{ name: '=1+1"x', start: at(1, 8), end: at(1, 9, 30), breaks: {} }]);
  assert.match(csv, /"'=1\+1""x"/);
  assert.match(csv, /"1,50"/);
});
test('formaty', () => {
  assert.equal(fmtDuration(7.25 * H), '7 h 15 min');
  assert.equal(fmtClock(-5), '00:00:00');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(monthKey(at(5, 1)), '2026-12');
});
test('kod QR: obecny do 60 s, poprzedni jeszcze 10 s po zmianie', () => {
  const [old, cur] = ['a'.repeat(16), 'b'.repeat(16)];
  assert.ok(isTokenValid(old + cur, cur, 59_000));
  assert.ok(!isTokenValid(old + cur, cur, 61_000));
  assert.ok(isTokenValid(old + cur, old, 9_000));
  assert.ok(!isTokenValid(old + cur, old, 11_000));
  assert.ok(!isTokenValid(old + cur, 'c'.repeat(16), 0));
  assert.ok(!isTokenValid(old + cur, old + cur, 0));
  assert.ok(!isTokenValid(old + cur, '', 0));
});
