// Cliente: lobby, HUD y reproducción animada de los eventos que manda el servidor.
// El navegador nunca calcula reglas: solo pide acciones y dibuja el estado recibido.
import { sfx } from './sfx.js';
import { GROUP_LABEL } from './textures.js';

const $ = (sel) => document.querySelector(sel);
const el = (tag, attrs = {}, html = '') => Object.assign(document.createElement(tag), attrs, html ? { innerHTML: html } : {});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `$${Number(n).toLocaleString('es')}`;

const TOKEN_NAMES = { car: 'Coche', boot: 'Bota', cannon: 'Cañón', dog: 'Perro', hat: 'Sombrero', horse: 'Caballo', iron: 'Plancha', ship: 'Barco', thimble: 'Dedal', wheelbarrow: 'Carretilla' };
const TOKENS = Object.keys(TOKEN_NAMES);

const board = await (await fetch('/data/board.json')).json();
let view; // Board3D o Board2D
let session = JSON.parse(localStorage.getItem('mlan.session') || 'null');
let shown = null; // último estado aplicado
let queue = [];
let playing = false;
let busy = false;
let displayMoney = {};
let lastPhase = null;
let pickedToken = localStorage.getItem('mlan.token') || TOKENS[Math.floor(Math.random() * TOKENS.length)];

// ---------------------------------------------------------------- Tablero
async function createView() {
  const { Board3D } = await import('./board3d.js').catch(() => ({}));
  if (Board3D && Board3D.supported()) {
    try {
      const v = new Board3D($('#scene'), board);
      await v.init(TOKENS);
      v.onHop = () => sfx.hop();
      return v;
    } catch (e) {
      console.warn('WebGL no disponible, usando tablero 2D', e);
    }
  }
  $('#scene').classList.add('hidden');
  const { Board2D } = await import('./board2d.js');
  const v = new Board2D($('#board2d'), board);
  await v.init();
  return v;
}
view = await createView();
view.onTileClick = (i) => showDeed(i);

// ---------------------------------------------------------------- Red
const socket = io({ reconnectionDelay: 500, reconnectionDelayMax: 3000 });
const emit = (event, data = {}) => new Promise((resolve) => socket.emit(event, data, resolve));

socket.on('connect', async () => {
  $('#conn').classList.add('hidden');
  if (session) {
    const res = await emit('room:resume', session);
    if (!res.ok) { clearSession(); showLobbyHome(); }
  } else showLobbyHome();
});
socket.on('disconnect', () => $('#conn').classList.remove('hidden'));
socket.on('error-msg', (msg) => toast(msg));
let latest = null; // el estado puede llegar antes que la respuesta de crear/unirse
socket.on('state', (s) => {
  latest = s;
  if (!session || s.id !== session.code) return;
  queue.push(s);
  if (!playing) drain();
});

function saveSession(res) {
  session = { code: res.code, secret: res.secret || session?.secret, playerId: res.playerId };
  localStorage.setItem('mlan.session', JSON.stringify(session));
  history.replaceState(null, '', `?sala=${res.code}`);
  if (latest && latest.id === res.code && (!shown || shown.seq < latest.seq) && !queue.includes(latest)) {
    queue.push(latest);
    if (!playing) drain();
  }
}
function clearSession() {
  session = null;
  shown = null;
  queue = [];
  localStorage.removeItem('mlan.session');
  history.replaceState(null, '', location.pathname);
}

// ---------------------------------------------------------------- Lobby
function tokenPicker(container, selected, taken, onPick) {
  container.innerHTML = '';
  for (const t of TOKENS) {
    const b = el('button', { type: 'button', title: TOKEN_NAMES[t], className: t === selected ? 'selected' : '' }, `<img src="/assets/tokens/${t}.png" alt="${TOKEN_NAMES[t]}">`);
    b.disabled = taken.has(t) && t !== selected;
    b.onclick = () => onPick(t);
    container.appendChild(b);
  }
}

let listTimer = null;
function showLobbyHome() {
  view.setIdle(true);
  $('#lobby').classList.remove('hidden');
  $('#hud').classList.add('hidden');
  $('#overlay').classList.add('hidden');
  $('#lobby-home').classList.remove('hidden');
  $('#lobby-room').classList.add('hidden');
  $('#name').value = localStorage.getItem('mlan.name') || '';
  const code = new URLSearchParams(location.search).get('sala');
  if (code) $('#join-code').value = code.toUpperCase();
  const pick = (t) => { pickedToken = t; localStorage.setItem('mlan.token', t); tokenPicker($('#token-picker'), t, new Set(), pick); };
  pick(pickedToken);
  refreshRooms();
  clearInterval(listTimer);
  listTimer = setInterval(refreshRooms, 3000);
}

async function refreshRooms() {
  if ($('#lobby-home').classList.contains('hidden')) return clearInterval(listTimer);
  const res = await emit('room:list');
  const ul = $('#room-list');
  ul.innerHTML = '';
  (res.rooms || []).forEach((r) => {
    const li = el('li', {}, `<span>Sala de ${esc(r.host)} · ${r.players}/4</span><b>${r.code}</b>`);
    li.onclick = () => { $('#join-code').value = r.code; join(); };
    ul.appendChild(li);
  });
}

function playerName() {
  const n = $('#name').value.trim();
  if (!n) { toast('Escribe tu nombre'); $('#name').focus(); return null; }
  localStorage.setItem('mlan.name', n);
  return n;
}

async function create() {
  const name = playerName();
  if (!name) return;
  sfx.unlock();
  const res = await emit('room:create', { name, token: pickedToken });
  if (res.ok) saveSession(res);
}
async function join() {
  const name = playerName();
  if (!name) return;
  sfx.unlock();
  const code = $('#join-code').value.trim().toUpperCase();
  if (code.length !== 4) return toast('El código tiene 4 letras');
  // Si la ficha elegida está ocupada, el servidor asigna otra libre
  let res = await emit('room:join', { code, name, token: pickedToken });
  if (!res.ok && /ficha/.test(res.error)) res = await emit('room:join', { code, name });
  if (res.ok) saveSession(res);
}

$('#btn-create').onclick = create;
$('#btn-join').onclick = join;
$('#join-code').addEventListener('keydown', (e) => e.key === 'Enter' && join());
$('#btn-bot').onclick = () => emit('room:addBot');
$('#btn-start').onclick = () => { sfx.unlock(); emit('game:start'); };
$('#btn-leave-lobby').onclick = async () => { await emit('room:leave'); clearSession(); showLobbyHome(); };

function renderLobbyRoom(s) {
  view.setIdle(true);
  $('#lobby').classList.remove('hidden');
  $('#hud').classList.add('hidden');
  $('#lobby-home').classList.add('hidden');
  $('#lobby-room').classList.remove('hidden');
  $('#room-code').textContent = s.id;
  $('#room-url').textContent = `${location.origin}/?sala=${s.id}`;
  const me = s.players.find((p) => p.id === session.playerId);
  const host = s.hostId === session.playerId;
  const ul = $('#lobby-players');
  ul.innerHTML = '';
  for (const p of s.players) {
    const tags = [p.id === s.hostId ? 'Anfitrión' : '', p.kind === 'bot' ? 'PC' : '', p.id === session.playerId ? 'Tú' : ''].filter(Boolean);
    const li = el('li', {}, `<img src="/assets/tokens/${p.token}.png" alt=""><span class="grow">${esc(p.name)}</span>${tags.map((t) => `<span class="tag">${t}</span>`).join('')}${p.kind === 'human' ? `<span class="dot ${p.connected ? '' : 'off'}"></span>` : ''}`);
    li.style.setProperty('--c', p.color);
    if (host && p.id !== session.playerId) {
      const k = el('button', { className: 'kick', title: 'Quitar', type: 'button' }, '✕');
      k.onclick = () => emit('room:kick', { playerId: p.id });
      li.appendChild(k);
    }
    ul.appendChild(li);
  }
  const taken = new Set(s.players.map((p) => p.token));
  if (me) tokenPicker($('#token-picker-room'), me.token, taken, (t) => emit('room:token', { token: t }));
  $('#btn-bot').classList.toggle('hidden', !host);
  $('#btn-start').classList.toggle('hidden', !host);
  $('#btn-bot').disabled = s.players.length >= 4;
  $('#btn-start').disabled = s.players.length < 2;
  $('#lobby-hint').textContent = host
    ? (s.players.length < 2 ? 'Comparte el código o añade la PC. Se necesitan 2 a 4 jugadores.' : '¡Todo listo! Pulsa Empezar cuando estén todos.')
    : 'Esperando a que el anfitrión empiece la partida…';
  view.syncPlayers(s.players.map((p) => ({ ...p, position: 0 })));
  view.snap(s);
}

// ---------------------------------------------------------------- Reproducción de estados
async function drain() {
  playing = true;
  while (queue.length) {
    const s = queue.shift();
    const animate = shown && s.seq === shown.seq + 1 && s.events && s.events.length && queue.length < 3;
    if (animate) {
      busy = true;
      renderActions(shown);
      try { await playEvents(shown, s); } catch (e) { console.error(e); }
      busy = false;
    }
    applyState(s);
  }
  playing = false;
}

const playerOf = (s, id) => s.players.find((p) => p.id === id);

async function playEvents(prev, s) {
  view.syncPlayers(prev.players);
  displayMoney = Object.fromEntries(prev.players.map((p) => [p.id, p.money]));
  for (const e of s.events) {
    switch (e.type) {
      case 'order':
        await showOrder(s, e);
        break;
      case 'roll':
        sfx.dice();
        setTurnLabel(s, `${esc(playerOf(s, e.playerId).name)} tira los dados…`);
        await view.rollDice(e.dice);
        setTurnLabel(s, `${esc(playerOf(s, e.playerId).name)} sacó <b>${e.dice[0] + e.dice[1]}</b>`);
        break;
      case 'move':
        if (e.steps) await view.hop(e.playerId, e.from, e.steps, s.players);
        else {
          if (e.jail) { sfx.jail(); floater(e.playerId, '¡A la cárcel!', 'info'); }
          await view.jump(e.playerId, e.to, s.players);
        }
        break;
      case 'pay':
        if (e.to) { displayMoney[e.to] += e.amount; floater(e.to, `+${money(e.amount)}`, 'plus'); sfx.coin(); }
        if (e.from) { displayMoney[e.from] -= e.amount; floater(e.from, `−${money(e.amount)}`, 'minus'); if (!e.to) sfx.pay(); }
        renderPlayers(s, true);
        await wait(e.reason === 'salary' ? 450 : 650);
        break;
      case 'buy': {
        const p = playerOf(s, e.playerId);
        displayMoney[e.playerId] -= e.price;
        view.addMarker(e.index, e.playerId, p.color, true);
        floater(e.playerId, `¡${esc(board[e.index].name)}!`, 'info');
        sfx.buy();
        if (view.pawnPosition) view.burst(view.pawnPosition(e.playerId), [p.color, '#ffd66b', '#ffffff'], 70, 0.8);
        renderPlayers(s, true);
        await wait(700);
        break;
      }
      case 'card':
        view.liftCard(e.deck);
        sfx.card();
        await showCard(e.deck, e.card.text);
        break;
      case 'bankrupt':
        floater(e.playerId, '¡Bancarrota!', 'minus');
        sfx.jail();
        await wait(900);
        break;
      case 'gameOver': {
        sfx.win();
        const colors = s.players.map((p) => p.color).concat('#ffd66b');
        if (view.pawnPosition) { view.burst(view.pawnPosition(e.winnerId), colors, 200, 1.4); }
        await wait(1200);
        break;
      }
      case 'turn':
        if (e.playerId === session.playerId) sfx.turn();
        break;
    }
  }
}

function applyState(s) {
  const prevPhase = lastPhase;
  shown = s;
  lastPhase = s.phase;
  if (s.phase === 'lobby') return renderLobbyRoom(s);
  $('#lobby').classList.add('hidden');
  $('#hud').classList.remove('hidden');
  if (prevPhase !== 'turn' && prevPhase !== 'ended') view.setIdle(false);
  $('#hud-code').textContent = s.id;
  displayMoney = Object.fromEntries(s.players.map((p) => [p.id, p.money]));
  view.snap(s);
  renderPlayers(s, false);
  renderLog(s);
  renderActions(s);
  if (s.phase === 'ended') showGameOver(s);
}

// ---------------------------------------------------------------- HUD
const prevMoney = {};
function renderPlayers(s, animated) {
  const box = $('#players');
  const counts = {};
  for (const id of Object.values(s.owners)) counts[id] = (counts[id] || 0) + 1;
  box.innerHTML = '';
  const ordered = s.order.length ? s.order.map((id) => playerOf(s, id)) : s.players;
  for (const p of ordered) {
    const m = displayMoney[p.id] ?? p.money;
    const active = s.phase === 'turn' && s.turn.playerId === p.id;
    const div = el('div', { className: `player${active ? ' active' : ''}${p.bankrupt ? ' bankrupt' : ''}` });
    div.style.setProperty('--c', p.color);
    div.innerHTML = `
      <div class="avatar"><img src="/assets/tokens/${p.token}.png" alt=""></div>
      <div><div class="name">${p.kind === 'human' ? `<span class="dot ${p.connected ? '' : 'off'}"></span>` : ''}${esc(p.name)}${p.id === session.playerId ? ' <small class="muted">(tú)</small>' : ''}</div>
      <div class="sub">${counts[p.id] || 0} propiedades · ${esc(board[p.position].name)}</div></div>
      <div class="money">${money(m)}</div>`;
    if (animated && prevMoney[p.id] !== undefined && prevMoney[p.id] !== m) {
      div.querySelector('.money').classList.add(m > prevMoney[p.id] ? 'flash-up' : 'flash-down');
    }
    prevMoney[p.id] = m;
    box.appendChild(div);
  }
}

function renderLog(s) {
  const ol = $('#log');
  ol.innerHTML = s.log.slice(-40).map((l) => `<li>${esc(l)}</li>`).join('');
  ol.scrollTop = ol.scrollHeight;
}

function setTurnLabel(s, html) {
  const cur = s.turn && playerOf(s, s.turn.playerId);
  $('#turn-label').innerHTML = `${cur ? `<img src="/assets/tokens/${cur.token}.png" alt="">` : ''}<span>${html}</span>`;
}

function renderActions(s) {
  const box = $('#actions');
  box.innerHTML = '';
  if (s.phase === 'ended') { setTurnLabel(s, 'Partida terminada'); return; }
  if (s.phase !== 'turn') return;
  const cur = playerOf(s, s.turn.playerId);
  const mine = s.turn.playerId === session.playerId;
  if (busy) return;
  const btn = (label, cls, event) => {
    const b = el('button', { className: `btn ${cls}`, type: 'button' }, label);
    b.onclick = async () => {
      b.disabled = true;
      sfx.unlock();
      const res = await emit(event);
      if (!res.ok) b.disabled = false;
    };
    box.appendChild(b);
    return b;
  };
  if (!mine) {
    setTurnLabel(s, `Turno de <b>${esc(cur.name)}</b>${cur.kind === 'bot' ? ' · pensando…' : cur.connected ? '' : ' · desconectado'}`);
    return;
  }
  const here = board[cur.position];
  switch (s.turn.step) {
    case 'roll':
      setTurnLabel(s, '<b>¡Tu turno!</b>');
      btn('Tirar dados', 'gold pulse', 'turn:roll');
      break;
    case 'decide':
      setTurnLabel(s, `¿Comprar <b>${esc(here.name)}</b>?`);
      btn(`Comprar ${money(here.price)}`, 'green pulse', 'turn:buy');
      btn('No comprar', 'ghost', 'turn:pass');
      break;
    case 'jail':
      setTurnLabel(s, 'Estás en la cárcel');
      btn('Pagar multa $50', 'red pulse', 'turn:payFine');
      break;
    case 'done':
      setTurnLabel(s, s.turn.dice ? `Sacaste <b>${s.turn.dice[0] + s.turn.dice[1]}</b> · ${esc(here.name)}` : 'Tu turno');
      btn('Terminar turno', 'gold', 'turn:end');
      break;
  }
}

function floater(playerId, text, cls) {
  if (!view.screenOf) return;
  const { x, y } = view.screenOf(playerId);
  const f = el('div', { className: `floater ${cls}` }, text);
  f.style.left = `${x}px`;
  f.style.top = `${y}px`;
  $('#floaters').appendChild(f);
  setTimeout(() => f.remove(), 1700);
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  sfx.error();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 2800);
}

// ---------------------------------------------------------------- Modales
function showCard(deck, text) {
  const m = $('#card');
  m.className = `modal ${deck}`;
  m.querySelector('h3').textContent = deck === 'chance' ? 'Suerte' : 'Arca Comunal';
  m.querySelector('p').textContent = text;
  // Reinicia la animación
  const inner = m.querySelector('.flip-inner');
  inner.style.animation = 'none';
  void inner.offsetWidth;
  inner.style.animation = '';
  return new Promise((resolve) => {
    let done = false;
    const close = () => { if (done) return; done = true; m.classList.add('hidden'); resolve(); };
    m.onclick = close;
    setTimeout(close, 2600);
  });
}

function diceImgs(d) {
  return `<span class="dice-mini">${d.map((v) => `<img src="/assets/dice-${v}.png" alt="${v}">`).join('')}</span>`;
}

async function showOrder(s, e) {
  const ov = $('#overlay');
  const panel = ov.querySelector('.panel');
  const last = e.rounds[e.rounds.length - 1];
  const rows = s.players.map((p) => {
    const r = [...e.rounds].reverse().map((round) => round.find((x) => x.playerId === p.id)).find(Boolean);
    return `<li style="--c:${p.color}"><img src="/assets/tokens/${p.token}.png" alt=""><span class="grow">${esc(p.name)}</span>${diceImgs(r.dice)}<span class="val">${r.dice[0] + r.dice[1]}</span></li>`;
  }).join('');
  panel.innerHTML = `<h2>Orden de juego</h2><ul class="rank">${rows}</ul>
    <p>${e.rounds.length > 1 ? 'Hubo empate y se volvió a tirar. ' : ''}Empieza <b>${esc(playerOf(s, e.first).name)}</b></p>`;
  ov.classList.remove('hidden');
  sfx.dice();
  void last;
  await wait(2800);
  ov.classList.add('hidden');
}

function showGameOver(s) {
  const r = s.result;
  if (!r) return;
  const ov = $('#overlay');
  const winner = playerOf(s, r.winnerId);
  const loser = playerOf(s, r.loserId);
  const rows = r.ranking.map((x, k) => {
    const p = playerOf(s, x.id);
    return `<li style="--c:${p.color}"><b>${k + 1}</b><img src="/assets/tokens/${p.token}.png" alt=""><span class="grow">${esc(p.name)}</span><span class="val">${p.bankrupt ? 'Bancarrota' : money(x.worth)}</span></li>`;
  }).join('');
  ov.querySelector('.panel').innerHTML = `<div class="trophy">🏆</div><h2>¡${esc(winner.name)} gana!</h2>
    <p class="muted">${esc(loser.name)} quedó en bancarrota. Patrimonio = dinero + precio de propiedades.</p>
    <ul class="rank">${rows}</ul>
    <button class="btn gold" id="btn-again" type="button">Volver al inicio</button>`;
  ov.classList.remove('hidden');
  $('#btn-again').onclick = () => { ov.classList.add('hidden'); clearSession(); showLobbyHome(); };
}

function showDeed(index) {
  const sq = board[index];
  if (!['property', 'station', 'utility'].includes(sq.type)) return;
  const s = shown;
  const ownerId = s && s.owners[index];
  const owner = ownerId && playerOf(s, ownerId);
  const group = board.filter((b) => b.group === sq.group);
  const owned = ownerId ? group.filter((b) => s.owners[b.index] === ownerId).length : 0;
  let rows = '';
  if (sq.type === 'property') {
    const opts = [[1, Math.floor(sq.price / 2)], [2, sq.price], [3, sq.price * 2]].slice(0, group.length);
    rows = opts.map(([n, v]) => `<tr class="${owned === n ? 'cur' : ''}"><td>Con ${n} de ${group.length} del grupo</td><td>${money(v)}</td></tr>`).join('');
  } else if (sq.type === 'station') {
    rows = [75, 100, 125, 150].map((v, k) => `<tr class="${owned === k + 1 ? 'cur' : ''}"><td>Con ${k + 1} estación${k ? 'es' : ''}</td><td>${money(v)}</td></tr>`).join('');
  } else {
    rows = `<tr class="${owned === 1 ? 'cur' : ''}"><td>Con 1 servicio</td><td>4 × dados</td></tr><tr class="${owned === 2 ? 'cur' : ''}"><td>Con 2 servicios</td><td>10 × dados</td></tr>`;
  }
  const m = $('#deed');
  const light = ['yellow', 'lightblue'].includes(sq.group);
  m.querySelector('.deed-head').style.setProperty('--c', sq.color);
  m.querySelector('.deed-head').style.setProperty('--fg', light ? '#1b1b1b' : '#fff');
  m.querySelector('.deed-head small').textContent = sq.type === 'property' ? `TÍTULO · ${GROUP_LABEL[sq.group].toUpperCase()}` : GROUP_LABEL[sq.group].toUpperCase();
  m.querySelector('h2').textContent = sq.name;
  m.querySelector('.deed-body').innerHTML = `<table><tr><td>Precio</td><td>${money(sq.price)}</td></tr>${rows}</table>
    <div class="owner">${owner ? `Dueño: <b style="color:${owner.color}">${esc(owner.name)}</b>` : 'Sin dueño'}</div>`;
  m.classList.remove('hidden');
}
$('#deed').addEventListener('click', (e) => { if (e.target.id === 'deed' || e.target.dataset.close !== undefined) $('#deed').classList.add('hidden'); });

// ---------------------------------------------------------------- Barra superior
const soundBtn = $('#btn-sound');
soundBtn.classList.toggle('off', sfx.muted);
soundBtn.onclick = () => soundBtn.classList.toggle('off', sfx.toggle());
$('#btn-camera').onclick = () => toast_info(view.cycleCamera());
$('#btn-log').onclick = () => $('#sidebar').classList.toggle('open');

function toast_info(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.style.background = 'rgba(20,40,30,.92)';
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.add('hidden'); t.style.background = ''; }, 1400);
}

if (!socket.connected && !session) showLobbyHome();
