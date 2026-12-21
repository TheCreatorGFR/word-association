# Test cases
Run each on the deployed site, then fill in Actual result.
For API tests, open the site, press F12, and paste the command in the Console.

Helper (paste once):

    const post = (u, b) => fetch(u, {method:'POST', headers:{'Content-Type':'application/json'}, body:b}).then(async r => console.log(r.status, await r.text()))

| ID | Item | Steps | Expected result | Actual result |
|---|---|---|---|---|
| T1 | Name, valid | Enter "Matt", press Play | Game starts, name shown at table | |
| T2 | Name, invalid | Clear name, press Play; repeat with "@@@" | Error message, game does not start | |
| T3 | Chat answer, valid | Type a closely related word on your turn | Word shown in chat with %, turn moves on | |
| T4 | Chat answer, unrelated | Type an unrelated word | "scored 0%" message, still your turn | |
| T5 | Chat answer, invalid | Send empty, then "123" | Error message each time | |
| T6 | Chat off turn | Send "hello" during a computer turn | Message appears in chat | |
| T7 | GET /api/prompt, valid | `fetch('/api/prompt').then(r=>r.json()).then(console.log)` | A starting word | |
| T8 | GET route, invalid | `fetch('/api/nothing').then(r=>console.log(r.status))` | 404 | |
| T9 | /api/check, valid | `post('/api/check', '{"prompt":"ocean","word":"water"}')` | 200 with percent | |
| T10 | /api/check, empty | `post('/api/check', '{"prompt":"ocean","word":""}')` | 400 error | |
| T11 | /api/check, malformed | `post('/api/check', '{bad')` | 400 error | |
| T12 | /api/check, oversized | `post('/api/check', JSON.stringify({word:'a'.repeat(5000)}))` | 413 error | |
| T13 | /api/ai, valid | `post('/api/ai', '{"prompt":"ocean","used":[]}')` | 200 with a word or null | |
| T14 | /api/ai, invalid | `post('/api/ai', '{"prompt":"ocean","used":"x"}')` | 400 error | |
| T15 | Menu on phone | Open on a phone | No sideways scrolling, all buttons usable | |
| T16 | Game on phone | Play a game on a phone | Table and chat fit, chat usable | |
| T17 | Results on phone | Finish a game on a phone | Result and buttons fit | |
| T18 | Browser storage | Change name and icon, play, reload | Name, icon and stats restored | |
