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
        <p className="muted">Updated about every 30 minutes. Data from CricketData.org.</p>
      </section>
    );
  }

  return (
    <section>
      <h2>Matches</h2>
      <button className="more" onClick={onDemo}>Demo: India vs Australia (ball by ball, predictions, chat)</button>
      <h2>Real matches in India</h2>
      {!data && !error && <p role="status">Loading matches…</p>}
      {(error || data?.error) && <p role="alert">{error || data.error}</p>}
      {data && !data.error && data.matches.length === 0 && <p>No recent matches in India found.</p>}
      <div className="matches">
        {data?.matches.map((m) => (
          <button className="match-card" key={m.id} onClick={() => setPicked(m.id)}>
            <span className="row between"><small>{m.type}</small><span className="badge">{m.ended ? 'RESULT' : 'LIVE'}</span></span>
            <strong>{m.name}</strong>
            {m.score.map((x) => <span key={x.inning}>{scoreLine(x)}</span>)}
            <small>{m.status}</small>
          </button>
        ))}
      </div>
    </section>
  );
}