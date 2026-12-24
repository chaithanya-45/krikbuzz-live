import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function Account({ user, onUpdate, onSignOut }) {
  const [points, setPoints] = useState(0);
  const [message, setMessage] = useState('');

  useEffect(() => {
    api('/matches/demo/leaderboard')
      .then((d) => setPoints(d.leaderboard.find((r) => r.userId === user.id)?.points || 0))
      .catch(() => {});
  }, [user.id]);

  async function save(event, done) {
    event.preventDefault();
    const form = event.target;
    try {
      onUpdate(await api('/account', Object.fromEntries(new FormData(form))));
      setMessage(done);
      if (form.newPassword) form.reset();
    } catch (err) {
      setMessage(err.message);
    }
  }

  return (
    <>
      <section>
        <h2>Account</h2>
        <dl>
          <dt>Name</dt><dd>{user.name}</dd>
          <dt>Email</dt><dd>{user.email}</dd>
          <dt>Role</dt><dd>{user.role === 'admin' ? 'Admin' : 'Fan'}</dd>
          <dt>Prediction points</dt><dd>{points}</dd>
        </dl>
      </section>
      {message && <p className="notice" role="status">{message}</p>}
      <section>
        <h2>Change your name</h2>
        <form className="stack" onSubmit={(e) => save(e, 'Name saved')}>
          <label>Name<input name="name" defaultValue={user.name} maxLength="40" required /></label>
          <button>Save name</button>
        </form>
      </section>
      <section>
        <h2>Change your password</h2>
        <form className="stack" onSubmit={(e) => save(e, 'Password changed')}>
          <label>Current password<input name="currentPassword" type="password" required /></label>
          <label>New password<input name="newPassword" type="password" minLength="6" required /></label>
          <button>Change password</button>
        </form>
      </section>
      <button onClick={onSignOut}>Log out</button>
    </>
  );
}
