// Rockets used only by the tests. The game itself ships with none.
const P = (id, side) => side ? { id, side } : { id };
const R = {
  Postcard: [P('chute'), P('pod'), P('shield'), P('ring'), P('tankL'), P('finch'), P('ring'), P('tankG'), P('tankG'), P('heron')],
  'Moon mail': [P('chute'), P('pod'), P('cargo'), P('shield'), P('ring'), P('tankM', { legs: 4 }), P('wren'), P('ring'), P('tankM'), P('tankS'), P('finch'), P('ring'), P('tankL'), P('tankM'), P('finch'), P('ring'), P('tankX'), P('osprey'), P('ring'), P('tankX'), P('tankX', { kettles: 4 }), P('gannet')],
  'Long haul': [P('chute'), P('probe', { sails: 2 }), P('cargo'), P('tankS', { legs: 4 }), P('wren'), P('ring'), P('shield'), P('ring'), P('tankM'), P('finch'), P('ring'), P('tankX'), P('osprey'), P('ring'), P('tankX'), P('tankX'), P('gannet')]
};
R.Ferry = [P('port'), P('pod', { packs: 2 }), P('shield'), P('ring'), P('tankL'), P('finch'), P('ring'), P('tankG'), P('tankG'), P('heron')];
R.Depot = [P('port'), P('probe', { sails: 2 }), P('tankL'), P('finch'), P('ring'), P('tankG'), P('tankG'), P('heron')];
R['Star mail'] = [P('visor'), P('pod', { lamp: 1 }), P('cocoon'), P('jar'), P('jar'), P('jar'), P('tern'), P('ringW'), P('tankX'), P('osprey'), P('ringW'), P('tankX'), P('tankX'), P('gannet')];
if (typeof module !== 'undefined') module.exports = R;
