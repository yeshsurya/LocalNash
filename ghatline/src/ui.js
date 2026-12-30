import { BIKES, BIKE_IDS, LEVELS, PRIZES, raceLength } from './config.js';
import { TRACKS, TRACK_IDS } from './tracks.js';

const $ = (s) => document.querySelector(s);
const rs = (n) => `₹${Math.abs(n).toLocaleString('en-IN')}`;
const shot = (id) => `${import.meta.env.BASE_URL}assets/thumbs/${id}.webp`;
const km = (m) => `${(m / 1000).toFixed(1)} km`;
const ord = (n) => `${n}${n > 3 && n < 21 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;

export class UI {
  constructor(game) {
    this.g = game; this.tab = 'career'; this.toastT = 0; this.cache = {};
    document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { game.sound.init(); game.sound.play('ui'); this.open(b.dataset.tab); }));
    $('#btn-pause').onclick = () => game.pause(); $('#btn-resume').onclick = () => game.resume(); $('#btn-restart').onclick = () => game.restart(); $('#btn-quit').onclick = () => game.quit();
  }
  screen(id) { for (const s of ['load', 'menu', 'pause', 'result']) $(`#scr-${s}`).hidden = s !== id; $('#hud').hidden = !!id && id !== 'pause'; $('#touch').hidden = !!id || !this.g.input.touch; $('#scr-load').classList.toggle('over', this.booted); if (id === 'pause') $('#pause-options').replaceChildren(this.options()); }
  progress(k, text) { $('#load').style.transform = `scaleX(${k})`; if (text) $('#load-text').textContent = text; }

  open(tab = this.tab) {
    this.tab = tab; const d = this.g.career.data, body = $('#tab-body'); document.querySelectorAll('[data-tab]').forEach((b) => { b.classList.toggle('on', b.dataset.tab === tab); b.setAttribute('aria-selected', b.dataset.tab === tab); });
    $('#wallet').innerHTML = `${rs(d.money)}<small>${BIKES[d.bike].name}</small>`; this.g.showBike(d.bike); body.replaceChildren(); this.screen('menu');
    const add = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); body.append(...t.content.childNodes); };
    const cards = (extra, start) => { add(`<div class="cards">${TRACK_IDS.map((id) => `<button class="card" data-id="${id}"><div class="shot" style="background-image:url(${shot(id)})">${extra(id).tick || ''}</div><div><h3>${TRACKS[id].name}</h3><p>${TRACKS[id].blurb}</p>${extra(id).best || ''}</div></button>`).join('')}</div>`); body.querySelectorAll('.card').forEach((c) => (c.onclick = () => start(c.dataset.id))); };
    if (tab === 'career') {
      const left = TRACK_IDS.length - d.qualified.length;
      add(`<h2>Level ${d.level} of ${LEVELS}</h2><p>${d.won ? 'You are the champion. Ride on for fun, or start over in Options. ' : ''}Finish in the top 3 on ${left === 5 ? 'all five roads' : `${left} more ${left === 1 ? 'road' : 'roads'}`} to move up. Races are ${km(raceLength(d.level))}, and first place pays ${rs(PRIZES[0] * d.level)}.</p>`);
      cards((id) => ({ tick: d.qualified.includes(id) ? '<span class="tick">Qualified</span>' : '' }), (id) => this.g.start('career', id));
    } else if (tab === 'endless') {
      add('<h2>Endless</h2><p>Ride until you are wrecked or caught. Traffic, rivals and police build up every 3 km. Overtakes, near misses and knockouts add to your score.</p>');
      cards((id) => ({ best: d.best.endless[id] ? `<p class="best">Best ${d.best.endless[id].score.toLocaleString('en-IN')} · ${km(d.best.endless[id].distance)}</p>` : '' }), (id) => this.g.start('endless', id));
    } else if (tab === 'daily') {
      const t = this.g.daily(), b = d.best.daily[t.key];
      add(`<h2>Daily run: ${TRACKS[t.track].name}</h2><p>The same road, traffic and rivals for everyone today, all on the ${BIKES.toofan.name}. It works like Endless. ${b ? `Your best today is ${b.score.toLocaleString('en-IN')} over ${km(b.distance)}.` : 'You have not ridden today.'}</p><div class="row"><button class="go">Ride today's road</button></div>`);
      body.querySelector('.go').onclick = () => this.g.start('daily', t.track);
    } else if (tab === 'garage') {
      add(`<h2>Garage</h2><div class="cards four">${BIKE_IDS.map((id) => { const b = BIKES[id], own = d.owned.includes(id), bar = (n, v) => `<span>${n}<span class="bar"><i style="width:${v}%"></i></span></span>`; return `<button class="card ${d.bike === id ? 'on' : ''}" data-id="${id}" ${!own && d.money < b.price ? 'data-poor' : ''}><div class="shot" style="background-image:url(${shot(id)})">${d.bike === id ? '<span class="tick">Riding</span>' : ''}</div><div><h3>${b.name}</h3><p>${b.blurb}</p><div class="specs">${bar(`${b.top} km/h`, (b.top / 230) * 100)}${bar(`${b.t100.toFixed(1)} s`, (3.2 / b.t100) * 100)}</div><p class="best">${own ? (d.bike === id ? 'Your bike' : 'Owned. Tap to ride') : d.money >= b.price ? `Buy for ${rs(b.price)}` : `${rs(b.price)}, ${rs(b.price - d.money)} short`}</p></div></button>`; }).join('')}</div>`);
      body.querySelectorAll('.card').forEach((c) => { c.onmouseenter = () => this.g.showBike(c.dataset.id); c.onclick = () => { if (this.g.career.buy(c.dataset.id)) this.g.sound.play('grab'); this.open('garage'); if (c.dataset.poor !== undefined) this.g.showBike(c.dataset.id); }; });
    } else {
      body.append(this.options()); const k = document.createElement('div'); k.className = 'opts';
      k.innerHTML = '<div class="keys"><b>W S A D or arrows</b><span>Throttle, brake and steer</span><b>J</b><span>Punch, or swing your weapon</span><b>K</b><span>Kick a rider away, ideally into traffic</span><b>L</b><span>Grab a weapon just as it is swung at you</span><b>Esc</b><span>Pause</span><b>Gamepad</b><span>Triggers, left stick, X punch, B kick, Y grab</span></div><div class="row"><button id="wipe">Start career over</button></div>';
      body.append(k); const w = k.querySelector('#wipe'); w.onclick = () => { if (w.dataset.sure) { this.g.career.reset(); this.open('career'); } else { w.dataset.sure = 1; w.textContent = 'Erase money, bikes and level?'; } };
    }
  }
  options() {
    const o = this.g.opts, s = this.g.sound, d = document.createElement('div'); d.className = 'opts';
    d.innerHTML = `<label>Effects volume<input type="range" min="0" max="1" step=".05" value="${s.vol.sfx}" data-v="sfx"></label><label>Music volume<input type="range" min="0" max="1" step=".05" value="${s.vol.music}" data-v="music"></label><label>Camera shake and roll<input type="checkbox" ${o.shake ? 'checked' : ''} data-o="shake"></label><label>Graphics<select data-o="quality"><option value="auto">Automatic</option><option value="high">High</option><option value="low">Low</option></select></label>`;
    d.querySelector('select').value = o.quality; d.querySelectorAll('[data-v]').forEach((i) => (i.oninput = () => s.set(i.dataset.v, +i.value))); d.querySelectorAll('[data-o]').forEach((i) => (i.onchange = () => this.g.setOpt(i.dataset.o, i.type === 'checkbox' ? i.checked : i.value))); return d;
  }

  result(over, settled, race, rec) {
    const p = $('#result'), t = `${Math.floor(over.time / 60)}:${String(Math.floor(over.time % 60)).padStart(2, '0')}`; let h, rows = [], note = '', bad = false;
    if (settled) {
      h = over.result === 'finished' ? `You finished ${ord(over.place)}` : over.result === 'busted' ? 'Busted' : 'Bike wrecked'; rows = [['Time', t], ['Knockouts', over.kos], ['Near misses', over.near], ...settled.lines.map(([n, v]) => [n, `${v < 0 ? '-' : '+'}${rs(v)}`, v < 0]), ['Balance', rs(this.g.career.data.money)]];
      if (settled.champion) note = 'You won level 5 on every road. You are the Ghatline champion!'; else if (settled.levelUp) note = `All five roads qualified. Welcome to level ${this.g.career.data.level}.`; else if (settled.broke) { note = 'You could not pay, so your bike was sold. You are back on the Bijli 150 with ₹3,000, and must qualify on this level\'s roads again.'; bad = true; } else if (settled.qualified) note = `Qualified on ${race.track.name}.`; else if (over.result === 'finished') { note = 'You need a top 3 finish to qualify here.'; bad = true; }
    } else { h = over.result === 'busted' ? 'Busted' : 'Bike wrecked'; rows = [['Score', over.score.toLocaleString('en-IN')], ['Distance', km(over.distance)], ['Riders passed', over.passed], ['Knockouts', over.kos], ['Near misses', over.near], ['Time', t]]; if (rec) note = 'New best.'; }
    p.innerHTML = `<h2>${h}</h2>${note ? `<p class="note ${bad ? 'bad' : ''}">${note}</p>` : ''}<table>${rows.map(([a, b, n]) => `<tr><td>${a}</td><td class="${n ? 'neg' : ''}">${b}</td></tr>`).join('')}</table><div class="row"><button class="go">${settled ? 'Continue' : 'Ride again'}</button><button>${settled ? 'Race again' : 'Menu'}</button></div>`;
    const [a, b] = p.querySelectorAll('.row button'); a.onclick = () => (settled ? this.g.quit() : this.g.restart()); b.onclick = () => (settled ? this.g.restart() : this.g.quit()); this.screen('result');
  }

  toast(t, s = 1.5) { $('#toast').textContent = t; $('#toast').classList.add('on'); this.toastT = s; }
  _set(id, prop, v) { const k = id + prop; if (this.cache[k] === v) return; this.cache[k] = v; const e = $(id); if (prop === 'text') e.textContent = v; else if (prop === 'hidden') e.hidden = v; else if (prop === 'low') e.classList.toggle('low', v); else e.style[prop] = v; }
  hud(race, dt, rpm) {
    const p = race.player, S = this._set.bind(this), pos = race.position, n = race.riders.length;
    if (race.endless) { S('#place-label', 'text', 'Passed'); S('#place-val', 'text', race.passed); S('#place-of', 'text', 'riders'); } else { S('#place-label', 'text', 'Place'); S('#place-val', 'text', pos); S('#place-of', 'text', `of ${n}`); }
    S('#speed', 'text', Math.round(p.v * 3.6)); $('#rpm').style.setProperty('--r', `${100 - Math.min(100, rpm * 100)}%`);
    S('#hp', 'width', `${Math.round((p.hp / p.maxHp) * 100)}%`); S('#hp', 'low', p.hp < 35); S('#cond', 'width', `${Math.round(p.cond)}%`); S('#cond', 'low', p.cond < 35); S('#weapon', 'hidden', !p.weapon); if (p.weapon) S('#weapon', 'text', p.weapon === 'lathi' ? 'Lathi' : 'Chain');
    if (race.endless) { S('#route', 'hidden', true); S('#route-text', 'text', `${Math.floor(race.score + p.s).toLocaleString('en-IN')} points · ${km(p.s)}`); } else { const k = Math.min(1, p.s / race.length); S('#route', 'hidden', false); S('#route-fill', 'transform', `scaleX(${k.toFixed(3)})`); S('#route-dot', 'left', `${(k * 100).toFixed(1)}%`); S('#route-text', 'text', `${km(Math.max(0, race.length - p.s))} to go`); }
    let foe = null, fd = 15; for (const r of race._all()) if (r !== p && !r.gone && r.state === 'ride') { const d = Math.hypot(r.s - p.s, r.d - p.d); if (d < fd) { fd = d; foe = r; } }
    S('#foe', 'hidden', !foe); if (foe) { S('#foe-name', 'text', foe.name + (foe.weapon ? ` · ${foe.weapon === 'lathi' ? 'Lathi' : 'Chain'}` : '')); S('#foe-hp', 'width', `${Math.round((foe.hp / foe.maxHp) * 100)}%`); }
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) $('#toast').classList.remove('on');
    S('#count', 'text', race.countdown > 0 ? Math.ceil(race.countdown) : race.time < 0.8 ? 'Go' : '');
  }
}
