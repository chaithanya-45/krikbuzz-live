import { useEffect, useState } from 'react';
import Login from './pages/Login.jsx';
import Match from './pages/Match.jsx';
import Account from './pages/Account.jsx';
import Settings from './pages/Settings.jsx';

const VIEWS = ['Live', 'Scorecard', 'Players', 'Predict', 'Ask', 'Chat', 'Account', 'Settings'];

function savedUser() {
  try {
    return JSON.parse(localStorage.getItem('user'));
  } catch {
    return null;
  }
}

export default function App() {
  const [user, setUser] = useState(savedUser);
  const [view, setView] = useState('Live');
  const [menu, setMenu] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  }, [theme]);

  const signIn = ({ token, user }) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    setUser(user);
  };
  const signOut = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setView('Live');
  };

  if (!user) {
    return (
      <main className="signin">
        <h1>Krikbuzz Live</h1>
        <Login onDone={signIn} />
      </main>
    );
  }

  const matchView = view !== 'Account' && view !== 'Settings';
  return (
    <div className="shell">
      <aside className={menu ? 'sidebar open' : 'sidebar'}>
        <div className="row between">
          <h1>Krikbuzz Live</h1>
          <button className="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>Menu</button>
        </div>
        <nav aria-label="Main">
          {VIEWS.map((v) => (
            <button key={v} aria-current={view === v ? 'page' : undefined} onClick={() => { setView(v); setMenu(false); }}>{v}</button>
          ))}
        </nav>
        <button className="who" onClick={() => { setView('Account'); setMenu(false); }}>
          <span className="avatar">{user.name[0].toUpperCase()}</span>
          <span>{user.name}<br /><small>{user.email}</small></span>
        </button>
      </aside>
      <main>
        {/* The match stays mounted so the live connection is not dropped. */}
        <div hidden={!matchView}><Match tab={view} /></div>
        {view === 'Account' && <Account user={user} onUpdate={signIn} onSignOut={signOut} />}
        {view === 'Settings' && <Settings theme={theme} onTheme={setTheme} />}
      </main>
    </div>
  );
}
