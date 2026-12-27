import { useEffect, useState } from 'react';
import Login from './pages/Login.jsx';
import Match from './pages/Match.jsx';
import Account from './pages/Account.jsx';
import Settings from './pages/Settings.jsx';
import Matches from './pages/Matches.jsx';
import { turnOffAlerts } from './Alerts.jsx';

const GROUPS = {
  Match: [['Matches', '🏠'], ['Live', '🔴'], ['Scorecard', '📋'], ['Players', '🔍']],
  Fans: [['Predict', '🎯'], ['Ask', '💬'], ['Chat', '👥']],
  You: [['Account', '👤'], ['Settings', '⚙️']],
};

function savedUser() {
  try {
    return JSON.parse(localStorage.getItem('user'));
  } catch {
    return null;
  }
}

export default function App() {
  const [user, setUser] = useState(savedUser);
  const [view, setView] = useState('Matches');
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
  const signOut = async () => {
    await turnOffAlerts().catch(() => {});
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setView('Matches');
  };

  if (!user) {
    return (
      <main className="signin">
        <h1>Krikbuzz Live</h1>
        <Login onDone={signIn} />
      </main>
    );
  }

  const matchView = !['Matches', 'Account', 'Settings'].includes(view);
  return (
    <div className="shell">
      <aside className={menu ? 'sidebar open' : 'sidebar'}>
        <div className="row between">
          <h1>Krikbuzz Live</h1>
          <button className="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>Menu</button>
        </div>
        <nav aria-label="Main">
          {Object.entries(GROUPS).map(([group, items]) => (
            <div key={group} className="group">
              <small>{group}</small>
              {items.map(([v, icon]) => (
                <button key={v} aria-current={view === v ? 'page' : undefined} onClick={() => { setView(v); setMenu(false); }}>
                  <span aria-hidden="true">{icon}</span> {v}
                </button>
              ))}
            </div>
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
        {view === 'Matches' && <Matches onDemo={() => setView('Live')} />}
        {view === 'Account' && <Account user={user} onUpdate={signIn} onSignOut={signOut} />}
        {view === 'Settings' && <Settings theme={theme} onTheme={setTheme} />}
      </main>
    </div>
  );
}
