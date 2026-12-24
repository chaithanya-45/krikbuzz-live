import test from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';

test('API contract', async (t) => {
  const mongo = await MongoMemoryServer.create();
  Object.assign(process.env, { MONGO_URL: mongo.getUri('test'), PORT: '4555', SIMULATOR: '1', LLM_DISABLED: '1', REDIS_URL: '' });
  await import('../src/index.js');
  t.after(() => setImmediate(() => mongo.stop().then(() => process.exit())));
  const call = async (path, body) => {
    const res = await fetch('http://localhost:4555/api' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json' },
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
});
