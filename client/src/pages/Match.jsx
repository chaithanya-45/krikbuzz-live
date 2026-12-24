import { useEffect, useState } from 'react';
import { api, liveSocket } from '../api.js';

const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;

export default function Match() {
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [chat, setChat] = useState([]);
  const [board, setBoard] = useState([]);
  const [summary, setSummary] = useState(null);
  const [status, setStatus] = useState('Connecting…');
  const [notice, setNotice] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [text, setText] = useState('');

  const refresh = () => api('/matches/demo').then((d) => setMatch(d.match));
  const fail = (err) => setNotice(err.message);

  useEffect(() => {
    let close;
    let gone = false;
    (async () => {
      const { match } = await api('/matches/demo');
      const [{ messages }, { leaderboard }] = await Promise.all([
        api('/matches/demo/chat'), api('/matches/demo/leaderboard'),
      ]);
      if (gone) return;
      setMatch(match);
      setSummary(match.summary);
      setChat(messages);
      setBoard(leaderboard);
      close = liveSocket(Math.max(0, match.lastSeq - 30), (m) => {
        if (m.type === 'ball') {
          setBalls((old) => (old.some((b) => b.seq === m.seq) ? old : [m, ...old].slice(0, 60)));
          if (m.startedOver || m.overComplete) refresh().catch(fail);
        }
        if (m.type === 'commentary') {
          setBalls((old) => old.map((b) => (b.seq === m.seq ? { ...b, commentary: m.commentary } : b)));
        }
        if (m.type === 'chat') setChat((old) => [...old, m].slice(-50));
        if (m.type === 'leaderboard') setBoard(m.leaderboard);
        if (m.type === 'summary') setSummary(m.summary);
      }, setStatus);
    })().catch(fail);
    return () => {
      gone = true;
      close?.();
    };
  }, []);

  if (!match) return <p role="status">{notice || 'Loading match…'}</p>;
  const score = balls[0]?.score || match.score;
  const open = match.prediction;

  async function predict(bucket) {
    try {
      await api('/matches/demo/predictions', { innings: open.innings, over: open.over, bucket });
      setNotice(`Saved ${bucket} for over ${open.over}`);
    } catch (err) {
      fail(err);
      refresh().catch(fail);
    }
  }

  async function send(event) {
    event.preventDefault();
    try {
      await api('/matches/demo/chat', { text });
      setText('');
      setNotice('');
    } catch (err) {
      fail(err);
    }
  }

  async function ask(q) {
    if (!q.trim()) return;
    setAnswer('Checking the ball data…');
    try {
      setAnswer((await api('/matches/demo/ask', { question: q })).answer);
    } catch (err) {
      setAnswer(err.message);
    }
  }

  function listen() {
    const mic = new Speech();
    mic.lang = 'en-IN';
    mic.onresult = (e) => {
      const said = e.results[0][0].transcript;
      setQuestion(said);
      ask(said);
    };
    mic.onerror = () => setNotice('Could not hear you');
    mic.start();
  }

  return (
    <>
      <section aria-label="Scoreboard">
        <p className="muted">{match.title} · {status}</p>
        <p className="score">{score.battingShort} {score.runs}/{score.wickets} <small>({score.overs})</small></p>
        <p>Run rate {score.runRate}{score.need > 0 && ` · Need ${score.need} from ${score.ballsLeft} balls`}</p>
      </section>
      {notice && <p role="alert">{notice}</p>}

      <section>
        <h2>Predict</h2>
        {open.open ? (
          <>
            <p>Runs in over {open.over}?</p>
            <div className="row">{['0-5', '6-10', '11+'].map((b) => <button key={b} onClick={() => predict(b)}>{b}</button>)}</div>
          </>
        ) : <p>Predictions are closed for now.</p>}
      </section>

      <section>
        <h2>Ball by ball</h2>
        {balls.length === 0 && <p>Waiting for the next ball…</p>}
        <ul className="feed" aria-live="polite">
          {balls.map((b) => (
            <li key={b.seq}>
              <strong className="badge">{b.label}</strong>
              <span><small>Over {b.over}{b.ballInOver ? `.${b.ballInOver}` : ''}</small><br />{b.commentary}</span>
            </li>
          ))}
        </ul>
      </section>

      {summary && (
        <section>
          <h2>Innings {summary.innings} summary</h2>
          <ul>{summary.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
        </section>
      )}

      <section>
        <h2>Ask the match</h2>
        <form className="row" onSubmit={(e) => { e.preventDefault(); ask(question); }}>
          <input aria-label="Your question" placeholder="Who is the top scorer?" value={question} onChange={(e) => setQuestion(e.target.value)} />
          <button>Ask</button>
          {Speech && <button type="button" onClick={listen}>Speak</button>}
        </form>
        <p aria-live="polite">{answer}</p>
      </section>

      <section>
        <h2>Leaderboard</h2>
        {board.length === 0 ? <p>No points yet.</p> : <ol>{board.map((r) => <li key={r.userId}>{r.name}: {r.points}</li>)}</ol>}
      </section>

      <section>
        <h2>Fan chat</h2>
        {chat.length === 0 && <p>Be the first to say something.</p>}
        <ul className="chat" aria-live="polite">{chat.map((m, i) => <li key={i}><strong>{m.name}:</strong> {m.text}</li>)}</ul>
        <form className="row" onSubmit={send}>
          <input aria-label="Chat message" maxLength="300" required value={text} onChange={(e) => setText(e.target.value)} />
          <button>Send</button>
        </form>
      </section>
    </>
  );
}
