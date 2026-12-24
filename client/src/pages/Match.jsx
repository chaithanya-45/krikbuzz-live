import { Fragment, useEffect, useState } from 'react';
import { api, liveSocket } from '../api.js';
import Scorecard from '../Scorecard.jsx';
import Alerts from '../Alerts.jsx';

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

  const [tab, setTab] = useState('Live');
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

  if (!match) {
    return notice ? (
      <section role="alert">
        <p>Could not load the match: {notice}</p>
        <button onClick={() => location.reload()}>Try again</button>
      </section>
    ) : <p role="status">Loading match…</p>;
  }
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

  const last = balls[0];
  const thisOver = last
    ? balls.filter((b) => b.cycle === last.cycle && b.innings === last.innings && b.over === last.over).reverse()
    : [];
  const tone = (label) => (label === 'W' ? 'out' : label === '4' || label === '6' ? 'big' : '');

  return (
    <>
      <section className="hero" aria-label="Scoreboard">
        <p className="row between"><span>{match.title} · T5</span><span className="pill">{status}</span></p>
        <p className="team">{score.battingTeam}</p>
        <p className="score">{score.runs}/{score.wickets} <small>{score.overs} ov</small></p>
        <p>CRR {score.runRate}{score.target ? ` · Target ${score.target}` : ''}{score.need > 0 ? ` · Need ${score.need} off ${score.ballsLeft}` : ''}</p>
        {last && <p>🏏 {last.batsman} · 🎯 {last.bowler}</p>}
        <div className="row" aria-label="This over">
          {thisOver.map((b) => <span key={b.seq} className={`ball ${tone(b.label)}`}>{b.label}</span>)}
        </div>
      </section>
      {notice && <p role="alert">{notice}</p>}

      <Alerts />

      <nav className="tabs" aria-label="Match sections">
        {['Live', 'Card', 'Predict', 'Ask', 'Chat'].map((t) => (
          <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => { setTab(t); setNotice(''); }}>{t}</button>
        ))}
      </nav>

      {tab === 'Live' && (
        <section>
          {balls.length === 0 && <p>Waiting for the next ball…</p>}
          <ul className="feed" aria-live="polite">
            {balls.map((b, i) => {
              const prev = balls[i - 1];
              const newInnings = prev && (prev.innings !== b.innings || prev.cycle !== b.cycle);
              return (
                <Fragment key={b.seq}>
                  {newInnings && <li className="divider">{b.score.battingTeam} innings</li>}
                  <li>
                    <span className={`ball ${tone(b.label)}`}>{b.label}</span>
                    <span><small>{b.score.overs} ov · {b.score.battingShort} {b.score.runs}/{b.score.wickets}</small><br />{b.commentary}</span>
                  </li>
                </Fragment>
              );
            })}
          </ul>
          {summary && (
            <>
              <h2>Last completed innings</h2>
              <ul>{summary.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
            </>
          )}
        </section>
      )}

      <Scorecard visible={tab === 'Card'} seq={balls[0]?.seq} />

      {tab === 'Predict' && (
        <>
          <section>
            <h2>{open.open ? `Runs in over ${open.over}?` : 'Predictions are closed'}</h2>
            <p className="muted">10 points for the right range, 3 for the next one.</p>
            {open.open && <div className="row">{['0-5', '6-10', '11+'].map((b) => <button className="choice" key={b} onClick={() => predict(b)}>{b}</button>)}</div>}
          </section>
          <section>
            <h2>Leaderboard</h2>
            {board.length === 0 ? <p>No points yet.</p> : <ol>{board.map((r) => <li key={r.userId}>{r.name} — {r.points} pts</li>)}</ol>}
          </section>
        </>
      )}

      {tab === 'Ask' && (
        <section>
          <h2>Ask the match</h2>
          <div className="row">
            {['What is the score?', 'Who is the top scorer?', 'What was the last wicket?'].map((q) => (
              <button key={q} onClick={() => { setQuestion(q); ask(q); }}>{q}</button>
            ))}
          </div>
          <form className="row" onSubmit={(e) => { e.preventDefault(); ask(question); }}>
            <input aria-label="Your question" placeholder="Ask about this match" value={question} onChange={(e) => setQuestion(e.target.value)} />
            <button>Ask</button>
            {Speech && <button type="button" onClick={listen}>🎤 Speak</button>}
          </form>
          <p aria-live="polite">{answer}</p>
        </section>
      )}

      {tab === 'Chat' && (
        <section>
          <h2>Fan chat</h2>
          {chat.length === 0 && <p>Be the first to say something.</p>}
          <ul className="chat" aria-live="polite">{chat.map((m, i) => <li key={i}><strong>{m.name}:</strong> {m.text}</li>)}</ul>
          <form className="row" onSubmit={send}>
            <input aria-label="Chat message" maxLength="300" required value={text} onChange={(e) => setText(e.target.value)} />
            <button>Send</button>
          </form>
        </section>
      )}
    </>
  );
}
