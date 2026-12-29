// Weather at the base: clouds, rain and storms that change as the clock runs. Same clock, same weather. It is only for looks and sound.
(function (root) {
'use strict';
const S = root.Sim || require('./sim.js'), SLOT = 3 * 3600;
const KINDS = [
  { id: 'clear', name: 'Clear sky', cov: 0, rain: 0, storm: 0, n: 5 }, { id: 'fair', name: 'A few clouds', cov: 0.36, rain: 0, storm: 0, n: 6 }, { id: 'cloudy', name: 'Cloudy', cov: 0.66, rain: 0, storm: 0, n: 3 },
  { id: 'gray', name: 'Overcast', cov: 1, rain: 0, storm: 0, n: 2 }, { id: 'rain', name: 'Rain', cov: 1, rain: 0.6, storm: 0, n: 2 }, { id: 'storm', name: 'Thunderstorm', cov: 1, rain: 1, storm: 1, n: 1 }
], TOTAL = KINDS.reduce((a, k) => a + k.n, 0);
function slot(i) { let q = Math.floor(S.hash(i, 7, 3, 2026) * TOTAL); for (const k of KINDS) { if (q < k.n) return k; q -= k.n; } return KINDS[0]; }
// the weather at time t. The last 30 minutes of every three hours blend into the next.
function at(t) {
  const i = Math.floor(t / SLOT), k = slot(i), n = slot(i + 1), q = Math.max(0, (t / SLOT - i - 5 / 6) * 6), e = q * q * (3 - 2 * q), mix = f => k[f] + (n[f] - k[f]) * e;
  return { id: (e > 0.5 ? n : k).id, name: (e > 0.5 ? n : k).name, cov: mix('cov'), rain: mix('rain'), storm: mix('storm') };
}
const BASE = 2400, NONE = { id: 'clear', name: 'Clear sky', cov: 0, rain: 0, storm: 0 };   // how high the clouds sit, m
const api = { KINDS, SLOT, BASE, NONE, at }; if (typeof module !== 'undefined') module.exports = api; root.Weather = api;
})(typeof window !== 'undefined' ? window : globalThis);
