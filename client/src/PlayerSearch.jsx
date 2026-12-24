import { useEffect, useState } from 'react';
import { api } from './api.js';
import PlayerDetails from './PlayerDetails.jsx';

export default function PlayerSearch({ card, seq }) {
  const [players, setPlayers] = useState([]);
  const [innings, setInnings] = useState([]);
  const [query, setQuery] = useState('');

  useEffect(() => {
    api('/matches/demo/players').then((d) => setPlayers(d.players)).catch(() => {});
  }, []);
  useEffect(() => {
    if (card && query) api('/matches/demo/scorecard').then((d) => setInnings(d.scorecard)).catch(() => {});
  }, [card, query, seq]);

  const [world, setWorld] = useState([]);
  const [note, setNote] = useState('');
  const [openId, setOpenId] = useState(null);

  // Waits for a pause in typing, and ignores replies for an older search.
  useEffect(() => {
    const name = query.trim();
    setWorld([]);
    if (name.length < 3) return setNote('');
    const stop = new AbortController();
    setNote('Searching…');
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({
        action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: `${name} cricketer`,
        gsrlimit: '15', prop: 'description|pageimages|info', inprop: 'url', piprop: 'thumbnail', pithumbsize: '96', pilimit: '15',
      });
      try {
        const res = await fetch(`https://en.wikipedia.org/w/api.php?${params}`, { signal: stop.signal });
        const data = await res.json();
        const hits = Object.values(data.query?.pages || {})
          .filter((p) => /cricket(er| player| umpire)/i.test(p.description || ''))
          .sort((a, b) => a.index - b.index).slice(0, 8);
        setWorld(hits);
        setNote(hits.length ? '' : 'No cricketer found with that name.');
      } catch (err) {
        if (err.name !== 'AbortError') setNote('World search needs a connection. Try again.');
      }
    }, 400);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [query]);

  const q = query.trim().toLowerCase();
  const found = q ? players.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 8) : [];
  const figures = (name) => {
    const bat = innings.flatMap((i) => i.batters).find((b) => b.name === name);
    const bowl = innings.flatMap((i) => i.bowlers).find((b) => b.name === name);
    return [
      bat && `${bat.runs} runs off ${bat.balls} balls`,
      bowl && `${bowl.wickets} wickets for ${bowl.runs} in ${bowl.overs} overs`,
    ].filter(Boolean).join(', ') || 'Has not batted or bowled yet';
  };

  return (
    <section>
      <h2>Find a player</h2>
      <input type="search" aria-label="Player name" placeholder="Type a name, such as Warner" value={query} onChange={(e) => { setQuery(e.target.value); setOpenId(null); }} style={{ width: '100%' }} />
      <div aria-live="polite">
        {found.length > 0 && <h3>In this match</h3>}
        {found.map((p) => (
          <p key={p.name}><strong>{p.name}</strong> <small>{p.team}</small><br />{figures(p.name)}</p>
        ))}
        {openId && <PlayerDetails id={openId} onClose={() => setOpenId(null)} />}
        {!openId && world.length > 0 && <h3>Cricketers worldwide</h3>}
        {!openId && world.map((p) => (
          <p key={p.pageid} className="row" style={{ flexWrap: 'nowrap' }}>
            {p.thumbnail && <img src={p.thumbnail.source} alt="" width="48" height="48" style={{ objectFit: 'cover', borderRadius: '50%' }} />}
            <span><button onClick={() => setOpenId(p.pageid)}>{p.title}</button><br /><small>{p.description}</small></span>
          </p>
        ))}
        {!openId && world.length > 0 && <small>From Wikipedia</small>}
        {note && <p>{note}</p>}
      </div>
    </section>
  );
}
