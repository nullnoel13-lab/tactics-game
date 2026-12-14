// Emberfall Tactics — an original turn-based tactics campaign in one canvas.
// Five heroes, three hand-built maps, terrain that matters, counters, healing,
// reinforcements and a boss. No assets, no network: every tile, unit, particle
// and sound below is drawn or synthesised by this file. Mouse and keyboard.
'use strict';

const W = 1280, H = 720, COLS = 12, ROWS = 8, TILE = 68, BX = 32, BY = 104;
const PANEL_X = 872, PANEL_W = 376;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

// Deterministic RNG so ?seed= and the screenshot scenes are repeatable.
let seed = (Number(params.get('seed')) || 20261214) >>> 0;
function rng() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const key = (x, y) => x + ',' + y;
const sleep = ms => new Promise(r => setTimeout(r, SHOT ? 0 : ms));

// ------------------------------------------------------------------ data
const CLASSES = {
  knight:   { name:'Knight',   hp:32, atk:11, def:5, move:4, range:[1,1], color:'#3f7fdb', dark:'#24497e', weapon:'sword',    blurb:'Armoured front line. Holds forests and forts.' },
  lancer:   { name:'Lancer',   hp:27, atk:10, def:3, move:6, range:[1,1], color:'#2fb3a3', dark:'#17685e', weapon:'lance',    blurb:'Fast rider. +3 damage after moving 4+ tiles.' },
  archer:   { name:'Archer',   hp:22, atk:10, def:2, move:4, range:[2,3], color:'#58b368', dark:'#2e6b3a', weapon:'bow',      blurb:'Shoots 2–3 tiles. Cannot counter up close.' },
  mage:     { name:'Mage',     hp:20, atk:12, def:1, move:4, range:[1,2], color:'#9a6bff', dark:'#5b3aa8', weapon:'staff',    blurb:'Ember magic splashes neighbours for 40%.' },
  cleric:   { name:'Cleric',   hp:23, atk:6,  def:2, move:4, range:[1,2], color:'#f2c14e', dark:'#9a7414', weapon:'mace', heal:13, blurb:'Heals an ally 1–2 tiles away for 13+.' },
  raider:   { name:'Raider',   hp:24, atk:10, def:2, move:5, range:[1,1], color:'#d95555', dark:'#7e2a2a', weapon:'axe',      blurb:'Quick and reckless.' },
  crossbow: { name:'Crossbow', hp:20, atk:9,  def:2, move:4, range:[2,3], color:'#c96a3b', dark:'#7a3d1e', weapon:'crossbow', blurb:'Deadly at range, helpless adjacent.' },
  hexer:    { name:'Hexer',    hp:19, atk:11, def:1, move:4, range:[1,2], color:'#b04a8a', dark:'#66264e', weapon:'orb', splash:true, blurb:'Hexes splash like mage-fire.' },
  brute:    { name:'Brute',    hp:36, atk:13, def:4, move:4, range:[1,1], color:'#8a4a3a', dark:'#4f281e', weapon:'club',     blurb:'A wall that hits back.' },
  warden:   { name:'Ember Warden', hp:52, atk:14, def:6, move:4, range:[1,2], color:'#e03a2f', dark:'#6e130d', weapon:'greatsword', boss:true, blurb:'Guardian of the throne. Break him.' },
};
const TERRAIN = {
  '.': { name:'Plain',  cost:1, def:0, avoid:0,  note:'Open ground.' },
  'R': { name:'Road',   cost:1, def:0, avoid:0,  note:'Fast, exposed.' },
  'F': { name:'Forest', cost:2, def:2, avoid:15, note:'+2 DEF, +15% avoid. Costs 2 to enter.' },
  'H': { name:'Hill',   cost:2, def:1, avoid:10, note:'+1 DEF, +10% avoid, +1 ATK. Costs 2.' },
  'T': { name:'Fort',   cost:1, def:3, avoid:15, note:'+3 DEF, +15% avoid, heals 3 each turn.' },
  'W': { name:'River',  cost:99, def:0, avoid:0, note:'Impassable. Use the bridge.' },
  '#': { name:'Wall',   cost:99, def:0, avoid:0, note:'Impassable stone.' },
};
const LEVELS = [
  { name:'Chapter 1 — Verdant Crossing', objective:'Rout every raider on the road.',
    map:['............','.FF...RR.FF.','.FF..HRR.H..','....HHRR.WW.','..F...RR.WW.','..F..HRR..F.','....FFRR.FF.','.....TT.....'],
    heroes:[['knight','Bram',4,6],['lancer','Kael',7,6],['archer','Sella',3,7],['mage','Mira',5,7],['cleric','Noor',6,7]],
    foes:[['raider','Raider',3,1],['raider','Raider',8,1],['crossbow','Crossbow',6,0],['hexer','Hexer',9,2],['raider','Raider',5,2]] },
  { name:'Chapter 2 — The Ashen Ford', objective:'Cross the bridge. Hold the ford.',
    map:['....FF..FF..','.FF...HH..F.','..##..WW..#.','....F.WW.F..','.RRRRRRRRR..','..F..WW..F..','.HH..WW.FF..','....TT......'],
    heroes:[['knight','Bram',4,6],['lancer','Kael',7,6],['archer','Sella',3,7],['mage','Mira',5,7],['cleric','Noor',6,7]],
    foes:[['raider','Raider',2,1],['brute','Brute',6,1],['crossbow','Crossbow',9,1],['hexer','Hexer',4,2],['raider','Raider',8,3],['crossbow','Crossbow',1,3]],
    reinforce:{ round:3, units:[['raider','Raider',0,0],['hexer','Hexer',11,0]] } },
  { name:'Chapter 3 — Ember Throne', objective:'Defeat the Ember Warden.',
    map:['#..FF....FF.','##..H..H..##','..F.####.F..','....#TT#....','.F..#..#..F.','.FF.H..H.FF.','....RRRR....','..F.RTTR.F..'],
    heroes:[['knight','Bram',4,6],['lancer','Kael',7,6],['archer','Sella',3,7],['mage','Mira',5,7],['cleric','Noor',6,7]],
    foes:[['warden','Ember Warden',6,3],['hexer','Hexer',7,3],['brute','Brute',2,3],['brute','Brute',9,3],['crossbow','Crossbow',1,1],['crossbow','Crossbow',10,1],['raider','Raider',5,2]],
    reinforce:{ round:4, units:[['raider','Raider',0,4],['raider','Raider',11,4]] } },
];

// ------------------------------------------------------------------ state
const G = {
  screen:'title',        // title | play | clear | over
  level:0, round:1, phase:'player', busy:false, help:false, hard:false,
  units:[], selected:null, movedFrom:null, reach:new Map(), targets:[],
  hover:null, cursor:{x:4,y:6}, danger:false, threat:new Set(),
  log:[], effects:[], banner:null, shake:0, generation:0,
  kills:0, losses:0, score:0, snapshot:null, reinforced:false, muted:false,
  buttons:[], time:0,
};
let uid = 1;
function makeUnit(cls, name, x, y, team) {
  const c = CLASSES[cls];
  const bonus = (team === 'foe' && G.hard) ? { hp:4, atk:1 } : { hp:0, atk:0 };
  return { id:uid++, cls, name, x, y, team, hp:c.hp + bonus.hp, maxHp:c.hp + bonus.hp,
    atk:c.atk + bonus.atk, def:c.def, move:c.move, range:c.range.slice(),
    level:1, xp:0, acted:false, alive:true, movedDist:0, ox:0, oy:0, flash:0 };
}
function tileAt(x, y) { return (x < 0 || y < 0 || x >= COLS || y >= ROWS) ? '#' : LEVELS[G.level].map[y][x]; }
function unitAt(x, y) { return G.units.find(u => u.alive && u.x === x && u.y === y) || null; }
function heroes() { return G.units.filter(u => u.alive && u.team === 'hero'); }
function foes() { return G.units.filter(u => u.alive && u.team === 'foe'); }
function log(msg) { G.log.unshift(msg); G.log = G.log.slice(0, 6); announce(msg); }
function announce(msg) { statusEl.textContent = msg; }
function banner(text, sub) { G.banner = { text, sub:sub || '', t:0 }; }

function loadLevel(idx, keepParty) {
  const L = LEVELS[idx];
  G.level = idx; G.round = 1; G.phase = 'player'; G.selected = null; G.movedFrom = null;
  G.reach = new Map(); G.targets = []; G.effects = []; G.reinforced = false; G.busy = false;
  const old = keepParty ? heroes() : [];
  G.units = L.heroes.map(([cls, name, x, y]) => {
    const prev = old.find(u => u.cls === cls);
    if (!prev) return makeUnit(cls, name, x, y, 'hero');
    prev.x = x; prev.y = y; prev.alive = true; prev.acted = false; prev.ox = prev.oy = 0;
    prev.hp = clamp(prev.hp + Math.ceil((prev.maxHp - prev.hp) / 2), Math.ceil(prev.maxHp / 2), prev.maxHp);
    return prev;
  });
  for (const [cls, name, x, y] of L.foes) G.units.push(makeUnit(cls, name, x, y, 'foe'));
  G.snapshot = heroes().map(u => ({ ...u, range:u.range.slice() }));
  G.cursor = { x:G.units[0].x, y:G.units[0].y };
  computeThreat();
  log(L.objective);
}

// ------------------------------------------------------------- movement
// Dijkstra over terrain costs. Enemies block; allies can be passed, not shared.
function reachable(unit) {
  const best = new Map([[key(unit.x, unit.y), { x:unit.x, y:unit.y, cost:0, from:null }]]);
  const queue = [{ x:unit.x, y:unit.y, cost:0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
      const cost = cur.cost + TERRAIN[tileAt(x, y)].cost;
      if (cost > unit.move) continue;
      const occ = unitAt(x, y);
      if (occ && occ.team !== unit.team) continue;
      const k = key(x, y);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { x, y, cost, from:key(cur.x, cur.y) });
        queue.push({ x, y, cost });
      }
    }
  }
  for (const [k, v] of [...best]) { const occ = unitAt(v.x, v.y); if (occ && occ !== unit) best.delete(k); }
  return best;
}
function pathTo(reach, x, y) {
  const path = []; let k = key(x, y);
  while (k) { const n = reach.get(k); if (!n) break; path.unshift({ x:n.x, y:n.y }); k = n.from; }
  return path;
}
function targetsFrom(unit, x, y) {
  return G.units.filter(u => {
    if (!u.alive || u === unit) return false;
    const d = Math.abs(u.x - x) + Math.abs(u.y - y);
    if (d < unit.range[0] || d > unit.range[1]) return false;
    if (u.team !== unit.team) return true;
    return CLASSES[unit.cls].heal && u.hp < u.maxHp;   // cleric may heal allies
  });
}
function computeThreat() {
  G.threat = new Set();
  for (const f of foes()) for (const t of reachable(f).values())
    for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
      const d = Math.abs(x - t.x) + Math.abs(y - t.y);
      if (d >= f.range[0] && d <= f.range[1]) G.threat.add(key(x, y));
    }
}

// --------------------------------------------------------------- combat
function forecast(att, def, fromX = att.x, fromY = att.y) {
  const tDef = TERRAIN[tileAt(def.x, def.y)], tAtt = TERRAIN[tileAt(fromX, fromY)];
  let atk = att.atk + (tileAt(fromX, fromY) === 'H' ? 1 : 0);
  if (att.cls === 'lancer' && att.movedDist >= 4) atk += 3;
  const dmg = Math.max(1, atk - def.def - tDef.def);
  const hit = clamp(95 - tDef.avoid - (def.cls === 'lancer' ? 5 : 0), 55, 98);
  const d = Math.abs(def.x - fromX) + Math.abs(def.y - fromY);
  let counter = null;
  if (def.team !== att.team && d >= def.range[0] && d <= def.range[1]) {
    counter = { dmg:Math.max(1, def.atk + (tileAt(def.x, def.y) === 'H' ? 1 : 0) - att.def - tAtt.def),
                hit:clamp(95 - tAtt.avoid, 55, 98) };
  }
  return { dmg, hit, crit:10, counter };
}
function floater(x, y, text, color, big) {
  G.effects.push({ kind:'text', x:BX + x * TILE + TILE / 2, y:BY + y * TILE + 14, text, color, t:0, life:1.25, big:!!big });
}
function burst(x, y, color, n = 16) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, s = 30 + rng() * 110;
    G.effects.push({ kind:'dot', x:BX + x * TILE + TILE / 2, y:BY + y * TILE + TILE / 2,
      vx:Math.cos(a) * s, vy:Math.sin(a) * s - 40, color, t:0, life:0.55 + rng() * 0.4, r:2 + rng() * 3 });
  }
}
function gainXp(unit, amount) {
  if (unit.team !== 'hero' || !unit.alive) return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100; unit.level++; unit.maxHp += 3; unit.hp = Math.min(unit.maxHp, unit.hp + 8);
    unit.atk += 1; if (unit.level % 2 === 0) unit.def += 1;
    floater(unit.x, unit.y, 'LEVEL UP!', '#ffd94e', true); burst(unit.x, unit.y, '#ffd94e', 24);
    log(`${unit.name} reached level ${unit.level}!`); sfx('level');
  }
}
async function strike(att, def, isCounter) {
  const ranged = dist(att, def) > 1 || att.cls === 'mage' || att.cls === 'hexer';
  if (ranged) {
    G.effects.push({ kind:'shot', x1:BX + att.x * TILE + 34, y1:BY + att.y * TILE + 30,
      x2:BX + def.x * TILE + 34, y2:BY + def.y * TILE + 30, t:0, life:0.3,
      color: att.team === 'hero' ? '#ffe08a' : '#ff9a7a' });
    sfx('shoot');
  } else {
    att.ox = Math.sign(def.x - att.x) * 16; att.oy = Math.sign(def.y - att.y) * 12; sfx('hit');
  }
  await sleep(300); att.ox = att.oy = 0;
  const f = forecast(att, def);
  if (rng() * 100 >= f.hit) { floater(def.x, def.y, 'MISS', '#cfd8e6'); log(`${att.name} missed ${def.name}.`); return; }
  const crit = rng() * 100 < f.crit;
  const dmg = Math.max(1, Math.round((f.dmg + (rng() < 0.5 ? 0 : 1)) * (crit ? 1.6 : 1)));
  def.hp -= dmg; def.flash = 0.25; G.shake = crit ? 6 : 3;
  floater(def.x, def.y, (crit ? 'CRIT ' : '') + '-' + dmg, crit ? '#ffd94e' : '#ff6b5e', crit);
  burst(def.x, def.y, crit ? '#ffd94e' : '#ff8a70', crit ? 26 : 15);
  log(`${att.name} ${isCounter ? 'countered ' : 'hit '}${def.name} for ${dmg}${crit ? ' (critical!)' : ''}.`);
  // Mage / hexer splash: neighbours of the target take 40%.
  if (CLASSES[att.cls].splash || att.cls === 'mage') {
    for (const u of G.units.filter(u => u.alive && u.team === def.team && u !== def && dist(u, def) === 1)) {
      const splash = Math.max(1, Math.round(dmg * 0.4)); u.hp -= splash;
      floater(u.x, u.y, '-' + splash, '#ffb37a'); checkDeath(u, att);
    }
  }
  gainXp(att, def.hp <= 0 ? 55 : 28);
  checkDeath(def, att);
}
function checkDeath(unit, killer) {
  if (unit.hp > 0 || !unit.alive) return;
  unit.hp = 0; unit.alive = false; burst(unit.x, unit.y, CLASSES[unit.cls].color, 30);
  floater(unit.x, unit.y, 'FALLEN', '#ffffff', true); sfx('down');
  if (unit.team === 'foe') { G.kills++; G.score += CLASSES[unit.cls].boss ? 1000 : 150; log(`${unit.name} is defeated!`); }
  else { G.losses++; log(`${unit.name} has fallen!`); }
  if (G.selected === unit) clearSelection();
  computeThreat();
}
async function attack(att, def) {
  if (def.team === att.team) {           // cleric heal
    const amount = Math.min(def.maxHp - def.hp, CLASSES[att.cls].heal + att.level);
    def.hp += amount; floater(def.x, def.y, '+' + amount, '#7dff9a', true);
    burst(def.x, def.y, '#7dff9a', 18); log(`${att.name} healed ${def.name} for ${amount}.`);
    sfx('heal'); gainXp(att, 35); await sleep(380); return;
  }
  await strike(att, def, false);
  if (def.alive && att.alive) {
    const d = dist(att, def);
    if (d >= def.range[0] && d <= def.range[1]) { await sleep(220); await strike(def, att, true); }
  }
  await sleep(240);
}
function checkEnd() {
  if (heroes().length === 0) {
    G.screen = 'over'; banner('DEFEAT', 'The ember fades…'); sfx('lose'); return true;
  }
  if (foes().length === 0) {
    G.score += Math.max(0, 600 - G.round * 40) + heroes().length * 100;
    if (G.level === LEVELS.length - 1) { G.screen = 'over'; banner('VICTORY!', 'The Ember Throne is yours.'); sfx('win'); }
    else { G.screen = 'clear'; banner('CHAPTER CLEAR!', 'Your heroes press on.'); sfx('win'); }
    return true;
  }
  return false;
}

// ------------------------------------------------------------ turn flow
function clearSelection() { G.selected = null; G.movedFrom = null; G.reach = new Map(); G.targets = []; }
function select(unit) {
  G.selected = unit; G.movedFrom = null;
  G.reach = reachable(unit); G.targets = targetsFrom(unit, unit.x, unit.y);
  G.cursor = { x:unit.x, y:unit.y }; sfx('select');
  announce(`${unit.name}, ${CLASSES[unit.cls].name}. ${G.reach.size - 1} tiles reachable.`);
}
async function animateMove(unit, path) {
  unit.movedDist = Math.max(0, path.length - 1);
  for (const step of path.slice(1)) {
    unit.x = step.x; unit.y = step.y; sfx('step'); await sleep(95);
  }
}
async function heroMoveTo(x, y) {
  const unit = G.selected, reach = G.reach;
  G.movedFrom = { x:unit.x, y:unit.y }; G.busy = true;
  await animateMove(unit, pathTo(reach, x, y));
  G.busy = false; G.reach = new Map();
  G.targets = targetsFrom(unit, unit.x, unit.y);
  if (!G.targets.length) log(`${unit.name} moved. Press WAIT or click them to finish.`);
  else log(`${unit.name} moved — choose a highlighted target, or WAIT.`);
}
function finishHero(unit) {
  unit.acted = true; clearSelection(); computeThreat();
  if (!checkEnd() && heroes().every(u => u.acted)) log('All heroes have acted — END TURN (E) when ready.');
}
function fortHeal(team) {
  for (const u of G.units.filter(u => u.alive && u.team === team && tileAt(u.x, u.y) === 'T' && u.hp < u.maxHp)) {
    u.hp = Math.min(u.maxHp, u.hp + 3); floater(u.x, u.y, '+3', '#7dff9a');
  }
}
// Enemy AI: score every reachable tile × every target it could hit from there.
// Damage, kills and soft targets (cleric/mage/archer) pull it in; expected
// counter damage, standing in the open and hero threat push it back. With no
// good shot it advances on the nearest hero and prefers cover.
function aiPlan(unit) {
  const reach = reachable(unit);
  let best = null;
  const soft = { cleric:26, mage:20, archer:16, lancer:8, knight:0 };
  for (const tile of reach.values()) {
    const terr = TERRAIN[tileAt(tile.x, tile.y)];
    const cover = terr.def * 4 + terr.avoid * 0.25;
    const nearest = Math.min(...heroes().map(h => Math.abs(h.x - tile.x) + Math.abs(h.y - tile.y)), 99);
    let score = cover - nearest * 2.2 + (CLASSES[unit.cls].boss && tileAt(tile.x, tile.y) === 'T' ? 18 : 0);
    let target = null;
    for (const h of heroes()) {
      const d = Math.abs(h.x - tile.x) + Math.abs(h.y - tile.y);
      if (d < unit.range[0] || d > unit.range[1]) continue;
      const save = unit.movedDist; unit.movedDist = Math.max(0, tile.cost);
      const f = forecast(unit, h, tile.x, tile.y); unit.movedDist = save;
      const expected = f.dmg * f.hit / 100;
      let s = 40 + expected * 5 + (soft[h.cls] || 0) + cover;
      if (f.dmg >= h.hp) s += 90;                       // secure the kill
      if (h.hp <= h.maxHp * 0.35) s += 18;              // finish the wounded
      if (f.counter) s -= f.counter.dmg * f.counter.hit / 100 * 3;
      if (!target || s > score) { score = Math.max(score, s); target = h; }
    }
    if (!best || score > best.score) best = { tile, target, score, reach };
  }
  return best;
}
async function enemyPhase(gen) {
  G.phase = 'enemy'; clearSelection(); banner('ENEMY PHASE', 'Hold the line!');
  fortHeal('foe'); await sleep(750);
  for (const foe of foes()) {
    if (gen !== G.generation || G.screen !== 'play') return;
    if (!foe.alive || !heroes().length) continue;
    const plan = aiPlan(foe);
    G.cursor = { x:foe.x, y:foe.y };
    if (plan.tile.x !== foe.x || plan.tile.y !== foe.y)
      await animateMove(foe, pathTo(plan.reach, plan.tile.x, plan.tile.y));
    if (plan.target && plan.target.alive) await attack(foe, plan.target);
    foe.acted = true; computeThreat();
    if (checkEnd()) return;
    await sleep(160);
  }
  // Reinforcements arrive after the enemy phase, so the player can react.
  const L = LEVELS[G.level];
  if (L.reinforce && !G.reinforced && G.round >= L.reinforce.round) {
    G.reinforced = true;
    for (const [cls, name, x, y] of L.reinforce.units)
      if (!unitAt(x, y)) { const u = makeUnit(cls, name, x, y, 'foe'); G.units.push(u); burst(x, y, '#ff9a7a', 22); }
    banner('REINFORCEMENTS!', 'More foes join the battle.'); log('Enemy reinforcements have arrived!');
    sfx('horn'); computeThreat(); await sleep(900);
  }
  G.round++; G.phase = 'player';
  for (const u of G.units) { u.acted = false; u.movedDist = 0; }
  fortHeal('hero'); computeThreat();
  banner('YOUR TURN', `Round ${G.round} — ${foes().length} foes remain.`);
  const first = heroes()[0]; if (first) G.cursor = { x:first.x, y:first.y };
}
async function endTurn() {
  if (G.screen !== 'play' || G.phase !== 'player' || G.busy) return;
  G.busy = true; const gen = G.generation;
  await enemyPhase(gen);
  if (gen === G.generation) G.busy = false;
}
function startCampaign() {
  G.generation++; G.kills = 0; G.losses = 0; G.score = 0; G.log = [];
  loadLevel(0, false); G.screen = 'play';
  banner('CHAPTER 1', LEVELS[0].objective); sfx('horn');
}
function retryChapter() {
  G.generation++;
  const snap = G.snapshot;
  loadLevel(G.level, false);
  // Restore the party exactly as it entered this chapter.
  G.units = G.units.filter(u => u.team === 'foe');
  for (const s of snap) G.units.unshift({ ...s, range:s.range.slice(), alive:true, acted:false });
  G.screen = 'play'; banner('TRY AGAIN', LEVELS[G.level].objective); computeThreat();
}

// ---------------------------------------------------------------- sound
let audio = null;
function sfx(kind) {
  if (G.muted || SHOT) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const notes = { select:[660], step:[220], hit:[140, 90], shoot:[880, 520], heal:[523, 659, 784],
      level:[523, 659, 784, 1046], down:[330, 196], horn:[392, 523], win:[523, 659, 784, 1046],
      lose:[392, 330, 262], click:[440] }[kind] || [440];
    notes.forEach((freq, i) => {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.09;
      o.type = kind === 'hit' || kind === 'down' ? 'sawtooth' : 'triangle'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.18);
    });
  } catch (e) { /* audio is a garnish, never a blocker */ }
}

// ---------------------------------------------------------------- input
function toLogical(ev) {
  const r = canvas.getBoundingClientRect();
  const scale = Math.min(r.width / W, r.height / H);
  return { x:(ev.clientX - r.left - (r.width - W * scale) / 2) / scale,
           y:(ev.clientY - r.top - (r.height - H * scale) / 2) / scale };
}
function tileFromPoint(p) {
  const x = Math.floor((p.x - BX) / TILE), y = Math.floor((p.y - BY) / TILE);
  return (x >= 0 && y >= 0 && x < COLS && y < ROWS) ? { x, y } : null;
}
async function clickTile(x, y) {
  if (G.screen !== 'play' || G.phase !== 'player' || G.busy || G.help) return;
  const unit = unitAt(x, y), sel = G.selected;
  if (sel && G.movedFrom) {                       // choosing attack / heal / wait
    const target = G.targets.find(u => u.x === x && u.y === y);
    if (target) { G.busy = true; await attack(sel, target); G.busy = false; finishHero(sel); return; }
    if (unit === sel) { finishHero(sel); return; }
    return;
  }
  if (sel && !G.movedFrom) {
    const target = G.targets.find(u => u.x === x && u.y === y);
    if (target && !(x === sel.x && y === sel.y)) {
      G.busy = true; await attack(sel, target); G.busy = false; finishHero(sel); return;
    }
    if (G.reach.has(key(x, y)) && !(x === sel.x && y === sel.y)) { await heroMoveTo(x, y); return; }
    if (unit === sel) { // clicked self: stay and open the action choice
      G.movedFrom = { x:sel.x, y:sel.y }; G.reach = new Map();
      G.targets = targetsFrom(sel, sel.x, sel.y);
      log(G.targets.length ? 'Choose a highlighted target, or WAIT.' : `${sel.name} waits.`);
      if (!G.targets.length) finishHero(sel);
      return;
    }
  }
  if (unit && unit.team === 'hero' && !unit.acted) select(unit);
  else if (unit && unit.team === 'hero') log(`${unit.name} has already acted this round.`);
  else if (!unit) clearSelection();
}
function pressButton(id) {
  sfx('click');
  if (id === 'start') startCampaign();
  else if (id === 'hard') { G.hard = !G.hard; log(`Difficulty: ${G.hard ? 'HARD' : 'NORMAL'}`); }
  else if (id === 'next') { G.generation++; loadLevel(G.level + 1, true); G.screen = 'play';
    banner(`CHAPTER ${G.level + 1}`, LEVELS[G.level].objective); sfx('horn'); }
  else if (id === 'retry') retryChapter();
  else if (id === 'again') { G.screen = 'title'; loadLevel(0, false); }
  else if (id === 'end') endTurn();
  else if (id === 'wait' && G.selected && G.phase === 'player' && !G.busy) finishHero(G.selected);
  else if (id === 'undo' && G.selected && G.movedFrom && !G.busy) {
    G.selected.x = G.movedFrom.x; G.selected.y = G.movedFrom.y; select(G.selected); log('Move undone.');
  }
  else if (id === 'danger') { G.danger = !G.danger; computeThreat(); }
  else if (id === 'help') G.help = !G.help;
  else if (id === 'mute') G.muted = !G.muted;
}
canvas.addEventListener('pointermove', ev => {
  const p = toLogical(ev); G.hover = tileFromPoint(p); G.pointer = p;
  if (G.hover) G.cursor = G.hover;
});
canvas.addEventListener('pointerdown', ev => {
  const p = toLogical(ev);
  const btn = G.buttons.find(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (btn) { if (!btn.disabled) pressButton(btn.id); return; }
  if (G.help) { G.help = false; return; }
  const t = tileFromPoint(p); if (t) clickTile(t.x, t.y);
});
addEventListener('keydown', ev => {
  const k = ev.key.toLowerCase();
  if (['arrowup','arrowdown','arrowleft','arrowright',' ','tab'].includes(k)) ev.preventDefault();
  if (k === 'h') { G.help = !G.help; return; }
  if (k === 'm') { G.muted = !G.muted; return; }
  if (G.screen === 'title' && (k === 'enter' || k === ' ')) { startCampaign(); return; }
  if (G.screen === 'clear' && k === 'enter') { pressButton('next'); return; }
  if (G.screen === 'over' && k === 'r') { heroes().length ? pressButton('again') : retryChapter(); return; }
  if (G.screen !== 'play') return;
  const move = { arrowup:[0,-1], w:[0,-1], arrowdown:[0,1], s:[0,1], arrowleft:[-1,0], a:[-1,0], arrowright:[1,0], d:[1,0] }[k];
  if (move) { G.cursor.x = clamp(G.cursor.x + move[0], 0, COLS - 1); G.cursor.y = clamp(G.cursor.y + move[1], 0, ROWS - 1); G.hover = { ...G.cursor }; }
  else if (k === 'enter' || k === ' ') clickTile(G.cursor.x, G.cursor.y);
  else if (k === 'tab') {
    const ready = heroes().filter(u => !u.acted);
    if (ready.length) select(ready[(ready.indexOf(G.selected) + 1) % ready.length]);
  }
  else if (k === 'e') endTurn();
  else if (k === 'escape') { if (G.help) G.help = false; else if (G.movedFrom) pressButton('undo'); else clearSelection(); }
  else if (k === 'u') pressButton('undo');
  else if (k === 'g') pressButton('danger');
  else if (k === 'r' && G.phase === 'player') retryChapter();
});

// -------------------------------------------------------------- drawing
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function text(str, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function hash(x, y, n) { let v = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0; v = (v ^ (v >> 13)) * 1274126177 >>> 0; return ((v ^ (v >> 16)) >>> 0) / 4294967296; }

function drawTile(x, y) {
  const px = BX + x * TILE, py = BY + y * TILE, t = tileAt(x, y);
  const base = { '.':(x + y) % 2 ? '#5d8a4c' : '#648f51', 'R':'#b59a68', 'F':'#466f3e', 'H':'#8a7a52',
                 'T':'#9a8f7a', 'W':'#2e6f9e', '#':'#5a5f6b' }[t];
  ctx.fillStyle = base; ctx.fillRect(px, py, TILE, TILE);
  // deterministic speckle so the field is not flat colour
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  for (let i = 0; i < 5; i++) ctx.fillRect(px + 6 + hash(x, y, i) * 54, py + 6 + hash(y, x, i + 9) * 54, 3, 2);
  ctx.strokeStyle = 'rgba(20,30,18,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(px + .5, py + .5, TILE - 1, TILE - 1);
  if (t === 'F') for (const [ox, oy, s] of [[18, 40, 15], [40, 30, 19], [30, 50, 13]]) {
    ctx.fillStyle = '#5a3d22'; ctx.fillRect(px + ox - 2, py + oy, 4, 10);
    ctx.fillStyle = '#2c5a2e'; ctx.beginPath();
    ctx.moveTo(px + ox, py + oy - s - 12); ctx.lineTo(px + ox - s * .62, py + oy + 2); ctx.lineTo(px + ox + s * .62, py + oy + 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(140,220,130,0.35)'; ctx.beginPath();
    ctx.moveTo(px + ox, py + oy - s - 12); ctx.lineTo(px + ox - s * .3, py + oy - 2); ctx.lineTo(px + ox + s * .1, py + oy - 2);
    ctx.closePath(); ctx.fill();
  }
  if (t === 'H') {
    ctx.fillStyle = '#a68f5e'; ctx.beginPath();
    ctx.moveTo(px + 8, py + 54); ctx.lineTo(px + 34, py + 16); ctx.lineTo(px + 60, py + 54); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c9b47e'; ctx.beginPath();
    ctx.moveTo(px + 34, py + 16); ctx.lineTo(px + 44, py + 32); ctx.lineTo(px + 34, py + 38); ctx.lineTo(px + 26, py + 30);
    ctx.closePath(); ctx.fill();
  }
  if (t === 'W') {
    ctx.strokeStyle = 'rgba(190,230,255,0.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 18, wob = Math.sin(G.time * 2 + x + i * 2) * 3;
      ctx.beginPath(); ctx.moveTo(px + 8 + wob, wy); ctx.quadraticCurveTo(px + 24 + wob, wy - 5, px + 40 + wob, wy);
      ctx.quadraticCurveTo(px + 52 + wob, wy + 4, px + 60, wy); ctx.stroke();
    }
  }
  if (t === 'R') { ctx.fillStyle = 'rgba(90,70,40,0.35)';
    for (let i = 0; i < 4; i++) ctx.beginPath(), ctx.arc(px + 12 + hash(x, y, i + 20) * 44, py + 12 + hash(y, x, i + 30) * 44, 3, 0, 7), ctx.fill(); }
  if (t === 'T') {
    ctx.fillStyle = '#b7ab90'; ctx.fillRect(px + 10, py + 18, 48, 38);
    ctx.fillStyle = '#8d8168'; for (let i = 0; i < 4; i++) ctx.fillRect(px + 10 + i * 13, py + 10, 9, 12);
    ctx.fillStyle = '#6e6350'; ctx.fillRect(px + 28, py + 34, 12, 22);
    ctx.fillStyle = '#e03a2f'; ctx.beginPath(); ctx.moveTo(px + 34, py + 2); ctx.lineTo(px + 48, py + 7); ctx.lineTo(px + 34, py + 12); ctx.fill();
    ctx.strokeStyle = '#4a4234'; ctx.beginPath(); ctx.moveTo(px + 34, py + 2); ctx.lineTo(px + 34, py + 18); ctx.stroke();
  }
  if (t === '#') {
    ctx.fillStyle = '#6d727e'; ctx.fillRect(px + 6, py + 10, 56, 48);
    ctx.fillStyle = '#7f8592'; ctx.fillRect(px + 6, py + 10, 56, 10);
    ctx.strokeStyle = 'rgba(30,32,40,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 6, py + 30); ctx.lineTo(px + 62, py + 30);
    ctx.moveTo(px + 6, py + 46); ctx.lineTo(px + 62, py + 46);
    ctx.moveTo(px + 24, py + 10); ctx.lineTo(px + 24, py + 30); ctx.moveTo(px + 44, py + 30); ctx.lineTo(px + 44, py + 58); ctx.stroke();
  }
}
function drawWeapon(kind, cx, cy, flip, color) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(flip, 1); ctx.lineCap = 'round';
  const steel = '#e8eef6', wood = '#7a5230';
  if (kind === 'sword' || kind === 'greatsword') {
    ctx.strokeStyle = steel; ctx.lineWidth = kind === 'greatsword' ? 5 : 4;
    ctx.beginPath(); ctx.moveTo(8, 8); ctx.lineTo(24, -16); ctx.stroke();
    ctx.strokeStyle = '#c9a13b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(4, 4); ctx.lineTo(14, 12); ctx.stroke();
  } else if (kind === 'lance') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-6, 16); ctx.lineTo(26, -18); ctx.stroke();
    ctx.fillStyle = steel; ctx.beginPath(); ctx.moveTo(26, -18); ctx.lineTo(20, -10); ctx.lineTo(30, -8); ctx.fill();
  } else if (kind === 'bow') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(12, 0, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#eee'; ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(12 + 17 * Math.cos(-1.25), 17 * Math.sin(-1.25)); ctx.lineTo(12 + 17 * Math.cos(1.25), 17 * Math.sin(1.25)); ctx.stroke();
  } else if (kind === 'crossbow') {
    ctx.strokeStyle = wood; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(20, -6); ctx.stroke();
    ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(8, -14); ctx.lineTo(24, 4); ctx.stroke();
  } else if (kind === 'staff' || kind === 'mace' || kind === 'club') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(6, 16); ctx.lineTo(18, -14); ctx.stroke();
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(19, -17, kind === 'club' ? 7 : 6, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(17, -19, 2, 0, 7); ctx.fill();
  } else if (kind === 'orb') {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(18, -8, 8, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,180,230,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(18, -8, 12, G.time * 2, G.time * 2 + 4); ctx.stroke();
  } else if (kind === 'axe') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(4, 14); ctx.lineTo(18, -12); ctx.stroke();
    ctx.fillStyle = steel; ctx.beginPath(); ctx.moveTo(18, -16); ctx.quadraticCurveTo(30, -8, 22, 2); ctx.lineTo(15, -4); ctx.fill();
  }
  ctx.restore();
}
function drawUnit(u) {
  const c = CLASSES[u.cls];
  const bob = (!u.acted && u.team === 'hero' && G.phase === 'player' && G.screen === 'play')
    ? Math.sin(G.time * 3.2 + u.id) * 2 : 0;
  const cx = BX + u.x * TILE + TILE / 2 + u.ox, cy = BY + u.y * TILE + TILE / 2 + 6 + u.oy + bob;
  const flip = u.team === 'hero' ? 1 : -1;
  // ground ring: team colour, gold when selected, grey once acted
  ctx.beginPath(); ctx.ellipse(cx, BY + u.y * TILE + 58, 24, 8, 0, 0, 7);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
  ctx.lineWidth = G.selected === u ? 3.5 : 2.5;
  ctx.strokeStyle = G.selected === u ? '#ffd94e' : u.acted ? 'rgba(200,205,215,0.55)'
    : u.team === 'hero' ? '#6fc3ff' : '#ff7a6b';
  ctx.stroke();
  if (G.selected === u) {
    ctx.strokeStyle = `rgba(255,217,78,${0.5 + Math.sin(G.time * 5) * 0.3})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, BY + u.y * TILE + 58, 29 + Math.sin(G.time * 5) * 2, 10, 0, 0, 7); ctx.stroke();
  }
  const dim = u.acted && G.screen === 'play';
  ctx.save(); if (dim) ctx.globalAlpha = 0.62;
  // cloak / body
  ctx.fillStyle = c.dark; ctx.beginPath();
  ctx.moveTo(cx - 15, cy + 20); ctx.quadraticCurveTo(cx - 17, cy - 8, cx - 8, cy - 16);
  ctx.lineTo(cx + 8, cy - 16); ctx.quadraticCurveTo(cx + 17, cy - 8, cx + 15, cy + 20);
  ctx.quadraticCurveTo(cx, cy + 25, cx - 15, cy + 20); ctx.fill();
  ctx.fillStyle = u.flash > 0 ? '#ffffff' : c.color; ctx.beginPath();
  ctx.moveTo(cx - 12, cy + 19); ctx.quadraticCurveTo(cx - 13, cy - 6, cx - 6, cy - 14);
  ctx.lineTo(cx + 6, cy - 14); ctx.quadraticCurveTo(cx + 13, cy - 6, cx + 12, cy + 19);
  ctx.quadraticCurveTo(cx, cy + 23, cx - 12, cy + 19); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(cx - 7, cy + 6, 14, 3);   // belt
  // head + helm / hood
  ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(cx, cy - 22, 10, 0, 7); ctx.fill();
  ctx.fillStyle = c.dark; ctx.beginPath(); ctx.arc(cx, cy - 25, 10.5, Math.PI, 0); ctx.fill();
  if (c.boss) { ctx.fillStyle = '#ffd94e';
    for (const dx of [-8, 0, 8]) { ctx.beginPath(); ctx.moveTo(cx + dx - 3, cy - 32); ctx.lineTo(cx + dx, cy - 42); ctx.lineTo(cx + dx + 3, cy - 32); ctx.fill(); } }
  ctx.fillStyle = '#26303c';
  ctx.beginPath(); ctx.arc(cx + flip * 3.5, cy - 21, 1.6, 0, 7); ctx.fill();
  drawWeapon(c.weapon, cx, cy - 4, flip, c.color);
  ctx.restore();
  // HP bar + number + level
  const bw = 46, bx = cx - bw / 2, by = BY + u.y * TILE + 2;
  ctx.fillStyle = 'rgba(10,14,20,0.78)'; rr(bx - 2, by - 2, bw + 4, 13, 4); ctx.fill();
  ctx.fillStyle = '#3a4353'; ctx.fillRect(bx, by, bw, 5);
  const frac = u.hp / u.maxHp;
  ctx.fillStyle = frac > 0.5 ? '#57d977' : frac > 0.25 ? '#f2c14e' : '#ff6b5e';
  ctx.fillRect(bx, by, bw * frac, 5);
  text(`${u.hp}`, cx, by + 13, 10, '#fff', 'center', 800);
  if (u.team === 'hero' && u.level > 1) text('★' + u.level, bx + bw + 8, by + 4, 10, '#ffd94e', 'left', 800);
  if (u.acted && G.screen === 'play') text('✓', cx + 22, cy - 26, 15, '#cfd8e6', 'center', 900);
}
function drawBoard() {
  ctx.save();
  if (G.shake > 0) ctx.translate((rng() - .5) * G.shake, (rng() - .5) * G.shake);
  ctx.fillStyle = '#141a12'; rr(BX - 10, BY - 10, COLS * TILE + 20, ROWS * TILE + 20, 14); ctx.fill();
  ctx.strokeStyle = '#3d4a35'; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(x, y);
  if (G.danger && G.screen === 'play') {
    ctx.fillStyle = 'rgba(224,58,47,0.30)';
    for (const k of G.threat) { const [x, y] = k.split(',').map(Number); ctx.fillRect(BX + x * TILE, BY + y * TILE, TILE, TILE); }
  }
  if (G.selected && G.phase === 'player') {
    for (const t of G.reach.values()) {
      if (t.x === G.selected.x && t.y === G.selected.y) continue;
      ctx.fillStyle = 'rgba(80,160,255,0.38)'; ctx.fillRect(BX + t.x * TILE + 2, BY + t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(160,210,255,0.8)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(BX + t.x * TILE + 2.5, BY + t.y * TILE + 2.5, TILE - 5, TILE - 5);
    }
    for (const t of G.targets) {
      const heal = t.team === 'hero';
      ctx.fillStyle = heal ? 'rgba(80,230,130,0.35)' : 'rgba(255,70,55,0.38)';
      ctx.fillRect(BX + t.x * TILE + 2, BY + t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = heal ? '#7dff9a' : '#ff8a70'; ctx.lineWidth = 2.5;
      const px = BX + t.x * TILE, py = BY + t.y * TILE, s = 13;
      ctx.beginPath();
      for (const [cx, cy, dx, dy] of [[px,py,1,1],[px+TILE,py,-1,1],[px,py+TILE,1,-1],[px+TILE,py+TILE,-1,-1]]) {
        ctx.moveTo(cx + dx * 3, cy + dy * s); ctx.lineTo(cx + dx * 3, cy + dy * 3); ctx.lineTo(cx + dx * s, cy + dy * 3);
      }
      ctx.stroke();
    }
  }
  const focus = G.hover || G.cursor;
  if (focus && G.screen === 'play') {
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 2.5;
    ctx.strokeRect(BX + focus.x * TILE + 1.5, BY + focus.y * TILE + 1.5, TILE - 3, TILE - 3);
  }
  for (const u of [...G.units].filter(u => u.alive).sort((a, b) => a.y - b.y)) drawUnit(u);
  // effects
  for (const e of G.effects) {
    const a = clamp(1 - e.t / e.life, 0, 1);
    if (e.kind === 'dot') { ctx.globalAlpha = a; ctx.fillStyle = e.color;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    if (e.kind === 'shot') { const p = clamp(e.t / e.life, 0, 1);
      const x = e.x1 + (e.x2 - e.x1) * p, y = e.y1 + (e.y2 - e.y1) * p - Math.sin(p * Math.PI) * 26;
      ctx.strokeStyle = e.color; ctx.lineWidth = 3; ctx.beginPath();
      ctx.moveTo(x - (e.x2 - e.x1) * 0.08, y - (e.y2 - e.y1) * 0.08 + 4); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill(); }
    if (e.kind === 'text') { ctx.globalAlpha = a;
      ctx.font = `900 ${e.big ? 24 : 18}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,12,18,0.85)';
      ctx.strokeText(e.text, e.x, e.y - e.t * 34); ctx.fillStyle = e.color;
      ctx.fillText(e.text, e.x, e.y - e.t * 34); ctx.globalAlpha = 1; }
  }
  ctx.restore();
}

function button(id, x, y, w, h, label, opts = {}) {
  const hover = G.pointer && G.pointer.x >= x && G.pointer.x <= x + w && G.pointer.y >= y && G.pointer.y <= y + h;
  ctx.fillStyle = opts.disabled ? '#2a303c' : hover ? (opts.hot || '#e8a33d') : (opts.color || '#33405a');
  rr(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = opts.disabled ? '#3a4353' : 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, opts.size || 16, opts.disabled ? '#7c8698' : '#fff', 'center', 800);
  G.buttons.push({ id, x, y, w, h, disabled:!!opts.disabled });
}
function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(22,28,40,0.92)'; rr(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = '#39465e'; ctx.lineWidth = 1.5; ctx.stroke();
}
function statRow(label, value, x, y, w) {
  text(label, x, y, 13, '#93a3ba'); text(String(value), x + w, y, 14, '#eef3fa', 'right', 800);
}
function drawHUD() {
  const L = LEVELS[G.level];
  text('EMBERFALL TACTICS', 32, 34, 26, '#ffd94e', 'left', 900);
  text(L.name, 32, 64, 16, '#cfe0f4');
  text(L.objective, 640, 34, 17, '#eef3fa', 'center', 700);
  const phase = G.screen === 'title' ? 'READY' : G.phase === 'player' ? 'YOUR TURN' : 'ENEMY PHASE';
  ctx.fillStyle = G.phase === 'player' ? '#2e7d4f' : '#a83226'; rr(520, 50, 240, 30, 15); ctx.fill();
  text(`${phase}   ·   ROUND ${G.round}`, 640, 66, 15, '#fff', 'center', 900);
  text(`Score ${G.score}`, 1248, 30, 17, '#ffd94e', 'right', 900);
  text(`Heroes ${heroes().length}   Foes ${foes().length}${G.hard ? '   HARD' : ''}`, 1248, 58, 15, '#cfe0f4', 'right');
  text('Tab hero · E end turn · G danger · H help · M ' + (G.muted ? 'unmute' : 'mute'), 1248, 80, 12, '#7c8698', 'right', 600);
}
function drawPanel() {
  const x = PANEL_X, w = PANEL_W;
  panel(x, BY, w, ROWS * TILE);
  // turn order strip: heroes act, then foes; acted units dim, current rings gold
  text('TURN ORDER', x + 18, BY + 22, 13, '#93a3ba', 'left', 900);
  const order = [...heroes(), ...foes()];
  order.forEach((u, i) => {
    const cx = x + 30 + i * 30, cy = BY + 52;
    ctx.globalAlpha = u.acted ? 0.35 : 1;
    ctx.fillStyle = CLASSES[u.cls].color; ctx.beginPath(); ctx.arc(cx, cy, 12, 0, 7); ctx.fill();
    ctx.strokeStyle = G.selected === u ? '#ffd94e' : u.team === 'hero' ? '#6fc3ff' : '#ff7a6b';
    ctx.lineWidth = G.selected === u ? 3 : 2; ctx.stroke();
    text(u.name[0], cx, cy + 1, 12, '#fff', 'center', 900); ctx.globalAlpha = 1;
  });
  text('heroes → foes', x + w - 18, BY + 22, 12, '#7c8698', 'right', 600);

  // unit card: selected hero wins, else whatever is hovered
  const focus = G.hover ? unitAt(G.hover.x, G.hover.y) : null;
  const u = G.selected || focus;
  panel(x + 14, BY + 78, w - 28, 142);
  if (u) {
    const c = CLASSES[u.cls];
    ctx.fillStyle = c.color; ctx.beginPath(); ctx.arc(x + 48, BY + 112, 20, 0, 7); ctx.fill();
    drawWeapon(c.weapon, x + 40, BY + 116, u.team === 'hero' ? 1 : -1, c.color);
    text(`${u.name}`, x + 80, BY + 102, 21, '#fff', 'left', 900);
    text(`${c.name}${u.team === 'hero' ? ' · Lv ' + u.level : ''} · ${u.team === 'hero' ? 'HERO' : 'FOE'}`, x + 80, BY + 126, 13, '#93a3ba');
    text(c.blurb, x + 32, BY + 150, 12.5, '#c9d6e8', 'left', 600);
    const bw = w - 64;
    ctx.fillStyle = '#3a4353'; rr(x + 32, BY + 164, bw, 12, 6); ctx.fill();
    ctx.fillStyle = u.hp / u.maxHp > .5 ? '#57d977' : u.hp / u.maxHp > .25 ? '#f2c14e' : '#ff6b5e';
    if (u.hp > 0) { rr(x + 32, BY + 164, Math.max(12, bw * u.hp / u.maxHp), 12, 6); ctx.fill(); }
    text(`HP ${u.hp}/${u.maxHp}`, x + w / 2, BY + 171, 12, '#0d1017', 'center', 900);
    statRow('ATK', u.atk, x + 32, BY + 196, 70); statRow('DEF', u.def, x + 130, BY + 196, 70);
    statRow('MOVE', u.move, x + 228, BY + 196, 70);
    statRow('RANGE', u.range[0] === u.range[1] ? u.range[0] : u.range.join('–'), x + 32, BY + 214, 70);
    if (u.team === 'hero') statRow('XP', u.xp + '/100', x + 130, BY + 214, 70);
    statRow('ON', TERRAIN[tileAt(u.x, u.y)].name, x + 228, BY + 214, 84);
  } else {
    text('Select a hero', x + 32, BY + 112, 20, '#fff', 'left', 900);
    text('Blue tiles: where they can move.', x + 32, BY + 142, 14, '#c9d6e8', 'left', 600);
    text('Red tiles: foes they can strike.', x + 32, BY + 166, 14, '#c9d6e8', 'left', 600);
    text('Green tiles: allies Noor can heal.', x + 32, BY + 190, 14, '#c9d6e8', 'left', 600);
  }

  // forecast / terrain card
  panel(x + 14, BY + 232, w - 28, 104);
  const sel = G.selected;
  const target = sel && focus && G.targets.includes(focus) ? focus : null;
  if (sel && target && target.team !== sel.team) {
    const f = forecast(sel, target);
    text('COMBAT FORECAST', x + 32, BY + 252, 13, '#ffd94e', 'left', 900);
    text(`${sel.name} → ${target.name}`, x + 32, BY + 276, 16, '#fff', 'left', 800);
    statRow('Damage', f.dmg + (f.dmg >= target.hp ? '  KILL!' : ''), x + 32, BY + 300, 150);
    statRow('Hit / Crit', `${f.hit}% / ${f.crit}%`, x + 200, BY + 300, 140);
    text(f.counter ? `Counter: ${f.counter.dmg} dmg at ${f.counter.hit}%` : 'No counterattack — safe strike!',
      x + 32, BY + 322, 13.5, f.counter ? '#ffb37a' : '#7dff9a', 'left', 700);
  } else if (sel && target) {
    text('HEAL', x + 32, BY + 252, 13, '#7dff9a', 'left', 900);
    text(`${sel.name} → ${target.name}: +${Math.min(target.maxHp - target.hp, CLASSES[sel.cls].heal + sel.level)} HP`,
      x + 32, BY + 282, 16, '#fff', 'left', 800);
    text('Click the green tile to mend them.', x + 32, BY + 310, 13.5, '#c9d6e8', 'left', 600);
  } else {
    const t = G.hover ? TERRAIN[tileAt(G.hover.x, G.hover.y)] : TERRAIN['.'];
    text('TERRAIN', x + 32, BY + 252, 13, '#93a3ba', 'left', 900);
    text(G.hover ? t.name : 'Hover a tile', x + 32, BY + 278, 18, '#fff', 'left', 800);
    text(G.hover ? t.note : 'Forest and forts save lives.', x + 32, BY + 304, 13.5, '#c9d6e8', 'left', 600);
    if (G.danger) text('Red wash = tiles foes can strike next turn.', x + 32, BY + 324, 12.5, '#ff9a8a', 'left', 700);
  }

  // battle log
  text('BATTLE LOG', x + 18, BY + 356, 13, '#93a3ba', 'left', 900);
  G.log.slice(0, 4).forEach((line, i) =>
    text(line.length > 52 ? line.slice(0, 51) + '…' : line, x + 18, BY + 378 + i * 20, 13,
      i === 0 ? '#eef3fa' : '#93a3ba', 'left', i === 0 ? 700 : 600));

  // action buttons
  const canAct = G.screen === 'play' && G.phase === 'player' && !G.busy;
  button('end', x + 14, BY + 462, w - 28, 44, 'END TURN  (E)', { color:'#2e7d4f', hot:'#3da368', disabled:!canAct, size:18 });
  button('wait', x + 14, BY + 514, (w - 40) / 2, 34, 'WAIT', { disabled:!(canAct && G.selected) });
  button('undo', x + 26 + (w - 40) / 2, BY + 514, (w - 40) / 2, 34, 'UNDO MOVE (U)',
    { disabled:!(canAct && G.selected && G.movedFrom) });
}
function overlayPanel(w, h) {
  ctx.fillStyle = 'rgba(8,11,17,0.72)'; ctx.fillRect(0, 0, W, H);
  panel((W - w) / 2, (H - h) / 2, w, h);
  return { x:(W - w) / 2, y:(H - h) / 2 };
}
function drawTitle() {
  const { x, y } = overlayPanel(760, 520);
  text('EMBERFALL', W / 2, y + 78, 64, '#ffd94e', 'center', 900);
  text('T A C T I C S', W / 2, y + 128, 30, '#ff9a5e', 'center', 900);
  text('Five heroes. Three maps. One throne of embers.', W / 2, y + 168, 18, '#cfe0f4', 'center', 600);
  const party = [['knight','Bram'],['lancer','Kael'],['archer','Sella'],['mage','Mira'],['cleric','Noor']];
  party.forEach(([cls, name], i) => {
    const cx = W / 2 - 220 + i * 110, cy = y + 238;
    ctx.fillStyle = CLASSES[cls].color; ctx.beginPath(); ctx.arc(cx, cy, 30, 0, 7); ctx.fill();
    ctx.strokeStyle = '#6fc3ff'; ctx.lineWidth = 2.5; ctx.stroke();
    drawWeapon(CLASSES[cls].weapon, cx - 10, cy + 6, 1, CLASSES[cls].color);
    text(name, cx, cy + 52, 15, '#fff', 'center', 800);
    text(CLASSES[cls].name, cx, cy + 72, 12, '#93a3ba', 'center', 600);
  });
  text('Move on blue tiles · strike red · heal green · terrain saves lives', W / 2, y + 348, 15, '#c9d6e8', 'center', 600);
  button('start', W / 2 - 150, y + 376, 300, 56, '▶  START CAMPAIGN', { color:'#b3541e', hot:'#d96c26', size:20 });
  button('hard', W / 2 - 150, y + 444, 146, 40, G.hard ? 'HARD ✓' : 'NORMAL', { size:15 });
  button('help', W / 2 + 4, y + 444, 146, 40, 'HOW TO PLAY', { size:15 });
  void x;
}
function drawHelp() {
  const { x, y } = overlayPanel(820, 560);
  text('HOW TO PLAY', W / 2, y + 48, 32, '#ffd94e', 'center', 900);
  const lines = [
    ['Goal', 'Rout the foes on each map. Clear all three chapters; in the last, break the Ember Warden.'],
    ['Your turn', 'Click a hero (or Tab). Blue tiles are moves, red foes can be struck, green allies healed.'],
    ['After moving', 'Pick a target, WAIT, or UNDO the move. Clicking a foe in range attacks without moving.'],
    ['Counters', 'A defender who survives strikes back if you are inside their range. Archers cannot counter adjacent foes — exploit that.'],
    ['Terrain', 'Forest +2 DEF & avoid · Hill +1 ATK · Fort +3 DEF and heals 3 · River and walls block. Roads are exposed.'],
    ['Heroes', 'Bram holds the line · Kael charges (+3 after 4+ tiles) · Sella shoots 2–3 · Mira splashes · Noor heals. Kills earn XP and levels.'],
    ['Danger', 'Press G to wash every tile the foes can strike next turn in red. Plan around it.'],
    ['Keys', 'Arrows/WASD cursor · Enter/Space confirm · Tab next hero · E end turn · U undo · R retry chapter · M mute'],
  ];
  lines.forEach(([head, body], i) => {
    text(head, x + 44, y + 102 + i * 52, 16, '#ffd94e', 'left', 900);
    // simple two-line wrap
    const words = body.split(' '); let line = '', row = 0;
    for (const word of words) {
      if ((line + word).length > 62) { text(line, x + 170, y + 94 + i * 52 + row * 20, 14.5, '#e6eef8', 'left', 600); line = ''; row++; }
      line += word + ' ';
    }
    text(line, x + 170, y + 94 + i * 52 + row * 20, 14.5, '#e6eef8', 'left', 600);
  });
  button('help', W / 2 - 90, y + 496, 180, 42, 'CLOSE (H)', { color:'#2e7d4f', hot:'#3da368' });
}
function drawEnd() {
  const won = heroes().length > 0 && foes().length === 0;
  const { y } = overlayPanel(680, 440);
  text(G.screen === 'clear' ? 'CHAPTER CLEAR!' : won ? 'VICTORY!' : 'DEFEAT', W / 2, y + 76, 52,
    won || G.screen === 'clear' ? '#ffd94e' : '#ff7a6b', 'center', 900);
  text(G.screen === 'clear' ? 'Wounds are bound. The road leads onward.'
    : won ? 'The Ember Warden falls. Dawn returns to the valley.'
    : 'Your heroes have fallen — but embers can be rekindled.', W / 2, y + 122, 17, '#cfe0f4', 'center', 600);
  const rank = G.score >= 3200 ? 'S' : G.score >= 2400 ? 'A' : G.score >= 1500 ? 'B' : 'C';
  const rows = [['Score', G.score], ['Foes defeated', G.kills], ['Heroes fallen', G.losses],
    ['Rounds (this chapter)', G.round], ...(won && G.screen === 'over' ? [['Campaign rank', rank]] : [])];
  rows.forEach(([label, value], i) => {
    text(label, W / 2 - 190, y + 176 + i * 36, 17, '#93a3ba');
    text(String(value), W / 2 + 190, y + 176 + i * 36, 19, '#fff', 'right', 900);
  });
  if (G.screen === 'clear') button('next', W / 2 - 150, y + 356, 300, 54, 'NEXT CHAPTER ▶', { color:'#2e7d4f', hot:'#3da368', size:19 });
  else if (won) button('again', W / 2 - 150, y + 356, 300, 54, 'PLAY AGAIN', { color:'#b3541e', hot:'#d96c26', size:19 });
  else {
    button('retry', W / 2 - 310, y + 356, 300, 54, 'RETRY CHAPTER (R)', { color:'#2e7d4f', hot:'#3da368', size:18 });
    button('again', W / 2 + 10, y + 356, 300, 54, 'TITLE SCREEN', { size:18 });
  }
}
function drawBanner() {
  if (!G.banner) return;
  const t = SHOT ? 0.45 : G.banner.t;
  const a = clamp(Math.min(t * 3, (1.7 - t) * 2.5), 0, 1);
  if (a <= 0) return;
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(10,13,20,0.82)'; rr(W / 2 - 330, 268, 660, 104, 18); ctx.fill();
  ctx.strokeStyle = '#ffd94e'; ctx.lineWidth = 2; ctx.stroke();
  text(G.banner.text, W / 2, 306, 42, '#ffd94e', 'center', 900);
  if (G.banner.sub) text(G.banner.sub, W / 2, 344, 17, '#e6eef8', 'center', 600);
  ctx.globalAlpha = 1;
}
function draw() {
  G.buttons = [];
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#171e2c'); grad.addColorStop(1, '#0d1017');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // ember motes drifting up
  for (let i = 0; i < 36; i++) {
    const ex = hash(i, 7, 1) * W, ey = H - ((hash(i, 7, 2) * H + G.time * (8 + hash(i, 7, 3) * 14)) % H);
    ctx.fillStyle = `rgba(255,${140 + hash(i, 7, 4) * 80},60,${0.12 + hash(i, 7, 5) * 0.25})`;
    ctx.beginPath(); ctx.arc(ex + Math.sin(G.time + i) * 8, ey, 1.6, 0, 7); ctx.fill();
  }
  drawHUD(); drawBoard(); drawPanel();
  if (G.screen === 'title') drawTitle();
  if (G.screen === 'clear' || G.screen === 'over') drawEnd();
  drawBanner();
  if (G.help) drawHelp();
}

// -------------------------------------------------------- screenshot scenes
// ?shot=start|play|battle|end stages a real state of the real rules, so the
// screenshots are renders of this code, not mock-ups.
function stageShot(name) {
  if (name === 'play') {
    loadLevel(0, false); G.screen = 'play'; G.round = 2;
    const bram = heroes()[0]; bram.x = 5; bram.y = 4;
    const kael = heroes()[1]; kael.x = 7; kael.y = 4;
    heroes()[2].x = 4; heroes()[2].y = 5; heroes()[3].x = 6; heroes()[3].y = 6; heroes()[4].x = 5; heroes()[4].y = 6;
    foes()[0].x = 5; foes()[0].y = 3; foes()[0].hp = 15;
    G.log = ['Bram hit Raider for 9.', 'Sella hit Hexer for 7.', 'Rout every raider on the road.'];
    select(bram); G.hover = { x:5, y:3 }; G.cursor = { x:5, y:3 }; computeThreat();
  } else if (name === 'battle') {
    loadLevel(1, false); G.screen = 'play'; G.round = 3; G.danger = true; G.score = 750; G.kills = 5;
    // Everyone stands on legal ground: heroes hold the bridge (row 4) and the
    // south bank, foes press the north bank. Mira is about to splash the raider.
    const pos = [[5,4],[8,4],[3,5],[6,4],[4,6]];
    heroes().forEach((u, i) => { u.x = pos[i][0]; u.y = pos[i][1]; });
    heroes()[0].hp = 19; heroes()[2].acted = true; heroes()[4].acted = true;
    heroes()[3].level = 2; heroes()[3].xp = 40;
    const fp = [[5,3],[4,3],[9,2],[8,3],[7,4],[2,3]];
    foes().forEach((u, i) => { u.x = fp[i][0]; u.y = fp[i][1]; });
    foes()[0].hp = 13; foes()[1].hp = 21;
    G.log = ['The brute holds the north bank.', 'Mira hit Raider for 11 (splash 4).', 'Noor healed Bram for 13.'];
    select(heroes()[3]); G.hover = { x:5, y:3 }; G.cursor = { x:5, y:3 };
    floater(5, 3, '-11', '#ff6b5e', true); floater(4, 6, '+13', '#7dff9a');
    G.effects.push({ kind:'shot', x1:BX + 6 * TILE + 34, y1:BY + 4 * TILE + 30,
      x2:BX + 5 * TILE + 34, y2:BY + 3 * TILE + 30, t:0.18, life:0.3, color:'#ffe08a' });
    computeThreat();
  } else if (name === 'end') {
    loadLevel(2, false); G.screen = 'over'; G.round = 7; G.score = 3480; G.kills = 21; G.losses = 0;
    heroes().forEach((u, i) => { u.level = 3; u.x = 4 + i; u.y = 5; });
    for (const f of foes()) f.alive = false;
    G.log = ['Ember Warden is defeated!', 'Mira reached level 3!'];
  } else {
    loadLevel(0, false); G.screen = 'title';
  }
}

// ------------------------------------------------------------------ loop
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
  const scale = Math.min(innerWidth / W, innerHeight / H) * dpr;
  ctx.setTransform(scale, 0, 0, scale, (canvas.width - W * scale) / 2, (canvas.height - H * scale) / 2);
}
addEventListener('resize', resize); resize();
loadLevel(0, false);
if (SHOT) { stageShot(SHOT); G.time = 1.2; draw(); draw(); window.__shotReady = true; }
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!SHOT) {
    G.time += dt; G.shake = Math.max(0, G.shake - dt * 22);
    if (G.banner) { G.banner.t += dt; if (G.banner.t > 1.8) G.banner = null; }
    for (const u of G.units) u.flash = Math.max(0, u.flash - dt);
    for (const e of G.effects) {
      e.t += dt;
      if (e.kind === 'dot') { e.x += e.vx * dt; e.y += e.vy * dt; e.vy += 260 * dt; }
    }
    G.effects = G.effects.filter(e => e.t < e.life);
    draw();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__emberfall = G;   // handy for play-testing and automated checks
announce('Emberfall Tactics. Press Enter or click Start Campaign.');
