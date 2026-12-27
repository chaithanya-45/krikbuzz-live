import { useEffect, useState } from 'react';
import { api } from '../api.js';

const scoreLine = (s) => `${s.inning}: ${s.r}/${s.w} (${s.o})`;

export default function Matches({ onDemo }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState(null);

  useEffect(() => {
    api('/live').then(setData).catch((err) => setError(err.message));
  }, []);

  const match = data?.matches.find((m) => m.id === picked);
  if (match) {
    return (
      <section>
        <button onClick={() => setPicked(null)}>Back to matches</button>
        <h2>{match.name}</h2>
        <p>{match.venue}</p>
        <p><strong>{match.status}</strong></p>
        {match.score.length === 0 ? <p>No score yet.</p> : match.score.map((s) => <p key={s.inning}>{scoreLine(s)}</p>)}
        <p className="muted">Updated about every 15 minutes. Data from CricketData.org.</p>
      </section>
    );
  }

  return (
    <section>
      <h2>Matches</h2>
      <button className="more" onClick={onDemo}>Demo: India vs Australia (ball by ball, predictions, chat)</button>
      <h2>Real matches</h2>
      {!data && !error && <p role="status">Loading matches…</p>}
      {(error || data?.error) && <p role="alert">{error || data.error}</p>}
      {data && !data.error && data.matches.length === 0 && <p>No current matches.</p>}
      {data?.matches.map((m) => (
        <button className="more" key={m.id} onClick={() => setPicked(m.id)}>
          {m.name}
          <br />
          <small>{m.status}</small>
        </button>
      ))}
    </section>
  );
}
