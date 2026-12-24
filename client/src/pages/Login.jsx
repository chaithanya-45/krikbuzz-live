import { useState } from 'react';
import { api } from '../api.js';

export default function Login({ onDone }) {
  const [signup, setSignup] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = Object.fromEntries(new FormData(event.target));
    try {
      onDone(await api(signup ? '/auth/signup' : '/auth/login', form));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <section>
      <h2>{signup ? 'Sign up' : 'Log in'}</h2>
      <form className="stack" onSubmit={submit}>
        {signup && <label>Name<input name="name" required /></label>}
        <label>Email<input name="email" type="email" required /></label>
        <label>Password<input name="password" type="password" minLength="6" required /></label>
        <button disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Log in'}</button>
      </form>
      {error && <p role="alert">{error}</p>}
      <button className="link" onClick={() => setSignup(!signup)}>
        {signup ? 'I already have an account' : 'Create a new account'}
      </button>
    </section>
  );
}
