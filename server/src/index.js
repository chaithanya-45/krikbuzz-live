import './env.js';
import http from 'http';
import fs from 'fs';
import path from 'path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { WebSocketServer } from 'ws';
import { rootDir } from './env.js';
import { connectMongo } from './db.js';
import { User, Match, Ball, Prediction, Chat, initModels } from './models.js';
import { publicUser, signToken, hashPassword, verifyLogin, requireUser, requireAdmin } from './auth.js';
import { createHub } from './hub.js';
import { createBus, allowChat } from './bus.js';
import { liveMatches } from './live.js';
import { initPush, publicKey, saveSubscription, removeSubscription, notifyWicket } from './push.js';
import { moderate } from './moderation.js';
import { templateCommentary, writeCommentary } from './commentary.js';
import { buildFacts, answerWithAi, buildInningsSummary, aiSummary, buildScorecard } from './ask.js';
import {
  SIDES, BUCKETS, initialLive, bowlRandom, startSecondInnings, startNextCycle,
  predictionWindow, projectScore, pointsFor, bucketForRuns, ballIntervalMs,
} from './cricket.js';

const MATCH_ID = 'demo';
const simulate = process.env.SIMULATOR !== '0';
const hub = createHub();
const bus = createBus(process.env.REDIS_URL);
bus.onMessage((matchId, message) => hub.local(matchId, message));

function broadcast(message) {
  hub.local(MATCH_ID, message);
  bus.publish(MATCH_ID, message);
}

const toMessage = ({ _id, __v, stateAfter, ...ball }) => ({ type: 'ball', ...ball });

// The last saved ball is the source of truth, so seq survives restarts.
let cache = null;
async function current() {
  if (simulate && cache) return cache;
  const last = await Ball.findOne({ matchId: MATCH_ID }).sort({ seq: -1 }).lean();
  const state = { live: last?.stateAfter || initialLive(), seq: last?.seq || 0 };
  if (simulate) cache = state;
  return state;
}

async function bowl() {
  const { live, seq } = await current();
  const { state, delivery } = bowlRandom(live);
  let next = state;
  if (state.inningsComplete) {
    next = state.innings === 1 ? startSecondInnings(state) : startNextCycle(state, state.result);
  }
  const data = { ...delivery, matchId: MATCH_ID, seq: seq + 1 };
  data.commentary = templateCommentary(data);
  const doc = await Ball.create({ ...data, stateAfter: next });
  cache = { live: next, seq: data.seq };
  if (data.seq % 500 === 0) await Ball.deleteMany({ matchId: MATCH_ID, seq: { $lte: data.seq - 20000 } });
  await Match.updateOne({ id: MATCH_ID }, { lastSeq: data.seq, score: delivery.score });
  const message = toMessage(doc.toObject());
  broadcast(message);
  if (delivery.wicket) notifyWicket(data.commentary).catch((err) => console.error('push', err.message));

  if (delivery.overComplete) await scoreOver(delivery);
  if (delivery.inningsComplete) await summarise(delivery);

  // AI commentary runs in the background and never delays the feed.
  // Skip the AI call when nobody is watching, to save quota.
  (bus.client || hub.size(MATCH_ID) ? writeCommentary(data) : Promise.resolve(data.commentary))
    .then(async (commentary) => {
      if (commentary === data.commentary) return;
      await Ball.updateOne({ _id: doc._id }, { commentary });
      broadcast({ type: 'commentary', seq: data.seq, commentary });
    })
    .catch((err) => console.error('commentary', err.message));
  return message;
}

// One delivery at a time, so the timer and the admin endpoint cannot clash.
let queue = Promise.resolve();
function step() {
  const run = queue.then(bowl);
  queue = run.catch(() => {});
  return run;
}

async function scoreOver({ cycle, innings, over, overRuns }) {
  const picks = await Prediction.find({ matchId: MATCH_ID, cycle, innings, over });
  if (!picks.length) return;
  await Prediction.bulkWrite(picks.map((p) => ({
    updateOne: {
      filter: { _id: p._id },
      update: { points: pointsFor(p.bucket, overRuns), actualRuns: overRuns, actualBucket: bucketForRuns(overRuns) },
    },
  })));
  broadcast({ type: 'leaderboard', leaderboard: await leaderboard() });
}

async function summarise({ cycle, innings }) {
  const balls = await Ball.find({ matchId: MATCH_ID, cycle, innings }).sort({ seq: 1 }).lean();
  const summary = { cycle, innings, ...buildInningsSummary(balls) };
  await Match.updateOne({ id: MATCH_ID }, { summary });
  broadcast({ type: 'summary', summary });

  // The AI version replaces the template one later, without delaying the feed.
  aiSummary(summary)
    .then(async (better) => {
      if (!better) return;
      await Match.updateOne({ id: MATCH_ID }, { summary: better });
      broadcast({ type: 'summary', summary: better });
    })
    .catch((err) => console.error('summary', err.message));
}

async function leaderboard() {
  const rows = await Prediction.aggregate([
    { $match: { matchId: MATCH_ID, points: { $ne: null } } },
    { $group: { _id: '$userId', name: { $first: '$name' }, points: { $sum: '$points' } } },
    { $sort: { points: -1, name: 1 } },
    { $limit: 20 },
  ]);
  return rows.map(({ _id, name, points }) => ({ userId: _id, name, points }));
}

const app = express();
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: '10kb' }));

const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const fail = (res, code, error) => res.status(code).json({ error });
// Small in-memory limiter for login guessing and for Ask, which uses the AI quota.
const hits = new Map();
setInterval(() => hits.clear(), 60_000).unref();
const tooMany = (key, max) => {
  hits.set(key, (hits.get(key) || 0) + 1);
  return hits.get(key) > max;
};
const demoOnly = (req, res, next) => (req.params.id === MATCH_ID ? next() : fail(res, 404, 'Match not found'));

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.post('/api/auth/signup', wrap(async (req, res) => {
  const email = text(req.body?.email).toLowerCase();
  const name = text(req.body?.name);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!/^\S+@\S+\.\S+$/.test(email) || !name || password.length < 6) {
    return fail(res, 400, 'Enter a name, a valid email and a password of at least 6 characters');
  }
  if (name.length > 40) return fail(res, 400, 'Name must be 40 characters or fewer');
  if (!(await moderate(name)).allow) return fail(res, 422, 'Choose a different name');
  if (await User.exists({ email })) return fail(res, 409, 'Email already registered');
  let user;
  try {
    user = await User.create({ email, name, passwordHash: await hashPassword(password), role: 'fan' });
  } catch (err) {
    if (err.code === 11000) return fail(res, 409, 'Email already registered');
    throw err;
  }
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
}));

app.post('/api/auth/login', wrap(async (req, res) => {
  const email = text(req.body?.email).toLowerCase();
  if (tooMany(`login:${req.ip}:${email}`, 10)) return fail(res, 429, 'Too many attempts. Wait a minute.');
  const user = await User.findOne({ email });
  if (!(await verifyLogin(user, String(req.body?.password || '')))) return fail(res, 401, 'Wrong email or password');
  res.json({ token: signToken(user), user: publicUser(user) });
}));

app.get('/api/live', wrap(async (_req, res) => res.json(await liveMatches())));

app.get('/api/push/key', (_req, res) => res.json({ key: publicKey() }));

app.post('/api/push/subscribe', requireUser, wrap(async (req, res) => {
  if (!(await saveSubscription(req.user.sub, req.body))) return fail(res, 400, 'Invalid subscription');
  res.status(201).json({ ok: true });
}));

app.post('/api/push/unsubscribe', requireUser, wrap(async (req, res) => {
  await removeSubscription(req.user.sub, req.body?.endpoint);
  res.json({ ok: true });
}));

app.post('/api/account', requireUser, wrap(async (req, res) => {
  const user = await User.findById(req.user.sub);
  if (!user) return fail(res, 401, 'Sign in required');
  const name = text(req.body?.name);
  const newPassword = req.body?.newPassword;
  if (tooMany(`account:${req.user.sub}`, 10)) return fail(res, 429, 'Too many attempts. Wait a minute.');
  if (name && !(await moderate(name)).allow) return fail(res, 422, 'Choose a different name');
  if (name) user.name = name.slice(0, 40);
  if (newPassword !== undefined) {
    if (typeof newPassword !== 'string' || newPassword.length < 6) return fail(res, 400, 'Use at least 6 characters');
    if (!(await verifyLogin(user, String(req.body.currentPassword || '')))) return fail(res, 400, 'Current password is wrong');
    user.passwordHash = await hashPassword(newPassword);
  }
  await user.save();
  await Prediction.updateMany({ userId: req.user.sub }, { name: user.name });
  res.json({ token: signToken(user), user: publicUser(user) });
}));

app.get('/api/matches', wrap(async (_req, res) => {
  const matches = await Match.find({}, '-_id id title venue format status lastSeq score').lean();
  res.json({ matches });
}));

app.use('/api/matches/:id', demoOnly);

app.get('/api/matches/:id', wrap(async (_req, res) => {
  const { live, seq } = await current();
  const match = await Match.findOne({ id: MATCH_ID }, '-_id id title venue format status summary').lean();
  res.json({ match: { ...match, lastSeq: seq, score: projectScore(live), prediction: predictionWindow(live) } });
}));

app.get('/api/matches/:id/players', (_req, res) => {
  const players = Object.values(SIDES).flatMap((side) => side.players.map((name) => ({ name, team: side.name || side.team })));
  res.json({ players });
});

app.get('/api/matches/:id/scorecard', wrap(async (_req, res) => {
  const { live } = await current();
  const balls = await Ball.find({ matchId: MATCH_ID, cycle: live.cycle }).sort({ seq: 1 }).lean();
  res.json({ scorecard: buildScorecard(balls) });
}));

app.get('/api/matches/:id/balls', wrap(async (req, res) => {
  const since = Number(req.query.since) || 0;
  const balls = await Ball.find({ matchId: MATCH_ID, seq: { $gt: since } }, '-_id -__v -stateAfter')
    .sort({ seq: 1 }).lean();
  res.json({ balls });
}));

app.post('/api/matches/:id/predictions', requireUser, wrap(async (req, res) => {
  const { innings, over, bucket } = req.body || {};
  if (!BUCKETS.includes(bucket)) return fail(res, 400, 'bucket must be 0-5, 6-10 or 11+');
  const open = predictionWindow((await current()).live);
  if (!open.open || Number(innings) !== open.innings || Number(over) !== open.over) {
    return fail(res, 409, 'Predictions for that over are locked');
  }
  try {
    await Prediction.create({
      matchId: MATCH_ID, cycle: open.cycle, userId: req.user.sub, name: req.user.name,
      innings: open.innings, over: open.over, bucket,
    });
  } catch (err) {
    if (err.code === 11000) return fail(res, 409, 'You already predicted this over');
    throw err;
  }
  res.status(201).json({ prediction: { innings: open.innings, over: open.over, bucket } });
}));

app.get('/api/matches/:id/leaderboard', wrap(async (_req, res) => {
  res.json({ leaderboard: await leaderboard() });
}));

app.get('/api/matches/:id/chat', wrap(async (_req, res) => {
  const rows = await Chat.find({ matchId: MATCH_ID }, '-_id name text createdAt').sort({ createdAt: -1 }).limit(50).lean();
  res.json({ messages: rows.reverse() });
}));

app.post('/api/matches/:id/chat', requireUser, wrap(async (req, res) => {
  const body = text(req.body?.text);
  if (!body || body.length > 300) return fail(res, 400, 'Message must be 1 to 300 characters');
  if (!(await allowChat(bus.client, req.user.sub))) return fail(res, 429, 'Slow down: 5 messages per 10 seconds');
  if (!(await moderate(body)).allow) return fail(res, 422, 'Message blocked by moderation');
  const saved = await Chat.create({ matchId: MATCH_ID, userId: req.user.sub, name: req.user.name, text: body });
  const message = { name: saved.name, text: saved.text, createdAt: saved.createdAt };
  broadcast({ type: 'chat', ...message });
  res.status(201).json({ message });
}));

app.post('/api/matches/:id/ask', wrap(async (req, res) => {
  if (tooMany(`ask:${req.ip}`, 30)) return fail(res, 429, 'Too many questions. Wait a minute.');
  const question = text(req.body?.question).slice(0, 300);
  if (!question) return fail(res, 400, 'Ask a question');
  const { live } = await current();
  const balls = await Ball.find({ matchId: MATCH_ID, cycle: live.cycle }).sort({ seq: 1 }).lean();
  res.json(await answerWithAi(question, buildFacts(live, balls, await leaderboard())));
}));

app.post('/api/matches/:id/simulate', requireUser, requireAdmin, wrap(async (_req, res) => {
  if (!simulate) return fail(res, 409, 'The simulator runs on another instance');
  res.json({ ball: await step() });
}));

const dist = path.join(rootDir, 'client', 'dist');
if (fs.existsSync(dist)) app.use(express.static(dist));

app.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') return fail(res, 400, 'Invalid JSON');
  console.error(err);
  fail(res, 500, 'Something went wrong');
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 });

// Drop connections that stopped answering, such as phones that lost signal.
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) ws.terminate();
    else {
      ws.isAlive = false;
      ws.ping();
    }
  }
}, 30_000).unref();

wss.on('connection', async (ws, req) => {
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('error', () => {});
  const params = new URL(req.url, 'http://localhost').searchParams;
  if (params.get('matchId') !== MATCH_ID) return ws.close(1008, 'Match not found');
  // Without ?since, start from now instead of replaying every stored ball.
  const since = params.has('since') ? Number(params.get('since')) || 0 : (await current()).seq;
  // Buffer live messages while the missed balls are read, then send both in order.
  const sub = hub.add(MATCH_ID, ws, since);
  try {
    const missed = await Ball.find({ matchId: MATCH_ID, seq: { $gt: since } }).sort({ seq: 1 }).lean();
    for (const message of [...missed.map(toMessage), ...sub.buffer]) {
      if (message.type === 'ball') {
        if (message.seq <= sub.lastSent) continue;
        sub.lastSent = message.seq;
      }
      hub.send(ws, message);
    }
    sub.buffer = [];
    sub.replaying = false;
  } catch (err) {
    console.error('replay', err.message);
    ws.close(1011, 'Replay failed');
  }
});

const db = await connectMongo();
await initModels();
await initPush();
await Match.updateOne(
  { id: MATCH_ID },
  { $setOnInsert: { id: MATCH_ID, title: 'India vs Australia', venue: 'Demo Stadium', format: 'T5', status: 'live' } },
  { upsert: true },
);
const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
if (adminEmail && process.env.ADMIN_PASSWORD && !(await User.exists({ email: adminEmail }))) {
  await User.create({
    email: adminEmail, name: 'Admin', role: 'admin',
    passwordHash: await hashPassword(process.env.ADMIN_PASSWORD),
  });
}

const port = Number(process.env.PORT || 4000);
server.listen(port, () => console.log(`API on http://localhost:${port} (${db.embedded ? 'local' : 'external'} MongoDB)`));

if (simulate) {
  const tick = async () => {
    await step().catch((err) => console.error('simulator', err.message));
    setTimeout(tick, ballIntervalMs());
  };
  tick();
}
