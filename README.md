# Krikbuzz Live

Real-time cricket match centre: live score, predictions, fan chat and "Ask the match".

## Run
1. `npm install`
2. Copy `.env.example` to `.env`; set `MONGO_URL`, `JWT_SECRET`, `ADMIN_PASSWORD` and one LLM key.
3. `npm run dev`, then open http://localhost:5173

Production: `npm start` (builds the website; the API serves it). Tests: `npm test`.

## Design
Simulator → MongoDB (each ball has a `seq`) → WebSocket hub → clients.

## Walkthrough
- **Missed balls:** the client reconnects with its last `seq`. The server buffers live balls, sends the missed ones from the database, then the buffer, skipping duplicates.
- **No invented stats:** code computes every answer. The LLM only rephrases it, and any new number or known player name is rejected.
- **At 100,000 fans:** likely first limits are fan-out from one process and replay queries after mass reconnects. Next steps: several socket instances with Redis pub/sub, one simulator, and a cache of recent balls.
