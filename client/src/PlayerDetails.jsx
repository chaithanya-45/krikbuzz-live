import { useEffect, useState } from 'react';

const get = async (params) => {
  const query = new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params });
  const res = await fetch(`https://en.wikipedia.org/w/api.php?${query}`);
  return res.json();
};

// Reads the profile box as plain text only, so no outside HTML is put on the page.
function infoboxRows(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('style, sup').forEach((node) => node.remove());
  return [...doc.querySelectorAll('.infobox tr')]
    .filter((row) => !row.querySelector('table'))
    .map((row) => [...row.children].map((cell) => cell.textContent.replace(/\s+/g, ' ').trim()))
    .filter((cells) => cells.some(Boolean));
}

export default function PlayerDetails({ id, onClose }) {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    setProfile(null);
    setError('');
    Promise.all([
      get({ action: 'query', pageids: id, prop: 'extracts|info', exintro: '1', explaintext: '1', inprop: 'url' }),
      get({ action: 'parse', pageid: id, prop: 'text', section: '0' }),
    ])
      .then(([info, page]) => {
        if (current) setProfile({ ...info.query.pages[0], rows: infoboxRows(page.parse.text) });
      })
      .catch(() => current && setError('Could not load this profile. Check your connection.'));
    return () => { current = false; };
  }, [id]);

  return (
    <div aria-live="polite">
      <button onClick={onClose}>Back to results</button>
      {error && <p role="alert">{error}</p>}
      {!profile && !error && <p>Loading profile…</p>}
      {profile && (
        <>
          <h3>{profile.title}</h3>
          <p style={{ whiteSpace: 'pre-line' }}>{profile.extract}</p>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <tbody>
                {profile.rows.map((cells, i) => (
                  <tr key={i}>
                    {cells.map((text, j) => (j === 0
                      ? <th key={j} colSpan={cells.length === 1 ? 8 : 1}>{text}</th>
                      : <td key={j}>{text}</td>))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small>Text from Wikipedia (CC BY-SA)</small>
        </>
      )}
    </div>
  );
}
