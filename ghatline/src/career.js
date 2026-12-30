import { BIKES, FINE, LEVELS, PRIZES, START_MONEY } from './config.js';
import { TRACK_IDS } from './tracks.js';

const KEY = 'ghatline_v1';
const fresh = () => ({ money: START_MONEY, level: 1, bike: 'bijli', owned: ['bijli'], qualified: [], grudges: {}, races: 0, won: false, best: { endless: {}, daily: {} } });

export class Career {
  constructor(store = globalThis.localStorage) {
    this.store = store; this.data = fresh();
    try { const d = JSON.parse(store?.getItem(KEY)); if (d && BIKES[d.bike]) this.data = { ...fresh(), ...d }; } catch { /* start fresh */ }
  }
  save() { try { this.store?.setItem(KEY, JSON.stringify(this.data)); } catch { /* storage may be blocked */ } }
  reset() { const best = this.data.best; this.data = { ...fresh(), best }; this.save(); }

  buy(id) {
    const d = this.data;
    if (d.owned.includes(id)) { d.bike = id; this.save(); return true; }
    if (d.money < BIKES[id].price) return false;
    d.money -= BIKES[id].price; d.owned.push(id); d.bike = id; this.save();
    return true;
  }

  // Apply a finished career race and describe what happened
  settle(over, trackId, race) {
    const d = this.data, lv = d.level, out = { money: 0, lines: [], qualified: false, levelUp: false, champion: false, broke: false };
    d.races++;
    if (race) for (const r of race.riders) if (!r.player) d.grudges[r.name] = Math.max(0, (r.grudge || 0) - 1);
    if (over.result === 'finished') {
      const prize = (PRIZES[over.place - 1] || 0) * lv;
      if (prize) { d.money += prize; out.money += prize; out.lines.push(['Prize money', prize]); }
      if (over.place <= 3) { out.qualified = true; if (!d.qualified.includes(trackId)) d.qualified.push(trackId); }
    } else {
      const bill = over.result === 'busted' ? FINE * lv : BIKES[d.bike].repair;
      out.lines.push([over.result === 'busted' ? 'Police fine' : 'Repair bill', -bill]);
      if (d.money >= bill) { d.money -= bill; out.money -= bill; }
      else {
        // Bike sold, back to the starter bike, and this level's qualifications are lost
        out.broke = true; d.money = START_MONEY; d.bike = 'bijli'; d.owned = ['bijli']; d.qualified = [];
      }
    }
    if (d.qualified.length === TRACK_IDS.length) {
      d.qualified = [];
      if (d.level >= LEVELS) { d.won = true; out.champion = true; } else { d.level++; out.levelUp = true; }
    }
    this.save();
    return out;
  }
  record(mode, key, score, distance) {
    const b = this.data.best[mode], old = b[key];
    const better = !old || score > old.score;
    if (better) b[key] = { score, distance: Math.round(distance) };
    if (mode === 'daily') for (const k of Object.keys(b).sort().slice(0, -14)) delete b[k];
    this.save();
    return better;
  }
}
