// Usage: node scripts/loadtest.mjs https://your-app.onrender.com
import { WebSocket } from 'ws';

const base = (process.argv[2] || 'http://localhost:4000').replace(/\/$/, '');
const CLIENTS = 50;
const SECONDS = 60;
const { match } = await (await fetch(`${base}/api/matches/demo`)).json();
const arrivals = new Map();
const clients = Array.from({ length: CLIENTS }, () => {
  const seqs = [];
  const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/ws?matchId=demo&since=${match.lastSeq}`);
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (m.type !== 'ball') return;
    seqs.push(m.seq);
    if (!arrivals.has(m.seq)) arrivals.set(m.seq, []);
    arrivals.get(m.seq).push(Date.now());
  });
  ws.on('error', (err) => console.error(err.message));
  return { ws, seqs };
});

setTimeout(() => {
  const gaps = clients.filter((c) => !c.seqs.length || c.seqs.some((s, i) => i && s !== c.seqs[i - 1] + 1)).length;
  const full = [...arrivals.values()].filter((t) => t.length === CLIENTS);
  const spread = Math.max(0, ...full.map((t) => Math.max(...t) - Math.min(...t)));
  console.log(`balls: ${arrivals.size}, reached all ${CLIENTS}: ${full.length}`);
  console.log(`clients with gaps or no balls: ${gaps}`);
  console.log(`worst gap between first and last client: ${spread} ms`);
  clients.forEach((c) => c.ws.close());
  process.exit(0);
}, SECONDS * 1000);
