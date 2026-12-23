export const SIDES = {
  IND: {
    name: 'India',
    short: 'IND',
    players: [
      'Rohit Sharma',
      'Shubman Gill',
      'Virat Kohli',
      'Suryakumar Yadav',
      'Hardik Pandya',
      'KL Rahul',
      'Ravindra Jadeja',
      'Jasprit Bumrah',
      'Mohammed Siraj',
      'Kuldeep Yadav',
      'Arshdeep Singh',
    ],
    bowlers: [
      'Jasprit Bumrah',
      'Mohammed Siraj',
      'Arshdeep Singh',
      'Kuldeep Yadav',
      'Ravindra Jadeja',
      'Hardik Pandya',
    ],
  },
  AUS: {
    name: 'Australia',
    short: 'AUS',
    players: [
      'Travis Head',
      'David Warner',
      'Steve Smith',
      'Marnus Labuschagne',
      'Glenn Maxwell',
      'Mitchell Marsh',
      'Alex Carey',
      'Pat Cummins',
      'Mitchell Starc',
      'Adam Zampa',
      'Josh Hazlewood',
    ],
    bowlers: [
      'Mitchell Starc',
      'Josh Hazlewood',
      'Pat Cummins',
      'Adam Zampa',
      'Glenn Maxwell',
      'Mitchell Marsh',
    ],
  },
};

export const BUCKETS = ['0-5', '6-10', '11+'];

export function oversPerInnings() {
  const n = Number(process.env.OVERS_PER_INNINGS || 5);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 5;
}

export function ballIntervalMs() {
  const n = Number(process.env.BALL_INTERVAL_MS || 2800);
  if (!Number.isFinite(n) || n < 200) return 2800;
  return Math.min(Math.floor(n), 3000);
}

export function round2(n) {
  return Math.round(n * 100) / 100;
}

export function formatOvers(legalBalls) {
  const balls = Math.max(0, legalBalls | 0);
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

export function runRateOf(runs, legalBalls) {
  if (!legalBalls) return 0;
  const decimal = Math.floor(legalBalls / 6) + (legalBalls % 6) / 6;
  return round2(runs / decimal);
}

export function bucketForRuns(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function pointsFor(predicted, actualRuns) {
  const actual = bucketForRuns(actualRuns);
  const d = Math.abs(BUCKETS.indexOf(predicted) - BUCKETS.indexOf(actual));
  if (d < 0) return 0;
  if (d === 0) return 10;
  if (d === 1) return 3;
  return 0;
}

function other(side) {
  return side === 'IND' ? 'AUS' : 'IND';
}

export function projectScore(live) {
  const maxBalls = oversPerInnings() * 6;
  const runs = live.runs || 0;
  const wickets = live.wickets || 0;
  const legalBalls = live.legalBalls || 0;
  const batting = SIDES[live.batting];
  const bowling = SIDES[live.bowling];
  const score = {
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: runRateOf(runs, legalBalls),
    target: live.target ?? null,
    requiredRate: null,
    need: null,
    ballsLeft: null,
    innings: live.innings,
    batting: live.batting,
    bowling: live.bowling,
    battingTeam: batting.name,
    bowlingTeam: bowling.name,
    battingShort: batting.short,
    bowlingShort: bowling.short,
  };
  if (live.innings === 2 && live.target != null) {
    const need = live.target - runs;
    const ballsLeft = Math.max(0, maxBalls - legalBalls);
    score.need = need;
    score.ballsLeft = ballsLeft;
    if (ballsLeft > 0 && need > 0) score.requiredRate = round2(need / (ballsLeft / 6));
    else score.requiredRate = need <= 0 ? 0 : null;
  }
  return score;
}

export function predictionWindow(live) {
  if (!live || live.inningsComplete) return { open: false };
  const max = oversPerInnings();
  const notStarted = (live.ballsThisOver || 0) === 0;
  const over = notStarted ? live.overNumber : live.overNumber + 1;
  if (!over || over < 1 || over > max) return { open: false };
  return { open: true, innings: live.innings, over, cycle: live.cycle };
}

export function initialLive(options = {}) {
  const firstBatting = options.firstBatting || 'IND';
  const innings = options.innings || 1;
  const batting = innings === 1 ? firstBatting : other(firstBatting);
  const bowling = other(batting);
  return {
    cycle: options.cycle || 1,
    innings,
    firstBatting,
    batting,
    bowling,
    striker: 0,
    nonStriker: 1,
    nextBatter: 2,
    bowlerIndex: 0,
    legalBalls: 0,
    runs: 0,
    wickets: 0,
    legalInOver: 0,
    ballsThisOver: 0,
    overNumber: 1,
    overRuns: 0,
    target: options.target ?? null,
    seed: options.seed || 1,
    extras: 0,
    fours: 0,
    sixes: 0,
    lastWicket: null,
    inningsComplete: false,
    result: null,
    firstInningsRuns: options.firstInningsRuns ?? null,
    banner: options.banner ?? null,
    lastAppliedSeq: options.lastAppliedSeq || 0,
  };
}

export function matchResult(live) {
  const batting = SIDES[live.batting].name;
  const bowling = SIDES[live.bowling].name;
  if (live.target != null && live.runs >= live.target) {
    const left = 10 - live.wickets;
    return `${batting} won by ${left} wicket${left === 1 ? '' : 's'}`;
  }
  if (live.target != null && live.runs === live.target - 1) return 'Match tied';
  const margin = (live.target ?? live.runs + 1) - 1 - live.runs;
  return `${bowling} won by ${margin} run${margin === 1 ? '' : 's'}`;
}

export function startSecondInnings(live) {
  return initialLive({
    cycle: live.cycle,
    seed: live.seed,
    firstBatting: live.firstBatting,
    innings: 2,
    target: live.runs + 1,
    firstInningsRuns: live.runs,
    banner: `${SIDES[live.batting].name} posted ${live.runs}/${live.wickets}. Target ${live.runs + 1}.`,
    lastAppliedSeq: live.lastAppliedSeq,
  });
}

export function startNextCycle(live, resultText) {
  return initialLive({
    cycle: live.cycle + 1,
    seed: live.seed,
    firstBatting: other(live.firstBatting),
    banner: resultText,
    lastAppliedSeq: live.lastAppliedSeq,
  });
}

function swap(s) {
  const t = s.striker;
  s.striker = s.nonStriker;
  s.nonStriker = t;
}

export function ballLabel({ wicket, extraType, total, runsOffBat }) {
  if (wicket) return 'W';
  if (extraType === 'wide') return 'wd';
  if (extraType === 'noball') return runsOffBat ? `${runsOffBat}nb` : 'nb';
  if (!total) return '•';
  return String(total);
}

export function applyDelivery(state, outcome) {
  const s = structuredClone(state);
  const battingSide = SIDES[s.batting];
  const bowlingSide = SIDES[s.bowling];
  const bowler = bowlingSide.bowlers[s.bowlerIndex % bowlingSide.bowlers.length];
  const batsman = battingSide.players[s.striker];
  const nonStriker = battingSide.players[s.nonStriker];
  const over = s.overNumber;
  const startedOver = s.ballsThisOver === 0;

  let runsOffBat = 0;
  let extras = 0;
  let extraType = null;
  let legal = true;
  let wicket = false;
  let wicketType = null;
  let dismissed = null;
  let fielder = null;

  if (outcome.type === 'wide') {
    legal = false;
    extras = 1;
    extraType = 'wide';
  } else if (outcome.type === 'noball') {
    legal = false;
    extras = 1;
    extraType = 'noball';
    runsOffBat = outcome.runsOffBat || 0;
  } else if (outcome.type === 'wicket') {
    legal = true;
    wicket = true;
    wicketType = outcome.wicketType || 'bowled';
    dismissed = batsman;
    fielder = outcome.fielder || null;
  } else {
    runsOffBat = outcome.runs || 0;
  }

  const total = runsOffBat + extras;
  s.runs += total;
  s.extras += extras;
  s.overRuns += total;
  s.ballsThisOver += 1;
  if (runsOffBat === 4) s.fours += 1;
  if (runsOffBat === 6) s.sixes += 1;

  if (legal) {
    s.legalBalls += 1;
    s.legalInOver += 1;
    if (!wicket && runsOffBat % 2 === 1) swap(s);
  } else if (extraType === 'noball' && runsOffBat % 2 === 1) {
    swap(s);
  }

  const ballInOver = legal ? s.legalInOver : null;

  if (wicket) {
    s.wickets += 1;
    s.lastWicket = {
      name: dismissed,
      bowler,
      wicketType,
      fielder,
      over,
      ball: ballInOver,
      teamScore: `${s.runs}/${s.wickets}`,
    };
    if (s.nextBatter < battingSide.players.length) {
      s.striker = s.nextBatter;
      s.nextBatter += 1;
    }
  }

  const maxBalls = oversPerInnings() * 6;
  const inningsOver =
    s.wickets >= 10 ||
    s.legalBalls >= maxBalls ||
    (s.innings === 2 && s.target != null && s.runs >= s.target);

  let overComplete = false;
  if (legal && s.legalInOver === 6) {
    overComplete = true;
    swap(s);
  } else if (inningsOver && s.ballsThisOver > 0) {
    overComplete = true;
  }

  let overRuns = null;
  let overBucket = null;
  if (overComplete) {
    overRuns = s.overRuns;
    overBucket = bucketForRuns(overRuns);
    const closedFullOver = legal && s.legalInOver === 6;
    s.overRuns = 0;
    s.ballsThisOver = 0;
    if (closedFullOver) {
      s.legalInOver = 0;
      s.overNumber += 1;
      s.bowlerIndex += 1;
    }
  }

  if (inningsOver) {
    s.inningsComplete = true;
    if (s.innings === 1) s.firstInningsRuns = s.runs;
    if (s.innings === 2) s.result = matchResult(s);
  }

  const delivery = {
    innings: s.innings,
    cycle: s.cycle,
    over,
    ballInOver,
    legal,
    runsOffBat,
    extras,
    extraType,
    total,
    wicket,
    wicketType,
    batsman,
    nonStriker,
    bowler,
    dismissed,
    fielder,
    bowlerCredited: Boolean(wicket && wicketType !== 'run out'),
    overComplete,
    overRuns,
    overBucket,
    inningsComplete: Boolean(inningsOver),
    startedOver,
    score: projectScore(s),
    label: ballLabel({ wicket, extraType, total, runsOffBat }),
  };

  return { state: s, delivery };
}

function nextSeed(seed) {
  const n = (Math.imul(1664525, seed >>> 0) + 1013904223) >>> 0;
  return n || 1;
}

export function rollFromSeed(seed, live) {
  let s = seed >>> 0 || 1;
  const next = () => {
    s = nextSeed(s);
    return s / 4294967296;
  };
  const v = next();
  let outcome;
  if (v < 0.06) outcome = { type: 'wide' };
  else if (v < 0.09) {
    const hit = next();
    outcome = { type: 'noball', runsOffBat: hit < 0.18 ? 4 : hit < 0.5 ? 1 : 0 };
  } else if (v < 0.18) {
    const types = ['bowled', 'caught', 'lbw', 'caught'];
    const wicketType = types[Math.floor(next() * types.length)];
    outcome = { type: 'wicket', wicketType };
    if (wicketType === 'caught') {
      const bowler = SIDES[live.bowling].bowlers[live.bowlerIndex % SIDES[live.bowling].bowlers.length];
      const fielders = SIDES[live.bowling].players.filter((p) => p !== bowler);
      outcome.fielder = fielders[Math.floor(next() * fielders.length)];
    }
  } else if (v < 0.46) outcome = { type: 'runs', runs: 0 };
  else if (v < 0.68) outcome = { type: 'runs', runs: 1 };
  else if (v < 0.78) outcome = { type: 'runs', runs: 2 };
  else if (v < 0.82) outcome = { type: 'runs', runs: 3 };
  else if (v < 0.93) outcome = { type: 'runs', runs: 4 };
  else outcome = { type: 'runs', runs: 6 };
  return { seed: s, outcome };
}

export function bowlRandom(live) {
  const rolled = rollFromSeed(live.seed, live);
  return applyDelivery({ ...live, seed: rolled.seed }, rolled.outcome);
}

export function numbersIn(text) {
  return String(text).match(/\d+(?:\.\d+)?/g) || [];
}

export function knownPlayerNames() {
  const names = [];
  for (const side of Object.values(SIDES)) names.push(...side.players);
  return names;
}

export function usesOnlyTheseNumbers(text, source) {
  const allowed = new Set(numbersIn(source));
  return numbersIn(text).every((n) => allowed.has(n));
}

export function usesOnlyTheseNames(text, source) {
  for (const name of knownPlayerNames()) {
    if (text.includes(name) && !String(source).includes(name)) return false;
  }
  return true;
}
