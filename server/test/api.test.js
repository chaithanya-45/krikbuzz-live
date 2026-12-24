import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { MongoMemoryServer } from 'mongodb-memory-server';

test('API contract', async (t) => {
  const mongo = await MongoMemoryServer.create();
  Object.assign(process.env, { MONGO_URL: mongo.getUri('test'), PORT: '4555', SIMULATOR: '1', LLM_DISABLED: '1', REDIS_URL: '' });
  await import('../src/index.js');
  t.after(() => setImmediate(() => mongo.stop().then(() => process.exit())));
  const call = async (path, body, token) => {
    const res = await fetch('http://localhost:4555/api' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
    return [res.status, await res.json()];
  };
  await new Promise((r) => setTimeout(r, 1500));

  assert.deepEqual((await call('/health'))[1], { status: 'ok' });
  const [, user] = await call('/auth/signup', { email: 'a@b.co', password: 'secret123', name: 'A', role: 'admin' });
  assert.equal(user.user.role, 'fan');
  assert.ok(user.token);
  assert.equal((await call('/matches/demo/chat', { text: 'hi' }))[0], 401);
  const [, feed] = await call('/matches/demo/balls?since=0');
  assert.equal(feed.balls[0].seq, 1);

  assert.ok((await call('/push/key'))[1].key);
  assert.equal((await call('/push/subscribe', { endpoint: 'https://evil.example/x', keys: { p256dh: 'a', auth: 'b' } }, user.token))[0], 400);

  const renamed = await call('/account', { name: 'B', role: 'admin' }, user.token);
  assert.equal(renamed[1].user.name, 'B');
  assert.equal(renamed[1].user.role, 'fan');
  assert.equal((await call('/account', { currentPassword: 'wrong', newPassword: 'another123' }, user.token))[0], 400);

  const bad = await call('/matches/demo/simulate', {}, user.token);
  assert.equal(bad[0], 403);

  const [, { match }] = await call('/matches/demo');
  const { innings, over } = match.prediction;
  assert.equal((await call('/matches/demo/predictions', { innings, over, bucket: '99' }, user.token))[0], 400);
  assert.equal((await call('/matches/demo/predictions', { innings, over, bucket: '0-5' }, user.token))[0], 201);
  assert.equal((await call('/matches/demo/predictions', { innings, over, bucket: '11+' }, user.token))[0], 409);

  assert.equal((await call('/matches/demo/chat', { text: 'fuck' }, user.token))[0], 422);
  for (let i = 0; i < 4; i++) assert.equal((await call('/matches/demo/chat', { text: 'nice' }, user.token))[0], 201);
  assert.equal((await call('/matches/demo/chat', { text: 'nice' }, user.token))[0], 429);

  const seqs = await new Promise((resolve) => {
    const ws = new WebSocket('ws://localhost:4555/ws?matchId=demo&since=0');
    const got = [];
    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.type === 'ball') got.push(m.seq);
    });
    setTimeout(() => { ws.close(); resolve(got); }, 4000);
  });
  assert.ok(seqs.length > 0);
  seqs.forEach((seq, i) => assert.equal(seq, i + 1));
});
