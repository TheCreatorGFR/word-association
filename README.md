# Word Association

A browser word game. You sit at a round table with three computer players and take turns saying a word related to the last one. Miss a turn and you lose a life. The game has a 3 minute limit.

**Group members:** Matthias Ceus

**Deployed URL:** https://word-association-mc.vercel.app/

## Run locally
Requires Node.js 18 or newer.

    npm install
    npm start

Open http://localhost:3000

## Server routes
| Route | Receives | Returns |
|---|---|---|
| GET /api/prompt | nothing | `{ prompt }` |
| POST /api/check | `{ prompt, word }` | `{ word, percent, required, accepted }` |
| POST /api/ai | `{ prompt, used }` | `{ word, percent }` (`word` is null if the computer is stuck) |

Invalid input returns status 400 (413 if too large) with `{ error }`.

## Features
- Advanced feature: browser storage (name, icon and stats are restored on reload)
- Word data from the free Datamuse API, requested by the server. No key needed.
