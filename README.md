# Krikbuzz Live

Real-time cricket match centre: live score, predictions, fan chat and "Ask the match".

Live link: https://krikbuzz-live-79gb.onrender.com/

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and set `MONGO_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` and one LLM key.
3. `npm run dev`, then open http://localhost:5173

`npm start` builds and serves the production app. `npm test` runs the tests.
`node scripts/loadtest.mjs <url>` connects 50 clients for one minute.

## Test logins
- Fan: TODO (sign up a demo account)
- Admin: TODO (the demo admin set on the host)

## Feature status
| Feature | Status |
|---|---|
| Auth and roles, live feed, replay | Done |
| Predictions, leaderboard, chat, rate limit | Done |
| AI commentary, Ask, moderation, innings summary | Done; TODO verify with a real key |
| Voice Ask, offline scorecard | Done; TODO verify on the live link |
| Redis with 2 instances | Tested locally |
| Wicket push notifications | Built; TODO verify on a phone |

## AI usage log
- Cursor: generated the first server modules.
- Claude: planning, server entry and routes, website, tests, documents and debugging.
- TODO: add your own changes and any Antigravity use.

Player search profiles come from Wikipedia (CC BY-SA).
