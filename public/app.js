const $ = (id) => document.getElementById(id);
const STORAGE_KEY = 'wordAssociation';
const MATCH_SECONDS = 180; // time limit so games do not run too long
const TURN_SECONDS = 20;
const ICONS = ['🦊', '🐼', '🐸', '🦁', '🐙', '🦄'];
const BOTS = [{ name: 'Bolt', icon: '🤖' }, { name: 'Luna', icon: '👽' }, { name: 'Max', icon: '👾' }];
const DEFAULTS = { name: 'You', icon: ICONS[0], played: 0, wins: 0, words: 0, longest: 0 };

let saved = load();
let match = null;
let clock = null;

// ---- Saved data (browser storage) ----
function load() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE_KEY)) };
  } catch {
    return { ...DEFAULTS };
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Storage can be blocked; the game still works without it.
  }
}

// ---- Screens ----
function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function show(screen) {
  for (const id of ['menu', 'rules', 'game', 'results']) $(id).hidden = id !== screen;
}

function drawIcons() {
  $('icons').replaceChildren(...ICONS.map((icon) => {
    const button = element('button', icon);
    button.type = 'button';
    button.setAttribute('aria-pressed', String(icon === saved.icon));
    button.addEventListener('click', () => {
      saved.icon = icon;
      save();
      drawIcons();
    });
    return button;
  }));
}

function showMenu() {
  $('name').value = saved.name;
  $('menu-error').textContent = '';
  drawIcons();
  const stats = [['Played', saved.played], ['Wins', saved.wins], ['Your words', saved.words], ['Longest chain', saved.longest]];
  $('stats').replaceChildren(...stats.map(([label, value]) => {
    const box = document.createElement('div');
    box.append(element('dt', label), element('dd', value));
    return box;
  }));
  show('menu');
}

// ---- Server requests ----
async function api(url, body) {
  const options = body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : {};
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Try again.');
  return data;
}

// ---- Game ----
function chat(text, className) {
  $('log').append(element('li', text, className));
  $('log').scrollTop = $('log').scrollHeight;
}

const current = () => match.players[match.turn];
const yourTurn = () => current().you && !match.busy;

function render() {
  $('table').querySelectorAll('.seat').forEach((seat) => seat.remove());
  match.players.forEach((player, index) => {
    // Space the seats evenly around the circle, starting at the bottom.
    const angle = Math.PI / 2 + (index * 2 * Math.PI) / match.players.length;
    const seat = element('div', '', 'seat');
    if (index === match.turn) seat.classList.add('active');
    if (player.lives === 0) seat.classList.add('out');
    seat.style.left = `${50 + 38 * Math.cos(angle)}%`;
    seat.style.top = `${50 + 38 * Math.sin(angle)}%`;
    seat.append(
      element('span', player.icon, 'icon'),
      element('strong', player.name),
      element('span', '❤'.repeat(player.lives) || 'Out')
    );
    $('table').append(seat);
  });

  const left = match.matchLeft;
  $('match-time').textContent = `Game ends in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  $('prompt').textContent = match.prompt || '...';
  $('turn-time').textContent = current().you ? `${match.turnLeft}s` : '';
  $('turn-label').textContent = current().you ? 'Your turn!' : `${current().name}'s turn...`;
  $('chat').placeholder = current().you ? 'Type a related word' : 'Chat while you wait';
}

async function startMatch() {
  clearInterval(clock);
  match = {
    players: [{ name: saved.name, icon: saved.icon, you: true }, ...BOTS].map((p) => ({ ...p, lives: 3 })),
    turn: 0, prompt: '', used: [], chain: 0,
    busy: true, matchLeft: MATCH_SECONDS, turnLeft: TURN_SECONDS
  };
  $('log').replaceChildren();
  $('message').textContent = '';
  $('retry').hidden = true;
  $('chat').value = '';
  show('game');
  render();
  clock = setInterval(tick, 1000);
  await newPrompt(match);
}

// The clock pauses while waiting for the server.
function tick() {
  if (match.busy && current().you) return;
  match.matchLeft -= 1;
  if (match.matchLeft <= 0) return endMatch();
  if (yourTurn()) {
    match.turnLeft -= 1;
    if (match.turnLeft <= 0) return miss('ran out of time');
  }
  render();
}

// Shows a request error and offers to run the same step again.
function offerRetry(error, step) {
  $('message').textContent = error.message;
  $('retry').hidden = false;
  $('retry').onclick = () => {
    $('retry').hidden = true;
    $('message').textContent = '';
    step();
  };
}

async function newPrompt(game) {
  game.busy = true;
  render();
  try {
    const data = await api('/api/prompt');
    if (game !== match) return;
    game.prompt = data.prompt;
    game.used = [...game.used, data.prompt].slice(-100);
    game.chain = 0;
    chat(`New word: ${data.prompt}`, 'system');
    beginTurn();
  } catch (error) {
    if (game === match) offerRetry(error, () => newPrompt(game));
  }
}

function beginTurn() {
  match.busy = false;
  match.turnLeft = TURN_SECONDS;
  render();
  if (current().you) $('chat').focus();
  else setTimeout(botTurn, 1500, match);
}

// Move to the next player who still has lives.
function advance() {
  do {
    match.turn = (match.turn + 1) % match.players.length;
  } while (match.players[match.turn].lives === 0);
}

function play(word, percent) {
  const player = current();
  chat(`${player.icon} ${player.name}: ${word} (${percent}%)`);
  match.used = [...match.used, word].slice(-100);
  match.prompt = word;
  match.chain += 1;
  saved.longest = Math.max(saved.longest, match.chain);
  if (player.you) saved.words += 1;
  save();
  advance();
  beginTurn();
}

async function miss(reason) {
  const player = current();
  player.lives -= 1;
  $('message').textContent = '';
  chat(`${player.name} ${reason} and lost a life.`, 'system');
  const alive = match.players.filter((p) => p.lives > 0);
  // The game is over when you are out or only one player is left.
  if ((player.you && player.lives === 0) || alive.length === 1) return endMatch();
  advance();
  await newPrompt(match);
}

async function botTurn(game) {
  if (game !== match) return;
  try {
    const data = await api('/api/ai', { prompt: game.prompt, used: game.used });
    if (game !== match) return;
    if (data.word) play(data.word, data.percent);
    else await miss('got stuck');
  } catch (error) {
    if (game === match) offerRetry(error, () => botTurn(game));
  }
}

// The chat box: an answer on your turn, a normal message otherwise.
async function send(event) {
  event.preventDefault();
  const game = match;
  const text = $('chat').value.trim();
  $('message').textContent = '';
  if (!text) {
    $('message').textContent = 'Type something first.';
    return;
  }
  if (!yourTurn()) {
    chat(`${saved.icon} ${saved.name}: ${text}`);
    $('chat').value = '';
    return;
  }

  const word = text.toLowerCase();
  if (game.used.includes(word)) {
    $('message').textContent = 'That word was already used.';
    return;
  }
  game.busy = true;
  try {
    const data = await api('/api/check', { prompt: game.prompt, word });
    if (game !== match) return;
    game.busy = false;
    $('chat').value = '';
    if (data.accepted) play(data.word, data.percent);
    else $('message').textContent = `"${data.word}" scored ${data.percent}%. You need ${data.required}%.`;
  } catch (error) {
    if (game !== match) return;
    game.busy = false;
    $('message').textContent = error.message;
  }
}

function endMatch() {
  clearInterval(clock);
  const [you, ...bots] = match.players;
  const most = Math.max(...bots.map((bot) => bot.lives));
  const title = you.lives > most ? 'You win!' : you.lives === most && most > 0 ? "It's a tie" : 'You lost';
  saved.played += 1;
  if (you.lives > most) saved.wins += 1;
  save();
  $('result-title').textContent = title;
  $('result-detail').textContent = match.players.map((p) => `${p.icon} ${p.name}: ${p.lives} lives`).join(' · ');
  match = null;
  show('results');
}

// ---- Events ----
$('menu-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const name = $('name').value.trim();
  if (!/^[A-Za-z0-9 ]{1,12}$/.test(name)) {
    $('menu-error').textContent = 'Name must be 1 to 12 letters, numbers or spaces.';
    return;
  }
  saved.name = name;
  save();
  startMatch();
});
$('chat-form').addEventListener('submit', send);
$('how-to-play').addEventListener('click', () => show('rules'));
$('rules-back').addEventListener('click', showMenu);
$('again').addEventListener('click', startMatch);
$('to-menu').addEventListener('click', showMenu);
$('quit').addEventListener('click', () => {
  clearInterval(clock);
  match = null;
  showMenu();
});
$('reset-stats').addEventListener('click', () => {
  Object.assign(saved, { played: 0, wins: 0, words: 0, longest: 0 });
  save();
  showMenu();
});

showMenu();
