import { useList, useTab } from '../lib/hooks';
import { Backdrop } from '../visuals.jsx';
import { Brand, ErrorNote, SignOutButton, Tabs } from '../ui.jsx';
import Live from './Live.jsx';
import Staff from './Staff.jsx';
import Stats from './Stats.jsx';

export default function Manager({ profile, onKiosk }) {
  const { data: users, error } = useList('users');
  const pending = users?.filter((u) => u.status === 'pending').length;
  const tabs = [
    { id: 'teraz', label: 'Teraz' },
    { id: 'statystyki', label: 'Statystyki' },
    { id: 'pracownicy', label: 'Pracownicy', badge: pending },
  ];
  const [tab, setTab] = useTab(tabs.map((t) => t.id));
  return (
    <div className="wide">
      <Backdrop still />
      <header className="bar">
        <span className="row"><Brand /><span className="muted">{profile.name}</span></span>
        <span className="row"><button type="button" className="btn primary" onClick={onKiosk}>Włącz tablet z kamerą</button><SignOutButton className="link" /></span>
      </header>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      <main key={tab} className="stack">
        <ErrorNote>{error}</ErrorNote>
        {tab === 'teraz' && <Live />}
        {tab === 'statystyki' && <Stats />}
        {tab === 'pracownicy' && <Staff me={profile} users={users} />}
      </main>
    </div>
  );
}
