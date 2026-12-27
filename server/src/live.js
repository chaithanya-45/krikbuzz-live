// Real matches from CricketData.org. The free plan allows 100 requests a day,
// so one result is shared by every visitor for 15 minutes.
const TTL = 15 * 60_000;
let cache = { at: 0, matches: [], error: null };
let pending = null;

async function refresh(key) {
  try {
    const url = `https://api.cricapi.com/v1/currentMatches?offset=0&apikey=${encodeURIComponent(key)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    const body = await res.json();
    if (!res.ok || body.status !== 'success') throw new Error(body.reason || `HTTP ${res.status}`);
    const matches = (body.data || []).map((m) => ({
      id: m.id,
      name: m.name,
      status: m.status,
      venue: m.venue,
      ended: Boolean(m.matchEnded),
      started: Boolean(m.matchStarted),
      score: m.score || [],
    }));
    cache = { at: Date.now(), matches, error: null };
  } catch (err) {
    console.error('live matches', err.message);
    // Keep the old list, and wait 15 minutes before trying again to save quota.
    cache = { ...cache, at: Date.now(), error: 'Live matches are unavailable right now' };
  }
}

export async function liveMatches() {
  const key = process.env.CRICKET_API_KEY;
  if (!key) return { matches: [], error: 'Live matches are not set up' };
  if (Date.now() - cache.at >= TTL) {
    pending ||= refresh(key).finally(() => { pending = null; });
    await pending;
  }
  return { matches: cache.matches, error: cache.error, updatedAt: cache.at };
}
