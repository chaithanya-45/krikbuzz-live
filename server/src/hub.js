import { WebSocket } from 'ws';

export function createHub() {
  const rooms = new Map();

  function room(matchId) {
    let set = rooms.get(matchId);
    if (!set) {
      set = new Set();
      rooms.set(matchId, set);
    }
    return set;
  }

  function send(ws, message) {
    if (ws.readyState !== WebSocket.OPEN) return false;
    ws.send(typeof message === 'string' ? message : JSON.stringify(message));
    return true;
  }

  function local(matchId, message) {
    const subs = rooms.get(matchId);
    if (!subs || subs.size === 0) return;
    const raw = JSON.stringify(message);
    for (const sub of subs) {
      if (sub.replaying) {
        sub.buffer.push(message);
        continue;
      }
      if (message.type === 'ball') {
        if (message.seq <= sub.lastSent) continue;
        if (send(sub.ws, raw)) sub.lastSent = message.seq;
        continue;
      }
      send(sub.ws, raw);
    }
  }

  function add(matchId, ws, since) {
    const sub = { ws, replaying: true, buffer: [], lastSent: since };
    room(matchId).add(sub);
    ws.on('close', () => {
      rooms.get(matchId)?.delete(sub);
    });
    return sub;
  }

  function remove(matchId, sub) {
    rooms.get(matchId)?.delete(sub);
  }

  return { local, add, remove, send, size: (matchId) => rooms.get(matchId)?.size || 0 };
}
