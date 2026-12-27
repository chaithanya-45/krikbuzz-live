import { useEffect, useState } from 'react';
import { api } from '../api.js';


// "A vs B, 3rd T20I, ..." gives ['A', 'B'].
const teamsOf = (name) => name.split(',')[0].split(' vs ');

function Versus({ match }) {
  return (
    <div className="versus">
      {teamsOf(match.name).map((team) => {
        const innings = match.score.filter((x) => x.inning.toLowerCase().startsWith(team.toLowerCase()));
        return (
          <div key={team}>
            <strong>{team}</strong>
            {innings.length === 0 && <p className="muted">No score</p>}
            {innings.map((x) => <p key={x.inning}><b>{x.r}/{x.w}</b> ({x.o} ov)</p>)}
          </div>
        );
      })}
    </div>
  );
}

export default function Matches({ onDemo }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState(null);

  const [search, setSearch] = useState('');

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
        <Versus match={match} />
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
      <input className="search" type="search" aria-label="Search matches" placeholder="Search team or ground" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="matches">
        {data?.matches.filter((m) => `${m.name} ${m.venue}`.toLowerCase().includes(search.toLowerCase())).map((m) => (
          <button className="match-card" key={m.id} onClick={() => setPicked(m.id)}>
            <span className="row between"><small>{m.type}</small><span className="badge">{m.ended ? 'RESULT' : 'LIVE'}</span></span>
            <strong>{m.name}</strong>
            <Versus match={m} />
            <small>{m.status}</small>
          </button>
        ))}
      </div>
    </section>
  );
}