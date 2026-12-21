const path = require('path');
const express = require('express');

const app = express();
app.use(express.json({ limit: '4kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const MAX_WORD = 30;
const MAX_USED = 100;
const WORD_PATTERN = /^[a-z]+(-[a-z]+)?$/;

const START_WORDS = [
  'ocean', 'school', 'music', 'fire', 'winter', 'forest', 'money', 'doctor',
  'pizza', 'space', 'church', 'game', 'garden', 'travel', 'night', 'family'
];

// A word needs at least this percent to count.
const REQUIRED = 10;
// Chance a computer player gets stuck on its turn.
const AI_MISS = 0.15;

const cache = new Map();

// Returns the cleaned word, or an error message.
function readWord(value, label) {
  if (typeof value !== 'string') return { error: `${label} must be text.` };
  const word = value.trim().toLowerCase();
  if (!word) return { error: `${label} cannot be empty.` };
  if (word.length > MAX_WORD) return { error: `${label} is too long (max ${MAX_WORD} characters).` };
  if (!WORD_PATTERN.test(word)) return { error: `${label} must be one word using letters only.` };
  return { word };
}

// Words from the free Datamuse API, each given a 10-100 percent based on its rank.
async function getAssociations(prompt) {
  if (cache.has(prompt)) return cache.get(prompt);

  const lists = await Promise.all(['rel_trg', 'ml'].map(async (relation) => {
    const url = `https://api.datamuse.com/words?${relation}=${encodeURIComponent(prompt)}&max=200`;
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`Datamuse returned ${response.status}`);
    return response.json();
  }));

  const scores = new Map();
  for (const list of lists) {
    list.forEach((item, index) => {
      const word = item.word.toLowerCase();
      if (!WORD_PATTERN.test(word) || word.length > MAX_WORD || word === prompt) return;
      const percent = Math.round(100 - (index / list.length) * 90);
      scores.set(word, Math.max(percent, scores.get(word) || 0));
    });
  }

  if (cache.size >= 500) cache.clear();
  cache.set(prompt, scores);
  return scores;
}

// True when one word is just a form of the other, such as "fire" and "fires".
function sameRoot(a, b) {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return long === short || long === `${short}s` || long === `${short}es`;
}

app.get('/api/prompt', (req, res) => {
  res.json({ prompt: START_WORDS[Math.floor(Math.random() * START_WORDS.length)] });
});

app.post('/api/check', async (req, res, next) => {
  try {
    const body = req.body || {};
    const prompt = readWord(body.prompt, 'Prompt');
    if (prompt.error) return res.status(400).json({ error: prompt.error });
    const answer = readWord(body.word, 'Your word');
    if (answer.error) return res.status(400).json({ error: answer.error });
    if (sameRoot(answer.word, prompt.word)) {
      return res.status(400).json({ error: 'You cannot reuse the prompt word.' });
    }

    const scores = await getAssociations(prompt.word);
    const percent = scores.get(answer.word) || 0;
    res.json({ word: answer.word, percent, required: REQUIRED, accepted: percent >= REQUIRED });
  } catch (error) {
    next(error);
  }
});

app.post('/api/ai', async (req, res, next) => {
  try {
    const body = req.body || {};
    const prompt = readWord(body.prompt, 'Prompt');
    if (prompt.error) return res.status(400).json({ error: prompt.error });
    if (!Array.isArray(body.used) || body.used.length > MAX_USED ||
        !body.used.every((w) => typeof w === 'string' && w.length <= MAX_WORD)) {
      return res.status(400).json({ error: 'Used words must be a list of up to 100 words.' });
    }

    const scores = await getAssociations(prompt.word);
    const choices = [...scores].filter(([word, percent]) =>
      percent >= REQUIRED && !body.used.includes(word) && !sameRoot(word, prompt.word));

    if (choices.length === 0 || Math.random() < AI_MISS) {
      return res.json({ word: null, percent: 0 });
    }
    const [word, percent] = choices[Math.floor(Math.random() * choices.length)];
    res.json({ word, percent });
  } catch (error) {
    next(error);
  }
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Route not found.' }));

app.use((error, req, res, next) => {
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Request is not valid JSON.' });
  console.error(error);
  res.status(502).json({ error: 'The word service is unavailable. Try again.' });
});

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`Running at http://localhost:${port}`));
}

module.exports = app;
