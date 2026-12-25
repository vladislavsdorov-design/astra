import { useEffect, useRef, useState } from 'react';
import QrScanner from 'qr-scanner';
import { checkPassword, errorText, handleScan, measureClockOffset, saveShift } from '../lib/api';
import { enterFullscreen } from '../lib/fullscreen';
import { useLeaving, useNow } from '../lib/hooks';
import { fmtDuration, fmtTime, totals } from '../lib/time';
import { Digits, Icon } from '../visuals.jsx';
import { createTracker } from './tracker';
import { Dialog, ErrorNote, Field, useAction } from '../ui.jsx';

const FACING_KEY = 'czas-pracy:kamera';
const RESULT_MS = 4000;
const CONFIRM_MS = 20000;
const CAPTURE_MS = 900; // tyle trwa animacja uchwycenia kodu

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Czytamy kod z prawie całej wysokości obrazu, nie tylko ze środka. */
function scanRegion(video) {
  const size = Math.round(Math.min(video.videoWidth, video.videoHeight) * 0.92);
  return {
    x: Math.round((video.videoWidth - size) / 2), y: Math.round((video.videoHeight - size) / 2),
    width: size, height: size, downScaledWidth: 600, downScaledHeight: 600,
  };
}

export default function Kiosk({ onExit }) {
  const now = useNow();
  const screen = useRef(null);
  const overlay = useRef(null);
  const tracker = useRef(null);
  const busy = useRef(false);
  const lastCode = useRef('');
  const offset = useRef(null);
  const [cameraOn, setCameraOn] = useState(true);
  const [facing, setFacing] = useState(() => localStorage.getItem(FACING_KEY) || 'user');
  const [cameraError, setCameraError] = useState('');
  const [result, setResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [menu, setMenu] = useState(false);
  const { shown, leaving } = useLeaving(result, 350);

  const onCode = async (raw) => {
    // Ten sam kod bywa widoczny w wielu klatkach – obsługujemy go raz
    if (busy.current || raw === lastCode.current) return;
    busy.current = true;
    lastCode.current = raw;
    tracker.current?.lock(true);
    const captured = wait(CAPTURE_MS);
    try {
      offset.current ??= await measureClockOffset();
      const next = await handleScan(raw, offset.current);
      await captured;
      setResult(next);
    } catch (e) {
      await captured;
      setResult({ type: 'error', text: errorText(e) });
      // Po błędzie sieci ten sam kod musi dać się zeskanować ponownie
      if (e.code) lastCode.current = '';
    }
  };
  const handler = useRef(onCode);
  useEffect(() => { handler.current = onCode; });

  const close = () => { busy.current = false; tracker.current?.lock(false); setResult(null); };
  useEffect(() => {
    if (!result || saving) return undefined;
    const id = setTimeout(close, result.type === 'confirm' ? CONFIRM_MS : RESULT_MS);
    return () => clearTimeout(id);
  }, [result, saving]);

  useEffect(() => {
    if (!cameraOn) return undefined;
    let alive = true;
    setCameraError('');
    // Osobny element <video> na każde uruchomienie: zamykany skaner jeszcze po 300 ms
    // odłącza strumień od swojego elementu i wyłączyłby kamerę następnemu
    const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true });
    screen.current.append(video);
    const scanner = new QrScanner(video, (r) => {
      tracker.current?.seeQr(r.cornerPoints);
      handler.current(r.data);
    }, {
      calculateScanRegion: scanRegion,
      preferredCamera: facing, maxScansPerSecond: 8, returnDetailedScanResult: true, onDecodeError: () => {},
    });
    const drawing = createTracker(video, overlay.current, () => busy.current);
    tracker.current = drawing;
    scanner.start().catch((e) => {
      console.error(e);
      if (alive) setCameraError('Nie udało się włączyć kamery. Zezwól na dostęp do kamery w przeglądarce i otwórz stronę przez HTTPS.');
    });
    return () => { alive = false; drawing.destroy(); scanner.destroy(); video.remove(); };
  }, [cameraOn, facing]);

  // Ekran tabletu nie gaśnie, dopóki działa kamera
  useEffect(() => {
    if (!cameraOn || !navigator.wakeLock) return undefined;
    let lock;
    let alive = true;
    const request = async () => {
      if (document.hidden) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (alive) lock = next; else next.release();
      } catch { /* np. tryb oszczędzania baterii */ }
    };
    request();
    document.addEventListener('visibilitychange', request);
    return () => { alive = false; document.removeEventListener('visibilitychange', request); lock?.release(); };
  }, [cameraOn]);

  const finish = async () => {
    setSaving(true);
    try {
      await saveShift(result.shift.id);
      setResult({ type: 'ended', name: result.name, totals: totals(result.shift, Date.now() + offset.current) });
    } catch (e) {
      setResult({ type: 'error', text: errorText(e) });
    } finally {
      setSaving(false);
    }
  };

  const switchCamera = () => {
    const next = facing === 'user' ? 'environment' : 'user';
    localStorage.setItem(FACING_KEY, next);
    setFacing(next);
  };

  // Po odświeżeniu strony przeglądarka wraca do okna – pierwsze dotknięcie przywraca pełny ekran
  return (
    <main className="kiosk" onClick={enterFullscreen}>
      <section className="kiosk-camera">
        <div ref={screen} />
        {cameraOn && <canvas ref={overlay} aria-hidden="true" />}
      </section>
      <header className="kiosk-top">
        <div>
          <Digits className="kiosk-clock" value={fmtTime(now)} />
          <p>{new Date(now).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
        <button type="button" className="btn ghost round" aria-label="Menu" onClick={() => setMenu(true)}><Icon name="menu" /></button>
      </header>
      {cameraOn && cameraError && <div className="kiosk-note"><ErrorNote>{cameraError}</ErrorNote></div>}
      {!cameraOn && (
        <div className="kiosk-note stack centered">
          <p>Kamera jest wyłączona.</p>
          <button type="button" className="btn big primary" onClick={() => setCameraOn(true)}>Włącz kamerę</button>
        </div>
      )}
      <footer className="kiosk-bottom">
        <h1>Pokaż kod QR z telefonu</h1>
        <p>Pierwszy skan rozpoczyna pracę, kolejny ją kończy.</p>
      </footer>
      {shown && (
        <div key={shown.type} className={`kiosk-result ${shown.type} ${leaving ? 'leaving' : ''}`} role="alert">
          <Icon name={shown.type} />
          {shown.type === 'started' && <><h2>Cześć, {shown.name}!</h2><p>Praca rozpoczęta o {fmtTime(shown.at)}</p></>}
          {shown.type === 'ended' && <><h2>Do zobaczenia, {shown.name}!</h2><p>Praca: {fmtDuration(shown.totals.work)} · przerwy: {fmtDuration(shown.totals.pause)}</p></>}
          {shown.type === 'error' && <><h2>Nie zapisano</h2><p>{shown.text}</p><button type="button" className="btn" onClick={close}>OK</button></>}
          {shown.type === 'confirm' && (
            <>
              <h2>{shown.name}, kończysz pracę?</h2>
              <p>W pracy od {fmtTime(shown.shift.start)}</p>
              <div className="row wrap">
                <button type="button" className="btn big primary" disabled={saving || leaving} onClick={finish}>Tak, kończę pracę</button>
                <button type="button" className="btn big" disabled={saving || leaving} onClick={close}>Nie, pracuję dalej</button>
              </div>
            </>
          )}
        </div>
      )}
      {menu && (
        <KioskMenu
          cameraOn={cameraOn}
          onToggle={() => { setCameraOn(!cameraOn); setMenu(false); }}
          onSwitch={() => { switchCamera(); setMenu(false); }}
          onClose={() => setMenu(false)}
          onExit={onExit}
        />
      )}
    </main>
  );
}

function KioskMenu({ cameraOn, onToggle, onSwitch, onClose, onExit }) {
  const [password, setPassword] = useState('');
  const [leaving, setLeaving] = useState(false);
  const { busy, error, run } = useAction();
  if (!leaving) {
    return (
      <Dialog key="menu" title="Tablet" onClose={onClose}>
        {cameraOn && <button type="button" className="btn" onClick={onSwitch}>Zmień kamerę</button>}
        <button type="button" className="btn" onClick={onToggle}>{cameraOn ? 'Wyłącz kamerę' : 'Włącz kamerę'}</button>
        <button type="button" className="btn" onClick={() => setLeaving(true)}>Panel menedżera</button>
        <button type="button" className="btn quiet" onClick={onClose}>Zamknij</button>
      </Dialog>
    );
  }
  return (
    <Dialog key="exit" title="Wyjście z trybu tabletu" onClose={onClose}>
      <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (await run(() => checkPassword(password))) onExit(); }}>
        <Field label="Hasło menedżera" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" autoFocus required />
        <ErrorNote>{error}</ErrorNote>
        <button className="btn primary" disabled={busy}>Otwórz panel</button>
        <button type="button" className="btn quiet" onClick={onClose}>Anuluj</button>
      </form>
    </Dialog>
  );
}
