import { usesOnlyTheseNames, usesOnlyTheseNumbers } from './cricket.js';
import { activeProvider, complete } from './llm.js';

export function templateCommentary(ball) {
  const score = `${ball.score.battingShort} ${ball.score.runs}/${ball.score.wickets} (${ball.score.overs})`;
  if (ball.wicket) {
    const how = ball.wicketType === 'caught' && ball.fielder ? `caught by ${ball.fielder}` : ball.wicketType;
    return `${ball.dismissed} is out, ${how}, off ${ball.bowler}. ${score}.`;
  }
  if (ball.extraType === 'wide') return `Wide from ${ball.bowler}. ${score}.`;
  if (ball.extraType === 'noball') {
    if (ball.runsOffBat === 4) return `No-ball, and ${ball.batsman} hits four. ${score}.`;
    if (ball.runsOffBat > 0) return `No-ball, ${ball.batsman} takes ${ball.runsOffBat}. ${score}.`;
    return `No-ball from ${ball.bowler}. ${score}.`;
  }
  if (ball.runsOffBat === 6) return `${ball.batsman} hits ${ball.bowler} for six. ${score}.`;
  if (ball.runsOffBat === 4) return `${ball.batsman} hits ${ball.bowler} for four. ${score}.`;
  if (ball.runsOffBat === 0) return `${ball.bowler} to ${ball.batsman}, no run. ${score}.`;
  const word = ball.runsOffBat === 1 ? 'a single' : ball.runsOffBat === 2 ? 'two' : 'three';
  return `${ball.batsman} takes ${word} off ${ball.bowler}. ${score}.`;
}

export function commentarySource(ball) {
  return JSON.stringify({
    batsman: ball.batsman,
    nonStriker: ball.nonStriker,
    bowler: ball.bowler,
    dismissed: ball.dismissed,
    fielder: ball.fielder,
    wicketType: ball.wicketType,
    extraType: ball.extraType,
    runsOffBat: ball.runsOffBat,
    extras: ball.extras,
    total: ball.total,
    over: ball.over,
    ball: ball.ballInOver,
    runs: ball.score?.runs,
    wickets: ball.score?.wickets,
    overs: ball.score?.overs,
    runRate: ball.score?.runRate,
    battingShort: ball.score?.battingShort,
    bowlingShort: ball.score?.bowlingShort,
  });
}

export function commentaryIsGrounded(text, ball) {
  const line = String(text || '').trim();
  if (!line || line.length > 220) return false;
  const source = commentarySource(ball);
  return usesOnlyTheseNumbers(line, source) && usesOnlyTheseNames(line, source);
}

export async function writeCommentary(ball) {
  const fallback = templateCommentary(ball);
  if (!activeProvider()) return fallback;
  const phrased = await complete(
    `Write one line of cricket commentary from these facts only.
Do not add a player, fielder, shot, or number that is not in the facts.
Facts: ${commentarySource(ball)}`,
    { timeout: 4000, maxTokens: 80, background: true },
  );
  const clean = String(phrased || '').trim().replace(/^["']|["']$/g, '');
  if (commentaryIsGrounded(clean, ball)) return clean;
  return fallback;
}
