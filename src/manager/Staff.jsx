import { updateUser } from '../lib/api';
import { ErrorNote, Loading, useAction } from '../ui.jsx';

export default function Staff({ me, users }) {
  const { busy, error, run } = useAction();
  if (!users) return <Loading />;
  const set = (u, patch) => run(() => updateUser(u.id, patch));
  const sorted = [...users].sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  const by = (status) => sorted.filter((u) => u.status === status);
  const button = (label, u, patch, cls = 'btn') => (
    <button type="button" className={cls} disabled={busy} onClick={() => set(u, patch)}>{label}</button>
  );

  return (
    <>
      <ErrorNote>{error}</ErrorNote>
      <Group title="Do zatwierdzenia" people={by('pending')} empty="Brak nowych zgłoszeń. Pracownik pojawi się tutaj po rejestracji.">
        {(u) => <>{button('Zatwierdź', u, { status: 'active' }, 'btn primary')}{button('Odrzuć', u, { status: 'blocked' }, 'btn quiet')}</>}
      </Group>
      <Group title="Aktywni" people={by('active')}>
        {(u) => (u.id === me.id
          ? <span className="muted small">To Ty</span>
          : <>
              {u.role === 'manager'
                ? button('Zmień na pracownika', u, { role: 'employee' }, 'btn quiet')
                : button('Nadaj rolę menedżera', u, { role: 'manager' }, 'btn quiet')}
              {button('Zablokuj', u, { status: 'blocked' }, 'btn danger')}
            </>)}
      </Group>
      {by('blocked').length > 0 && (
        <Group title="Zablokowani" people={by('blocked')}>{(u) => button('Przywróć', u, { status: 'active' })}</Group>
      )}
    </>
  );
}

function Group({ title, people, empty, children }) {
  return (
    <section className="card stack">
      <h2>{title}{people.length > 0 && <span className="muted"> {people.length}</span>}</h2>
      {people.length === 0 && <p className="muted">{empty}</p>}
      <ul className="list">
        {people.map((u) => (
          <li key={u.id} className="row wrap">
            <span><strong>{u.name}</strong>{u.role === 'manager' && <span className="tag">menedżer</span>}<br /><span className="muted small">{u.email}</span></span>
            <span className="row wrap">{children(u)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
