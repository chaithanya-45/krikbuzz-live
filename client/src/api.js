export async function api(path, body) {
  const token = localStorage.getItem('token');
  const res = await fetch('/api' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

// Reconnects with the last seq seen, so no ball is missed.
export function liveSocket(since, onMessage, onStatus) {
  let last = since;
  let ws;
  let timer;
  let stopped = false;
  const open = () => {
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${scheme}://${location.host}/ws?matchId=demo&since=${last}`);
    ws.onopen = () => onStatus('Live');
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.type === 'ball') last = Math.max(last, message.seq);
      onMessage(message);
    };
    ws.onclose = () => {
      if (stopped) return;
      onStatus('Reconnecting…');
      timer = setTimeout(open, 1500);
    };
  };
  open();
  return () => {
    stopped = true;
    clearTimeout(timer);
    ws.close();
  };
}
