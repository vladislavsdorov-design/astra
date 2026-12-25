import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { errorText, issueToken, TOKEN_ROTATE_MS } from '../lib/api';

/** Jednorazowy kod, zmieniany co 30 s tylko wtedy, gdy ekran jest widoczny. */
export default function QrPass({ uid }) {
  const [code, setCode] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    let timer;
    let previous;
    const refresh = async () => {
      clearTimeout(timer);
      if (document.hidden) {
        setCode(null);
        previous = undefined;
        return;
      }
      try {
        const next = await issueToken(uid, previous);
        previous = next.current;
        if (alive) { setCode(next.code); setError(''); }
      } catch (e) {
        if (alive) { setCode(null); setError(errorText(e)); }
      }
      if (alive) {
        clearTimeout(timer);
        timer = setTimeout(refresh, TOKEN_ROTATE_MS);
      }
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [uid]);

  if (error) return <p className="error" role="alert">{error}</p>;
  return (
    <>
      <div className="qr">
        {code ? <QRCodeSVG value={code} size={260} level="M" marginSize={2} title="Twój kod QR" /> : <span className="muted">Tworzę kod…</span>}
      </div>
      <p className="muted small">Kod zmienia się co 30 sekund. Zrzut ekranu szybko przestaje działać.</p>
    </>
  );
}
