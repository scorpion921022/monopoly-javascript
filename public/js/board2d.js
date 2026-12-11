// Tablero 2D de respaldo para equipos sin WebGL: usa la imagen y coordenadas del juego original.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Board2D {
  constructor(root, board) {
    this.root = root;
    this.board = board;
    this.toks = new Map();
    this.onTileClick = () => {};
  }
  async init() {
    this.root.classList.remove('hidden');
    this.root.innerHTML = '<div class="b2d"><img src="/assets/board.png" alt="Tablero"></div>';
    this.wrap = this.root.firstChild;
    this.wrap.addEventListener('click', (e) => {
      const r = this.wrap.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 100, y = ((e.clientY - r.top) / r.height) * 100;
      const sq = this.board.find((b) => b.hitbox && x >= b.hitbox.x1 && x <= b.hitbox.x2 && y >= b.hitbox.y1 && y <= b.hitbox.y2);
      if (sq) this.onTileClick(sq.index);
    });
  }
  setIdle() {}
  setActive() {}
  cycleCamera() { return 'Vista 2D'; }
  place(id, index, slot = 0) {
    const el = this.toks.get(id);
    if (!el) return;
    const t = this.board[index].token;
    el.style.left = `${t.x + (slot % 2) * 2.5 - 1.2}%`;
    el.style.top = `${t.y + Math.floor(slot / 2) * 2.5 - 1.2}%`;
  }
  syncPlayers(players) {
    for (const [id, el] of this.toks) if (!players.some((p) => p.id === id)) { el.remove(); this.toks.delete(id); }
    players.forEach((p) => {
      let el = this.toks.get(p.id);
      if (!el) {
        el = document.createElement('img');
        el.className = 'tok';
        this.wrap.appendChild(el);
        this.toks.set(p.id, el);
      }
      el.src = `/assets/tokens/${p.token}-token.png`;
      el.style.display = p.bankrupt ? 'none' : '';
    });
  }
  snap(state) {
    this.syncPlayers(state.players);
    state.players.forEach((p, k) => this.place(p.id, p.position, k));
  }
  syncOwners() {}
  addMarker() {}
  async rollDice() { await wait(400); }
  async hop(id, from, steps, players, onPassGo) {
    let i = from;
    for (let n = 0; n < steps; n++) {
      i = (i + 1) % 40;
      if (i === 0 && onPassGo) onPassGo();
      this.place(id, i, players.findIndex((p) => p.id === id));
      await wait(120);
    }
  }
  async jump(id, to, players) { this.place(id, to, players.findIndex((p) => p.id === id)); await wait(350); }
  flashTile() {}
  liftCard() {}
  burst() {}
  screenOf(id) {
    const el = this.toks.get(id);
    if (!el) return { x: innerWidth / 2, y: innerHeight / 2 };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top };
  }
}
