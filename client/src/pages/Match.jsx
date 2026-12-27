import { Fragment, useEffect, useState } from 'react';
import { api, liveSocket } from '../api.js';
import PlayerSearch from '../PlayerSearch.jsx';
import Delivery from '../Delivery.jsx';
import Scorecard from '../Scorecard.jsx';

const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;

export default function Match({ tab }) {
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

  useEffect(() => setNotice(''), [tab]);
  const [shown, setShown] = useState(12);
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
      close = liveSocket(Math.max(0, match.lastSeq - 110), (m) => {
        if (m.type === 'ball') {
          setBalls((old) => (old.some((b) => b.seq === m.seq) ? old : [m, ...old].slice(0, 120)));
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
  const inningsBalls = last ? balls.filter((b) => b.cycle === last.cycle && b.innings === last.innings) : [];
  const overBalls = (over) => inningsBalls.filter((b) => b.over === over).reverse();
  const overs = last ? [['This over', last.over], ['Last over', last.over - 1]] : [];
  const tone = (label) => (label === 'W' ? 'out' : label === '4' ? 'four' : label === '6' ? 'six' : '');
  const shout = { W: 'Wicket!', 4: 'Four!', 6: 'Six!' }[last?.label];
  const sum = (list, key) => list.reduce((total, b) => total + (b[key] || 0), 0);

  const batters = last
    ? [last.batsman, last.nonStriker].filter((n) => n && n !== last.dismissed).map((name) => {
      const faced = inningsBalls.filter((b) => b.batsman === name);
      return { name, runs: sum(faced, 'runsOffBat'), balls: faced.filter((b) => b.legal || b.extraType === 'noball').length };
    })
    : [];
  const spell = inningsBalls.filter((b) => b.bowler === last?.bowler);
  const legal = spell.filter((b) => b.legal).length;
  const figures = `${spell.filter((b) => b.wicket && b.wicketType !== 'run out').length}-${sum(spell, 'total')}`;
  const chased = score.target ? Math.min(100, Math.round((score.runs / score.target) * 100)) : null;

  return (
    <>
      {tab === 'Live' && (
      <section className="board" aria-label="Scoreboard">
        {shout && <p key={last.seq} className={`flash ${tone(last.label)}`} aria-hidden="true">{shout}</p>}
        <p className="row between"><span>{match.title}, {match.venue}</span><span className={`live ${status === 'Live' ? 'on' : ''}`}>{status}</span></p>
        <p className="team">{score.battingTeam}</p>
        <p className="score">{score.runs}<i>/{score.wickets}</i> <small>{score.overs} overs</small></p>
        <p>Run rate {score.runRate}{score.need > 0 && <strong> · {score.need} needed from {score.ballsLeft} balls</strong>}</p>
        {chased !== null && (
          <div className="chase" role="progressbar" aria-label={`Chasing ${score.target}`} aria-valuenow={chased} aria-valuemin="0" aria-valuemax="100">
            <span style={{ width: `${chased}%` }} />
          </div>
        )}
        {last && (
          <div className="crease">
            <div>{batters.map((b, i) => <p key={b.name} className="row between"><span>{b.name}{i === 0 ? ' *' : ''}</span><span><b>{b.runs}</b> ({b.balls})</span></p>)}</div>
            <div><p className="row between"><span>{last.bowler}</span><span><b>{figures}</b> ({Math.floor(legal / 6)}.{legal % 6})</span></p></div>
          </div>
        )}
        {last && <Delivery ball={last} />}
        {overs.filter(([, over]) => over > 0).map(([title, over]) => (
          <div className="row" key={title}>
            <small className="over-name">{title}</small>
            {overBalls(over).map((b) => <span key={b.seq} className={`ball ${tone(b.label)}`}>{b.label}</span>)}
            <b>{sum(overBalls(over), 'total')} {sum(overBalls(over), 'total') === 1 ? 'run' : 'runs'}</b>
          </div>
        ))}
      </section>
      )}
      {notice && <p className="notice" role="alert">{notice}</p>}

      <div className="wrap" data-tab={tab}>
        <div>
          <section className="pane p-Live">
            {balls.length === 0 && <p>Waiting for the next ball…</p>}
            <ul className="feed" aria-live="polite">
              {balls.slice(0, shown).map((b, i) => {
                const prev = balls[i - 1];
                const newInnings = prev && (prev.innings !== b.innings || prev.cycle !== b.cycle);
                return (
                  <Fragment key={b.seq}>
                    {newInnings && <li className="divider">{b.score.battingTeam} innings</li>}
                    <li className={tone(b.label)}>
                      <span className={`ball ${tone(b.label)}`}>{b.label}</span>
                      <span><small>{b.score.overs} overs, {b.score.battingShort} {b.score.runs}/{b.score.wickets}</small><br />{b.commentary}</span>
                    </li>
                  </Fragment>
                );
              })}
            </ul>
            {balls.length > shown && <button className="more" onClick={() => setShown(shown + 12)}>Show more</button>}
            {shown > 12 && <button className="more" onClick={() => setShown(12)}>Show less</button>}
            {summary && (
              <>
                <h2>Last completed innings</h2>
                <ul>{summary.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
              </>
            )}
          </section>
          <div className="pane p-Scorecard"><Scorecard visible={tab === 'Scorecard'} seq={balls[0]?.seq} /></div>
          <div className="pane p-Players"><PlayerSearch card={tab === 'Players'} seq={balls[0]?.seq} /></div>
          <section className="pane p-Predict">
            <h2>{open.open ? `Runs in over ${open.over}?` : 'Predictions are closed'}</h2>
            <p className="muted">10 points for the right range, 3 for the next one.</p>
            {open.open && <div className="row">{['0-5', '6-10', '11+'].map((b) => <button className="choice" key={b} onClick={() => predict(b)}>{b}</button>)}</div>}
            <h2>Leaderboard</h2>
            {board.length === 0 ? <p>No points yet. Make the first pick.</p> : <ol>{board.map((r) => <li key={r.userId}>{r.name}: <b>{r.points}</b></li>)}</ol>}
          </section>
          <section className="pane p-Ask">
            <h2>Ask the match</h2>
            <div className="row">
              {['What is the score?', 'Who is the top scorer?', 'What was the last wicket?'].map((q) => (
                <button className="chip" key={q} onClick={() => { setQuestion(q); ask(q); }}>{q}</button>
              ))}
            </div>
            <form className="row" onSubmit={(e) => { e.preventDefault(); ask(question); }}>
              <input aria-label="Your question" placeholder="Ask about this match" value={question} onChange={(e) => setQuestion(e.target.value)} />
              <button className="choice">Ask</button>
              {Speech && <button type="button" onClick={listen}>Speak</button>}
            </form>
            <p aria-live="polite">{answer}</p>
          </section>
          <section className="pane p-Chat">
            <h2>Fan chat</h2>
            {chat.length === 0 && <p>Be the first to say something.</p>}
            <ul className="chat" aria-live="polite">{chat.map((m, i) => <li key={i}><strong>{m.name}</strong> {m.text}</li>)}</ul>
            <form className="row" onSubmit={send}>
              <input aria-label="Chat message" maxLength="300" required value={text} onChange={(e) => setText(e.target.value)} />
              <button className="choice">Send</button>
            </form>
          </section>
        </div>
      </div>
    </>
  );
}
