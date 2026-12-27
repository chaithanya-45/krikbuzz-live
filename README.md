# Krikbuzz Live

Real-time cricket match centre: live score, predictions, fan chat and "Ask the match".

Live link: https://krikbuzz-live-79gb.onrender.com/

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and set `MONGO_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` and one LLM key. `CRICKET_API_KEY` is optional, for the real match list.
3. `npm run dev`, then open http://localhost:5173

`npm start` builds and serves the production app. `npm test` runs the tests.
`node scripts/loadtest.mjs <url>` connects 50 clients for one minute.

## Feature status
| Feature | Status |
|---|---|
| Auth and roles, live feed, replay | Done |
| Predictions, leaderboard, chat, rate limit | Done |
| AI commentary, Ask, moderation, innings summary | Done; not verified with a real key |
| Voice Ask, offline scorecard | Done; not verified on the live link |
| Redis with 2 instances | Tested locally |
| Wicket push notifications | Built; not verified on a phone |
| Real match list and team scores (extra) | Done; limited by the free data feed |

## AI usage log
- Cursor: generated the first server modules.
- Claude: planning, server entry and routes, website, tests, documents and debugging.
- Antigravity: used while building the project.

Player search profiles come from Wikipedia (CC BY-SA).
