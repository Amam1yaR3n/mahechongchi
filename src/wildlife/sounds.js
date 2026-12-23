import horse from './courser.pcm'
import caveBear from './cave-bear.pcm'
import giantDeer from './giant-deer.pcm'
import woollyRhino from './woolly-rhino.pcm'
import saberCat from './saber-cat.pcm'
import mammoth from './mammoth.pcm'
import sauropod from './sauropod.pcm'
import marine from './marine.pcm'
import pterosaur from './pterosaur.pcm'

// Each duration covers one of two alternate takes in ms, at 20 kHz mono.
export const animalHits = {
  // Direct contact, lift, landing, alternate entries, warning growl.
  horse: [horse, 'stag', 670, 1020, 415, { Diagonal: 415 }, 645],
  caveBear: [caveBear, 'bear', 625, 830, 455, { Slide: 650 }, 865],
  giantDeer: [giantDeer, 'stag', 540, 745, 475, null, 630],
  woollyRhino: [woollyRhino, 'rhino', 685, 845, 565, { Slide: 735 }, 735],
  saberCat: [saberCat, 'feline', 575, 835, 490, null, 885],
  mammoth: [mammoth, 'heavy', 690, 1190, 1150],
  sauropod: [sauropod, 'heavy', 635, 1300, 1110],
  marine: [marine, 'heavy', 675, 1090, 1200, { Head: 985, Side: 1150, Dive: 775 }],
  pterosaur: [pterosaur, 'brittle', 660, 921, 1200],
}
