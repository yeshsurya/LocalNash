// Tuning numbers from the design spec. Speeds are m/s inside the game, km/h where noted.
export const KMH = 1 / 3.6;
export const STEP = 1 / 60;

export const BIKES = {
  bijli: { name: 'Bijli 150', price: 0, top: 150, t100: 7.0, repair: 800, blurb: 'Light, honest, always starts.', lean: 0.22 },
  toofan: { name: 'Toofan 350', price: 12000, top: 175, t100: 5.5, repair: 1200, blurb: 'Old-school thump and chrome.', lean: 0.12 },
  garuda: { name: 'Garuda 600', price: 28000, top: 200, t100: 4.2, repair: 2800, blurb: 'Four cylinders, wide bars.', lean: 0.42 },
  vajra: { name: 'Vajra 1000', price: 60000, top: 230, t100: 3.2, repair: 6000, blurb: 'Brakes strongly advised.', lean: 0.72 },
};
export const BIKE_IDS = Object.keys(BIKES);

export const ATTACKS = {
  punch: { damage: 10, reach: 1.3, cooldown: 0.45, windup: 0.14 },
  kick: { damage: 6, reach: 1.5, cooldown: 0.8, windup: 0.16, shove: 1.5 },
  lathi: { damage: 20, reach: 1.8, cooldown: 0.7, windup: 0.32 },
  chain: { damage: 26, reach: 2.0, cooldown: 1.0, windup: 0.36, slow: 15 * KMH },
};
export const COMBAT = { along: 1.5, speedGap: 40 * KMH, grabWindow: 0.2, regenDelay: 4, regen: 3, health: 100 };

export const HANDLING = {
  lateral: 9, topSpeedLoss: 0.4, maxLean: 0.785, response: 6.5, brake: 9.5, coast: 1.1,
  push: 0.35, wetGrip: 0.8, shoulderCap: 0.6, launchSpeed: 140 * KMH, landingLean: 0.436,
};

export const CRASH = { wobbleSpeed: 40 * KMH, wobbleDamage: 5, vehicle: 20, object: 15 };

export const VEHICLES = {
  hatch: { len: 3.7, wid: 1.66, h: 1.5, v: [55, 80], w: 4 },
  suv: { len: 4.5, wid: 1.84, h: 1.85, v: [55, 80], w: 3 },
  auto: { len: 2.6, wid: 1.3, h: 1.8, v: [35, 50], w: 4 },
  bus: { len: 10.4, wid: 2.45, h: 3.4, v: [45, 65], w: 1.4, big: true },
  truck: { len: 7.5, wid: 2.4, h: 3.4, v: [40, 60], w: 2.2, big: true },
  tractor: { len: 6.7, wid: 1.9, h: 2.4, v: [30, 38], w: 0.8, big: true },
};

export const PRIZES = [5000, 3500, 2500, 1000, 1000, 1000];
export const FINE = 1500;
export const START_MONEY = 3000;
export const LEVELS = 5;
export const raceLength = (level) => 6000 + level * 1000;
export const trafficPerKm = (level) => 4 + level * 2;
export const policeCount = (level) => (level >= 4 ? 2 : level >= 2 ? 1 : 0);
export const rivalTop = (level) => [0, 147, 163, 181, 201, 222][level];
export const armedRivals = (level) => 2 + level;

export const RIVALS = [
  { name: 'Bulbul', pace: 0.96, aggression: 0.35, grip: 0.9, color: 0x1f6f8b, helmet: 0xe8c547 },
  { name: 'Tashi', pace: 0.99, aggression: 0.2, grip: 0.95, color: 0xb23a2e, helmet: 0xf1f1ec },
  { name: 'Mirchi', pace: 0.94, aggression: 0.9, grip: 0.7, color: 0xc4161c, helmet: 0x151515 },
  { name: 'Biju', pace: 0.9, aggression: 0.45, grip: 0.8, color: 0x2f7d3b, helmet: 0xd9d9d2 },
  { name: 'Rocket Rani', pace: 1.0, aggression: 0.55, grip: 0.85, color: 0x7a2e8c, helmet: 0xe06aa6 },
  { name: 'Panther', pace: 0.97, aggression: 0.75, grip: 0.8, color: 0x17181b, helmet: 0x26282c },
  { name: 'Chotu', pace: 0.88, aggression: 0.3, grip: 0.75, color: 0xe0a21b, helmet: 0x2b5fa8 },
  { name: 'Diesel', pace: 0.92, aggression: 0.95, grip: 0.65, color: 0x55514a, helmet: 0x8a3b12 },
  { name: 'Leela', pace: 0.98, aggression: 0.4, grip: 0.92, color: 0xd9e2e7, helmet: 0x1f9b8e },
  { name: 'Kabootar', pace: 0.91, aggression: 0.25, grip: 0.88, color: 0x6f8fa8, helmet: 0xb9c4cc },
  { name: 'Hathoda', pace: 0.93, aggression: 1.0, grip: 0.7, color: 0x8b1e3f, helmet: 0xc9a227 },
];
