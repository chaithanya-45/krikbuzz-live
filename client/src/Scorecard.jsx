import { useEffect, useState } from 'react';
import { api } from './api.js';

export default function Scorecard({ visible, seq }) {
  const [card, setCard] = useState(null);
  const [error, setError] = useState('');

  // Loaded once even when hidden, so the offline copy exists; then kept fresh while open.
  useEffect(() => {
    if (!visible && card) return;
    api('/matches/demo/scorecard')
      .then((d) => { setCard(d.scorecard); setError(''); })
      .catch((err) => setError(err.message));
  }, [visible, seq]);

  if (!visible) return null;
  if (!card) return <p role="status">{error || 'Loading scorecard…'}</p>;
  if (card.length === 0) return <p>No balls bowled yet.</p>;

  return card.map((inn) => (
    <section key={inn.innings}>
      <h2>{inn.team} {inn.total} ({inn.overs} ov) · Extras {inn.extras}</h2>
      <table>
        <thead><tr><th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th></tr></thead>
        <tbody>{inn.batters.map((b) => (
          <tr key={b.name}><td>{b.name}{b.out ? '' : ' *'}</td><td>{b.runs}</td><td>{b.balls}</td><td>{b.fours}</td><td>{b.sixes}</td></tr>
        ))}</tbody>
      </table>
      <table>
        <thead><tr><th>Bowler</th><th>O</th><th>R</th><th>W</th></tr></thead>
        <tbody>{inn.bowlers.map((b) => (
          <tr key={b.name}><td>{b.name}</td><td>{b.overs}</td><td>{b.runs}</td><td>{b.wickets}</td></tr>
        ))}</tbody>
      </table>
    </section>
  ));
}
