import { useState } from 'react';
import Login from './pages/Login.jsx';
import Match from './pages/Match.jsx';

function savedUser() {
  try {
    return JSON.parse(localStorage.getItem('user'));
  } catch {
    return null;
  }
}

export default function App() {
  const [user, setUser] = useState(savedUser);
  const signIn = ({ token, user }) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    setUser(user);
  };
  const signOut = () => {
    localStorage.clear();
    setUser(null);
  };
  return (
    <main>
      <header>
        <h1>Krikbuzz Live</h1>
        {user && <button onClick={signOut}>Log out {user.name}</button>}
      </header>
      {user ? <Match /> : <Login onDone={signIn} />}
    </main>
  );
}
