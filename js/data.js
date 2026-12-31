// Balance numbers and names. Tweak the game from here.
const TILE = 32, W = 80, H = 56, N = W * H, WW = W * TILE, WH = H * TILE;
const GRASS = 0, ROAD = 1, WATER = 2, HEDGE = 3, WOOD = 4, HOUSE = 5, BRIDGE = 6;

// Movement cost per tile type; 0 = impassable. Classes: infantry, wheels, tracks.
const COST = {
  inf:   [1, .8, 0, 1.7, 1.6, 0, .8],
  wheel: [1.1, .7, 0, 0, 0, 0, .7],
  track: [1, .8, 0, 3, 0, 0, .8],
};

// Damage multiplier: weapon type against armour type.
const MULT = {
  bullet: { inf: 1,   light: .35, heavy: .05, bld: .12 },
  rocket: { inf: .3,  light: 1.1, heavy: 1,   bld: .8 },
  cannon: { inf: .6,  light: 1,   heavy: .8,  bld: .8 },
  he:     { inf: 1,   light: .7,  heavy: .35, bld: 1.3 },
};

// w: weapon {type, dmg, rof (seconds between shots), range, splash, min}
const UNITS = {
  eng:   { names: ['Engineers', 'Pioneers'], sup: 60, fuel: 0, pop: 1, time: 8, hp: 65, speed: 54, sight: 220, armor: 'inf', move: 'inf', men: 3, r: 11,
           w: { type: 'bullet', dmg: 3, rof: .6, range: 115 }, tip: 'Builds and repairs. Weak in a fight.' },
  rifle: { names: ['Rifle squad', 'Grenadiers'], sup: 80, fuel: 0, pop: 1, time: 9, hp: 110, speed: 52, sight: 240, armor: 'inf', move: 'inf', men: 5, r: 12,
           w: { type: 'bullet', dmg: 5, rof: .5, range: 145 }, tip: 'Cheap and tough. Good for taking villages.' },
  mg:    { names: ['Machine-gun team', 'MG 42 team'], sup: 120, fuel: 0, pop: 1, time: 12, hp: 85, speed: 42, sight: 240, armor: 'inf', move: 'inf', men: 3, r: 12,
           w: { type: 'bullet', dmg: 3.4, rof: .16, range: 195, pin: 1 }, tip: 'Shreds and pins infantry. Useless against tanks.' },
  at:    { names: ['Bazooka team', 'Panzerschreck team'], sup: 120, fuel: 10, pop: 1, time: 12, hp: 80, speed: 48, sight: 230, armor: 'inf', move: 'inf', men: 3, r: 11,
           w: { type: 'rocket', dmg: 72, rof: 3.4, range: 165, splash: 16 }, tip: 'Kills tanks. Keep them behind a hedge.' },
  car:   { names: ['M3 half-track', 'Sd.Kfz. 251'], sup: 110, fuel: 30, pop: 2, time: 13, hp: 210, speed: 100, sight: 290, armor: 'light', move: 'wheel', r: 15,
           w: { type: 'bullet', dmg: 4.5, rof: .2, range: 165 }, tip: 'Fast scout with a machine gun. Sees far.' },
  tank:  { names: ['M4 Sherman', 'Panzer IV'], sup: 200, fuel: 85, pop: 3, time: 20, hp: 430, speed: 66, sight: 240, armor: 'heavy', move: 'track', r: 18,
           w: { type: 'cannon', dmg: 58, rof: 2.6, range: 195, splash: 26 }, tip: 'The all-rounder. Smashes through hedges.' },
  heavy: { names: ['Churchill', 'Tiger I'], sup: 340, fuel: 170, pop: 5, time: 32, hp: 860, speed: 42, sight: 240, armor: 'heavy', move: 'track', r: 21, need: 3,
           w: { type: 'cannon', dmg: 95, rof: 3, range: 215, splash: 30 }, tip: 'Slow monster. You must hold 3 villages.' },
  arty:  { names: ['105 mm howitzer', '10.5 cm howitzer'], sup: 190, fuel: 60, pop: 2, time: 20, hp: 120, speed: 36, sight: 200, armor: 'light', move: 'wheel', r: 17,
           w: { type: 'he', dmg: 85, rof: 6, range: 440, splash: 52, min: 130 }, tip: 'Huge range, no close defence. Needs eyes up front.' },
};

const BLDS = {
  hq:     { name: 'Headquarters', sup: 0, fuel: 0, w: 3, h: 3, hp: 2800, time: 1, sight: 320, makes: ['eng', 'rifle'], pop: 16,
            gun: { type: 'bullet', dmg: 5, rof: .22, range: 200, pin: 1 }, tip: 'Lose this and the battle is over.' },
  barracks: { name: 'Barracks', sup: 150, fuel: 0, w: 3, h: 2, hp: 750, time: 18, sight: 200, makes: ['rifle', 'mg', 'at'], tip: 'Trains rifle, machine-gun and anti-tank teams.' },
  motor:  { name: 'Motor pool', sup: 220, fuel: 20, w: 3, h: 3, hp: 900, time: 26, sight: 200, makes: ['car', 'tank', 'arty', 'heavy'], req: 'barracks', tip: 'Builds vehicles and guns. Needs a barracks.' },
  dump:   { name: 'Supply dump', sup: 100, fuel: 0, w: 2, h: 2, hp: 400, time: 12, sight: 140, pop: 10, tip: 'Room for 10 more troops, plus extra supplies.' },
  bunker: { name: 'Bunker', sup: 140, fuel: 15, w: 2, h: 2, hp: 850, time: 16, sight: 260, tip: 'Dug-in gun. Stops infantry, dents tanks.',
            gun: { type: 'cannon', dmg: 24, rof: .9, range: 215, splash: 18 } },
};

const POP_MAX = 60, BASE_SUP = 4, BASE_FUEL = .5, FLAG_SUP = .7, FLAG_FUEL = .34, DUMP_SUP = .5;
const AIR = { sup: 150, fuel: 50, cd: 75 };
const DIFF = {
  recruit: { name: 'Recruit', eco: .55, first: 300, grow: 1,   air: false },
  regular: { name: 'Regular', eco: .9, first: 220, grow: 1.7, air: false },
  veteran: { name: 'Veteran', eco: 1.25, first: 160, grow: 2.4, air: true },
};
