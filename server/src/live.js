// Real matches from CricketData.org. The free plan allows 100 requests a day,
// so one result is shared by every visitor for 30 minutes.
// Two pages per refresh, so wait 30 minutes to stay under the limit.
const TTL = 30 * 60_000;
let cache = { at: 0, matches: [], error: null };
let pending = null;

async function refresh(key) {
  try {
    const page = async (offset) => {
      const url = `https://api.cricapi.com/v1/currentMatches?offset=${offset}&apikey=${encodeURIComponent(key)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
      const body = await res.json();
      if (!res.ok || body.status !== 'success') throw new Error(body.reason || `HTTP ${res.status}`);
      return body.data || [];
    };
    const data = (await Promise.all([page(0), page(25)])).flat();
    const matches = data.map((m) => ({
      id: m.id,
      name: m.name,
      type: (m.matchType || '').toUpperCase(),
      status: m.status,
      venue: m.venue,
      ended: Boolean(m.matchEnded),
      started: Boolean(m.matchStarted),
      score: m.score || [],
    }));
    const indiaVenue = /india|maharashtra|pune|mumbai|delhi|bengaluru|alur|chennai|kolkata|hyderabad|ahmedabad|rajkot|ranchi|indore|verna|jaipur|lucknow/i;
    const liveInIndia = matches.filter((m) => m.started && !m.ended && indiaVenue.test(m.venue || ''));
    cache = { at: Date.now(), matches: liveInIndia, error: null };
  } catch (err) {
    console.error('live matches', err.message);
    // Keep the old list, and wait 30 minutes before trying again to save quota.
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
