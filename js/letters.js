// Lost letters: three on every world with solid ground. They turn up near where you land, so there is always a reason to get out.
(function (root) {
'use strict';
const S = root.Sim || require('./sim.js'), { BODIES, HOME, dot, add, mul, unit, cross3, east } = S;
const TEXT = {
  moon: [['To whoever is up there', 'I can see the Moon from my kitchen. If you are standing on it, please wave. I will wave back, and then we will both feel silly.', 'Rosa, aged 71'], ['Return to sender', 'This parcel has been to the wrong address nine times. The Moon is the tenth. I am starting to think it just likes to travel.', 'Depot 4'], ['Dear Grandpa', 'You said you would mow the lawn when somebody walked on the Moon again. Somebody just did. The mower is in the shed.', 'Love, Pia']],
  mars: [['Weather report', 'Dust today. Dust tomorrow. A chance of dust at the weekend. I have ordered a broom.', 'The first weather station'], ['A complaint', 'I paid for next-day delivery. It has been eleven years. I am not angry any more. I would just like my socks.', 'Customer 000412'], ['For the one who opens this', 'Everything out here is red, so we painted the box red as well. In hindsight, that was a mistake. Well done for finding it.', 'The survey team']],
  mercury: [['Keep out of direct sunlight', 'That is what the label says. I looked around for some shade and then I sat down and laughed for a while.', 'A courier'], ['Short letter', 'Too hot to write.', 'M.'], ['Happy birthday', 'A year here is only 88 days, so by my count you are 166. You look wonderful.', 'Your sister']],
  venus: [['Sorry about the state of this', 'The envelope was white when it left. Please do not leave it out for long. Or yourself.', 'Packing department'], ['To the morning star', 'I made a wish on you every day for a year. I got the job. I thought you should know.', 'Tove'], ['Postcard, no picture', 'It is cloudy. It has always been cloudy. I am told the view above the clouds is lovely.', 'Greetings from below']],
  io: [['Handle with care', 'The ground here moves about more than the mail does. If this box is not where we left it, that is why.', 'The survey team'], ['Recipe', 'Take one moon. Squeeze it, let go, squeeze it again. Do this for four billion years. Serves nobody, but what a color.', 'The canteen'], ['Dear neighbor', 'Your volcano is on my side of the fence again.', 'Regards, next door']],
  europa: [['To the deep', 'There is an ocean under your boots. If anybody down there can read, hello. We come with stamps.', 'All of us'], ['Lost and found', 'Lost: one ice skate, left foot. Found: the best rink in the solar system.', 'Finn'], ['Quiet please', 'I put my helmet against the ice to listen. I am not going to tell you what I heard. You should try it yourself.', 'H.']],
  ganymede: [['Biggest moon there is', 'Bigger than Mercury, and still nobody writes. So I did.', 'Milo, aged 9'], ['Forwarding address', 'We have moved. It is only a little further out, and the evenings are longer. Jupiter fills the whole window. Come and see.', 'The Hoppers'], ['Overdue book', 'Our records show that you borrowed A Child’s Guide to the Stars. Keep it. You clearly needed it.', 'Your library']],
  titan: [['Bring a coat', 'It rains here, slowly, in big drops, and it is not water. I stood in it for an hour. It was the most beautiful thing.', 'Quinn'], ['To the last house on the route', 'Every route has one. The long drive, the dark road, one light on. This one is yours. Thank you for going all the way.', 'The Postmaster'], ['The end of the line', 'If you are reading this, there is no letter further out than this one. Yet.', 'Farpost']]
};
const N = Object.values(TEXT).reduce((a, l) => a + l.length, 0), fresh = () => ({}), found = q => Object.values(q).reduce((a, w) => a + (w.got || 0), 0);
const gap = (b, u, v) => Math.acos(Math.min(1, Math.max(-1, dot(u, v)))) * b.R, go = (b, u, a, d) => { const e = east(u); return unit(add(add(u, e, Math.sin(a) * d / b.R), cross3(u, e), Math.cos(a) * d / b.R)); };
// the letter waiting near `u` on this world, or null. A new one shows up 150 to 400 m off, once you are 800 m from the last.
function near(q, body, u, R = Math.random) {
  const b = BODIES[body], l = TEXT[b.id]; if (!l || body === HOME) return null; const w = q[b.id] ||= { got: 0 }; if (w.got >= l.length) return null;
  if (!w.u || gap(b, u, w.u) > 4000) { if (!w.u && w.last && gap(b, u, w.last) < 800) return null; w.u = go(b, u, R() * 2 * Math.PI, 150 + 250 * R()); }
  return { body, u: w.u, box: 1 };
}
// which way and how far: a compass angle, north is 0 and east is a quarter turn
function lead(k, u) { const b = BODIES[k.body], d = add(k.u, u, -1), e = east(u); return { d: gap(b, u, k.u), a: Math.atan2(dot(d, e), dot(d, cross3(u, e))) }; }
function open(q, k) { const id = BODIES[k.body].id, w = q[id], n = w.got++; w.last = w.u; w.u = null; return { id, n, left: TEXT[id].length - w.got }; }
const api = { TEXT, N, fresh, found, near, lead, open }; if (typeof module !== 'undefined') module.exports = api; root.Letters = api;
})(typeof window !== 'undefined' ? window : globalThis);
