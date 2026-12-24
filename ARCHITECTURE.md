# Architecture

```mermaid
flowchart LR
  Sim[Ball simulator] --> DB[(MongoDB)]
  Sim --> Hub[WebSocket hub]
  Hub --> Web[React clients]
  Web -->|REST| API[Express API]
  API --> DB
  API --> LLM[LLM provider]
  Sim --> LLM
  Hub <-. optional .-> Redis[(Redis pub/sub)]
```

## Data model
- **User:** email, passwordHash, name, role
- **Match:** id, title, lastSeq, score, summary
- **Ball:** matchId + seq (unique), over details, commentary, stateAfter
- **Prediction:** unique on match, cycle, user, innings, over
- **Chat:** matchId, userId, name, text

## Key decisions and trade-offs
- A ball is saved before it is sent. The latest ball's `stateAfter` restores the match after a restart.
- Reconnects buffer live balls while missed ones are read, then send both in order.
- Only the latest 20,000 or so balls are kept to limit storage, so older replay is unavailable.
- Code computes every answer; the LLM only rewords it, and new numbers or known names are rejected.
- Template commentary is sent first; AI text replaces it later, so the feed never waits.
- One process runs the simulator. With Redis, other instances only serve clients (`SIMULATOR=0`).
- If AI moderation fails, the word list still applies and the message is otherwise allowed.

## At 100,000 fans
Likely first limits: fan-out from one process and replay queries after mass reconnects. Next: more socket instances, a cache of recent balls and load-based scaling.
