import test from 'node:test';
import assert from 'node:assert/strict';
import { initialLive, applyDelivery, pointsFor, formatOvers } from '../src/cricket.js';
import { detectIntent, buildScorecard } from '../src/ask.js';

test('wides do not count as legal balls', () => {
  const { state } = applyDelivery(initialLive(), { type: 'wide' });
  assert.equal(state.runs, 1);
  assert.equal(state.legalBalls, 0);
});

test('prediction points', () => {
  assert.equal(pointsFor('0-5', 4), 10);
  assert.equal(pointsFor('6-10', 4), 3);
  assert.equal(pointsFor('11+', 4), 0);
});

test('overs and questions', () => {
  assert.equal(formatOvers(8), '1.2');
  assert.equal(detectIntent('who is the top scorer?').intent, 'top_scorer');
  assert.equal(detectIntent('who will win?').intent, 'refuse');
});

test('scorecard adds up batters and bowlers', () => {
  const ball = { innings: 1, batsman: 'A', bowler: 'B', runsOffBat: 4, total: 4, extras: 0, legal: true,
    score: { battingTeam: 'India', runs: 4, wickets: 0, overs: '0.1' } };
  const [card] = buildScorecard([ball]);
  assert.equal(card.batters[0].runs, 4);
  assert.equal(card.bowlers[0].overs, '0.1');
  assert.equal(card.total, '4/0');
});
