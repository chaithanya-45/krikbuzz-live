import { SIDES, formatOvers, projectScore, usesOnlyTheseNames, usesOnlyTheseNumbers } from './cricket.js';
import { activeProvider, complete } from './llm.js';

const REFUSE =
  "I don't have that in the live ball feed, so I won't guess. Ask for the score, the top scorer, wickets, the run rate, who is bowling, the partnership, extras, or the prediction leaders.";

function normalise(question) {
  return String(question || '')
    .toLowerCase()
    .replace(/[^a-z0-9+\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function mentionedPlayer(question) {
  const raw = String(question || '');
  const q = raw.toLowerCase();
  for (const side of Object.values(SIDES)) {
    for (const name of side.players) {
      if (q.includes(name.toLowerCase())) return name;
    }
  }
  const lastNames = new Map();
  for (const side of Object.values(SIDES)) {
    for (const name of side.players) {
      const last = name.split(' ').at(-1);
      if (!last || last.length < 4) continue;
      const list = lastNames.get(last.toLowerCase()) || [];
      list.push(name);
      lastNames.set(last.toLowerCase(), list);
    }
  }
  for (const [last, names] of lastNames) {
    if (names.length !== 1) continue;
    if (new RegExp(`\\b${last}\\b`, 'i').test(raw)) return names[0];
  }
  return null;
}

export function detectIntent(question) {
  const q = normalise(question);
  if (!q) return { intent: 'empty' };
  if (/\b(weather|pitch|umpire|crowd|ticket|dream11|highlight package)\b/.test(q)) return { intent: 'refuse' };
  // Questions about other matches or past years are not in this ball feed.
  if (/\b(19|20)\d\d\b|\b(world cup|ipl|yesterday|career|last match)\b/.test(q)) return { intent: 'refuse' };
  if (/\b(who will win|wholl win|who ll win|going to win|gonna win|predict the winner|who wins)\b/.test(q)) {
    return { intent: 'refuse' };
  }
  if (/\bwho will\b|\bwholl\b/.test(q)) return { intent: 'refuse' };
  if (/\bnext ball\b|\bwhat happens next\b/.test(q)) return { intent: 'refuse' };
  const player = mentionedPlayer(question);
  if (player && /\b(run|score|wicket|bowl|how many|figure|did|has|have)\b/.test(q)) {
    return { intent: 'player', player };
  }
  if (/\b(required run rate|required rate|\brrr\b|runs needed|runs to win|need to win|how many (?:more )?to win)\b/.test(q)) {
    return { intent: 'required_rate' };
  }
  if (/\btarget\b/.test(q)) return { intent: 'target' };
  if (/\b(run rate|\brr\b|scoring rate)\b/.test(q)) return { intent: 'run_rate' };
  if (/\b(top scor|most runs|highest scor|leading scor)/.test(q)) return { intent: 'top_scorer' };
  if (/\b(most six|sixes)\b/.test(q)) return { intent: 'sixes' };
  if (/\b(most four|fours|boundaries)\b/.test(q)) return { intent: 'fours' };
  if (/\b(who is bowling|who s bowling|current bowler|bowling now)\b/.test(q)) return { intent: 'current_bowler' };
  if (/\b(who is batting|who s batting|on strike|at the crease|batsmen|batters)\b/.test(q)) {
    return { intent: 'current_batters' };
  }
  if (/\b(last wicket|who got out|who was out|who is out|dismissal)\b/.test(q)) return { intent: 'last_wicket' };
  if (/\b(partnership|stand of)\b/.test(q)) return { intent: 'partnership' };
  if (/\b(extras|wides|no balls|noballs)\b/.test(q)) return { intent: 'extras' };
  if (/\b(leaderboard|prediction|predictor)\b/.test(q)) return { intent: 'leaders' };
  if (/\b(most wickets|wicket taker|bowling figures)\b/.test(q)) return { intent: 'bowlers' };
  if (/\b(how many wickets|wickets so far)\b/.test(q)) return { intent: 'wickets' };
  if (/\b(how many overs|overs left|overs so far)\b/.test(q)) return { intent: 'overs' };
  if (/\b(last over|previous over)\b/.test(q)) return { intent: 'last_over' };
  if (/\b(who is winning|who s winning|match situation)\b/.test(q)) return { intent: 'status' };
  if (/\b(score|how many runs|the total)\b/.test(q)) return { intent: 'score' };
  if (player) return { intent: 'player', player };
  return { intent: 'unknown' };
}

function batterRows(balls) {
  const map = new Map();
  for (const ball of balls) {
    if (!ball.batsman) continue;
    if (!map.has(ball.batsman)) map.set(ball.batsman, { name: ball.batsman, runs: 0, balls: 0, fours: 0, sixes: 0 });
    const row = map.get(ball.batsman);
    row.runs += ball.runsOffBat || 0;
    if (ball.legal || ball.extraType === 'noball') row.balls += 1;
    if (ball.runsOffBat === 4) row.fours += 1;
    if (ball.runsOffBat === 6) row.sixes += 1;
  }
  return [...map.values()].sort((a, b) => b.runs - a.runs || a.balls - b.balls || a.name.localeCompare(b.name));
}

function bowlerRows(balls) {
  const map = new Map();
  for (const ball of balls) {
    if (!ball.bowler) continue;
    if (!map.has(ball.bowler)) map.set(ball.bowler, { name: ball.bowler, wickets: 0, runs: 0, balls: 0 });
    const row = map.get(ball.bowler);
    row.runs += ball.total || 0;
    if (ball.legal) row.balls += 1;
    if (ball.wicket && ball.wicketType !== 'run out' && ball.bowlerCredited !== false) row.wickets += 1;
  }
  return [...map.values()].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs || a.name.localeCompare(b.name));
}

export function buildFacts(live, balls, leaders = []) {
  const inningsBalls = balls.filter((b) => b.innings === live.innings);
  const batters = batterRows(balls);
  const bowlers = bowlerRows(balls);
  let lastWicket = null;
  for (const ball of inningsBalls) {
    if (ball.wicket) {
      lastWicket = {
        name: ball.dismissed,
        bowler: ball.bowler,
        wicketType: ball.wicketType,
        fielder: ball.fielder,
        over: ball.over,
        teamScore: ball.score ? `${ball.score.runs}/${ball.score.wickets}` : null,
      };
    }
  }
  let cut = -1;
  inningsBalls.forEach((ball, index) => {
    if (ball.wicket) cut = index;
  });
  const stand = inningsBalls.slice(cut + 1);
  const side = SIDES[live.batting];
  const bowler = SIDES[live.bowling].bowlers[live.bowlerIndex % SIDES[live.bowling].bowlers.length];
  const latest = inningsBalls.at(-1);
  let lastOver = null;
  if (latest) {
    const over = latest.overComplete ? latest.over : latest.over - 1;
    if (over >= 1) {
      const overBalls = inningsBalls.filter((b) => b.over === over);
      lastOver = { over, runs: overBalls.reduce((sum, b) => sum + (b.total || 0), 0) };
    }
  }
  return {
    score: projectScore(live),
    batters,
    bowlers,
    lastWicket,
    partnership: {
      runs: stand.reduce((sum, b) => sum + (b.total || 0), 0),
      balls: stand.filter((b) => b.legal).length,
      striker: side.players[live.striker],
      nonStriker: side.players[live.nonStriker],
    },
    extras: {
      runs: inningsBalls.reduce((sum, b) => sum + (b.extras || 0), 0),
      wides: inningsBalls.filter((b) => b.extraType === 'wide').length,
      noballs: inningsBalls.filter((b) => b.extraType === 'noball').length,
    },
    sixes: batters.reduce((sum, b) => sum + b.sixes, 0),
    fours: batters.reduce((sum, b) => sum + b.fours, 0),
    lastOver,
    bowler,
    leaders: leaders || [],
  };
}

function lineScore(score) {
  return `${score.battingTeam} are ${score.runs}/${score.wickets} from ${score.overs} overs`;
}

export function answerQuestion(question, facts) {
  const detected = detectIntent(question);
  const intent = detected.intent;
  const score = facts.score;
  let answer = REFUSE;
  let allowModel = false;

  if (intent === 'empty' || intent === 'refuse' || intent === 'unknown') {
    answer = REFUSE;
  } else if (intent === 'score' || intent === 'status') {
    allowModel = true;
    answer = `${lineScore(score)}, run rate ${score.runRate}. ${score.bowlingTeam} are bowling.`;
    if (score.innings === 2 && score.need != null && score.need > 0) {
      answer += ` They need ${score.need} from ${score.ballsLeft} balls.`;
    } else if (intent === 'status' && score.innings === 1) {
      answer = `${score.battingTeam} are batting first at ${score.runs}/${score.wickets}. There is no result yet.`;
    }
  } else if (intent === 'run_rate') {
    allowModel = true;
    answer = `The run rate is ${score.runRate} from ${score.overs} overs.`;
  } else if (intent === 'required_rate' || intent === 'target') {
    allowModel = true;
    if (score.target == null) {
      answer = `There is no target yet. ${lineScore(score)}.`;
    } else if (score.need != null && score.need <= 0) {
      answer = `The target of ${score.target} has been reached.`;
    } else {
      answer = `The target is ${score.target}. ${score.battingTeam} need ${score.need} runs from ${score.ballsLeft} balls`;
      answer += score.requiredRate == null ? '.' : `, required rate ${score.requiredRate}.`;
    }
  } else if (intent === 'wickets') {
    allowModel = true;
    answer = `${score.wickets} wickets have fallen. ${lineScore(score)}.`;
  } else if (intent === 'overs') {
    allowModel = true;
    answer = `${score.overs} overs have been bowled in this innings.`;
    if (score.ballsLeft != null) answer += ` ${score.ballsLeft} balls are left.`;
  } else if (intent === 'top_scorer') {
    allowModel = true;
    const top = facts.batters.filter((b) => b.runs > 0);
    if (!top.length) answer = 'No batter has scored a run in this match yet.';
    else {
      const best = top[0].runs;
      const names = top.filter((b) => b.runs === best).map((b) => b.name);
      if (names.length > 1) answer = `${names.join(' and ')} are level on ${best} runs.`;
      else answer = `${names[0]} is the top scorer with ${best} runs off ${top[0].balls} balls.`;
    }
  } else if (intent === 'sixes' || intent === 'fours') {
    allowModel = true;
    const key = intent === 'sixes' ? 'sixes' : 'fours';
    const word = intent === 'sixes' ? 'six' : 'four';
    const ranked = [...facts.batters].filter((b) => b[key] > 0).sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name));
    const total = facts[key];
    if (!ranked.length) answer = `There has not been a ${word} in this match.`;
    else {
      const best = ranked[0][key];
      const names = ranked.filter((b) => b[key] === best).map((b) => b.name);
      answer = `${names.join(' and ')} ${names.length > 1 ? 'have' : 'has'} hit ${best} ${word}${best === 1 ? '' : 's'}. ${total} ${word}${total === 1 ? '' : 's'} in this match.`;
    }
  } else if (intent === 'bowlers') {
    allowModel = true;
    const top = facts.bowlers.filter((b) => b.wickets > 0);
    if (!top.length) answer = 'No bowler has taken a wicket in this match yet.';
    else {
      const row = top[0];
      answer = `${row.name} has the most wickets: ${row.wickets} for ${row.runs} from ${formatOvers(row.balls)} overs.`;
    }
  } else if (intent === 'current_bowler') {
    allowModel = true;
    answer = `${facts.bowler} is bowling to ${facts.partnership.striker}.`;
  } else if (intent === 'current_batters') {
    allowModel = true;
    answer = `${facts.partnership.striker} is on strike and ${facts.partnership.nonStriker} is at the other end.`;
  } else if (intent === 'last_wicket') {
    allowModel = true;
    const w = facts.lastWicket;
    if (!w) answer = 'No wicket has fallen in this innings.';
    else {
      const how = w.wicketType === 'caught' && w.fielder ? `caught by ${w.fielder}` : w.wicketType;
      answer = `${w.name} was out, ${how}, off ${w.bowler}${w.teamScore ? ` at ${w.teamScore}` : ''} in over ${w.over}.`;
    }
  } else if (intent === 'partnership') {
    allowModel = true;
    const p = facts.partnership;
    answer = `${p.striker} and ${p.nonStriker} have added ${p.runs} runs off ${p.balls} balls.`;
  } else if (intent === 'extras') {
    allowModel = true;
    const e = facts.extras;
    answer = `This innings has ${e.runs} extra runs, from ${e.wides} wides and ${e.noballs} no-balls.`;
  } else if (intent === 'last_over') {
    allowModel = true;
    if (!facts.lastOver) answer = 'No completed over yet in this innings.';
    else answer = `Over ${facts.lastOver.over} went for ${facts.lastOver.runs} runs.`;
  } else if (intent === 'leaders') {
    allowModel = true;
    const top = facts.leaders?.[0];
    if (!top || !top.points) answer = 'Nobody has prediction points in this match yet.';
    else answer = `${top.name} leads the prediction board with ${top.points} points.`;
  } else if (intent === 'player') {
    allowModel = true;
    const batter = facts.batters.find((b) => b.name === detected.player);
    const bowler = facts.bowlers.find((b) => b.name === detected.player);
    if (!batter && !bowler) answer = `${detected.player} has not batted or bowled in this match yet.`;
    else {
      const parts = [];
      if (batter) parts.push(`${detected.player} has ${batter.runs} runs off ${batter.balls} balls in this match.`);
      else parts.push(`${detected.player} has not batted in this match yet.`);
      if (bowler && bowler.balls) {
        parts.push(`With the ball: ${bowler.wickets} wickets for ${bowler.runs} runs from ${formatOvers(bowler.balls)} overs.`);
      }
      answer = parts.join(' ');
    }
  }

  return { answer, allowModel };
}

// For unusual wording, the model only picks one of these questions. Code still computes the answer.
const CANONICAL = [
  'what is the score', 'who is the top scorer', 'what is the run rate', 'what is the target',
  'who has the most wickets', 'who is bowling', 'who is batting', 'what was the last wicket',
  'what is the partnership', 'how many extras', 'what happened in the last over',
  'who has hit the most sixes', 'who has hit the most fours', 'who leads the predictions',
];

async function rephraseQuestion(question) {
  if (detectIntent(question).intent !== 'unknown' || !activeProvider()) return question;
  const raw = await complete(
    `Which listed question means the same as the fan's question? Reply with its number only, or 0 if none does.
${CANONICAL.map((q, i) => `${i + 1}. ${q}`).join('\n')}
Fan's question: ${JSON.stringify(question)}`,
    { timeout: 3000, maxTokens: 5 },
  );
  return CANONICAL[parseInt(raw, 10) - 1] || question;
}

export async function answerWithAi(question, facts) {
  const base = answerQuestion(await rephraseQuestion(question), facts);
  if (!base.allowModel || !activeProvider()) return { answer: base.answer };
  const phrased = await complete(
    `Rephrase this cricket answer in one or two plain sentences.
Use only facts already in the answer. Do not add a number, player, team, or event.
Answer: ${base.answer}`,
    { timeout: 4000, maxTokens: 120 },
  );
  const clean = String(phrased || '').trim().replace(/^["']|["']$/g, '');
  if (
    clean &&
    usesOnlyTheseNumbers(clean, base.answer) &&
    usesOnlyTheseNames(clean, base.answer)
  ) {
    return { answer: clean };
  }
  return { answer: base.answer };
}

export function buildInningsSummary(balls) {
  const batters = batterRows(balls);
  const bowlers = bowlerRows(balls);
  const top = batters.find((b) => b.runs > 0);
  const highlight1 = top
    ? `${top.name} made ${top.runs} off ${top.balls}, the top score.`
    : 'No batter scored a run.';
  const overs = new Map();
  for (const ball of balls) {
    const row = overs.get(ball.over) || { over: ball.over, runs: 0 };
    row.runs += ball.total || 0;
    overs.set(ball.over, row);
  }
  const best = [...overs.values()].sort((a, b) => b.runs - a.runs || a.over - b.over)[0];
  const highlight2 = best ? `Over ${best.over} went for ${best.runs}, the most expensive over.` : 'No over was bowled.';
  const taker = bowlers.find((b) => b.wickets > 0);
  const fours = batters.reduce((sum, b) => sum + b.fours, 0);
  const sixes = batters.reduce((sum, b) => sum + b.sixes, 0);
  const highlight3 = taker
    ? `${taker.name} took ${taker.wickets} wicket${taker.wickets === 1 ? '' : 's'} for ${taker.runs}.`
    : `The innings had ${fours} fours and ${sixes} sixes.`;
  const highlights = [highlight1, highlight2, highlight3];
  return { highlights, text: highlights.join(' ') };
}

export async function aiSummary(summary) {
  if (!activeProvider()) return null;
  const raw = await complete(
    `Rewrite these 3 cricket highlights in a lively style. Return exactly 3 lines and nothing else.
Do not add or change any number or name.
${summary.highlights.join('\n')}`,
    { timeout: 5000, maxTokens: 200 },
  );
  const lines = String(raw || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const grounded = lines.length === 3 && lines.every((line, i) =>
    usesOnlyTheseNumbers(line, summary.highlights[i]) && usesOnlyTheseNames(line, summary.highlights[i]));
  return grounded ? { ...summary, highlights: lines, text: lines.join(' '), ai: true } : null;
}

export function buildScorecard(balls) {
  return [...new Set(balls.map((b) => b.innings))].sort().map((innings) => {
    const own = balls.filter((b) => b.innings === innings);
    const last = own.at(-1).score;
    const out = new Set(own.filter((b) => b.wicket).map((b) => b.dismissed));
    return {
      innings,
      team: last.battingTeam,
      total: `${last.runs}/${last.wickets}`,
      overs: last.overs,
      extras: own.reduce((sum, b) => sum + (b.extras || 0), 0),
      batters: batterRows(own).map((b) => ({ ...b, out: out.has(b.name) })),
      bowlers: bowlerRows(own).map((b) => ({ name: b.name, overs: formatOvers(b.balls), runs: b.runs, wickets: b.wickets })),
    };
  });
}
