/** Tło: miękkie światło na czerni. Animowany jest tylko transform; panele robocze (still) mają je nieruchome. */
export const Backdrop = ({ still = false }) => (
  <div className={`backdrop ${still ? 'still' : ''}`} aria-hidden="true"><i /><i /></div>
);

const ICONS = {
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.2 2" /></>,
  menu: <path d="M5 8h14M5 16h14" />,
  started: <path className="draw" pathLength="1" d="M5 12.8l4.6 4.6L19.4 7.6" />,
  ended: <><path d="M10 4H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h3" /><path className="draw" pathLength="1" d="M10 12h10m-4-4.2 4.2 4.2-4.2 4.2" /></>,
  confirm: <><path d="M9 9.2a3.1 3.1 0 1 1 4.6 2.7c-1 .6-1.6 1.2-1.6 2.3" /><path d="M12 17.6v.01" /></>,
  error: <><path className="draw" pathLength="1" d="M7 7l10 10" /><path className="draw" pathLength="1" d="M17 7L7 17" /></>,
};

export const Icon = ({ name }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">{ICONS[name]}</svg>;

/** Godzina lub licznik; każda cyfra ma stałą szerokość, więc napis nie drga. */
export const Digits = ({ value, className = '' }) => (
  <p className={`digits ${className}`} role="img" aria-label={value}>
    {[...value].map((c, i) => <span key={i} className={c === ':' ? 'colon' : ''}>{c}</span>)}
  </p>
);
