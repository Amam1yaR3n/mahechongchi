import whale from './audio/whale.pcm'
import octopus from './audio/octopus.pcm'
import elephant from './audio/elephant.pcm'
import airliner from './audio/airliner.pcm'
import wheel from './audio/wheel.pcm'
import freighter from './audio/freighter.pcm'
import train from './audio/train.pcm'
import airship from './audio/airship.pcm'
import bell from './audio/bell.pcm'
import statue from './audio/statue.pcm'
import dragonboat from './audio/dragonboat.pcm'
import ankylosaur from './audio/ankylosaur.pcm'
import mosasaur from './audio/mosasaur.pcm'
import triceratops from './audio/triceratops.pcm'
import meteor from './audio/meteor.pcm'
import rex from './audio/rex.pcm'
// Per giant: signed mono PCM, cascade profile and milliseconds per take
// for direct contact, pressure launch and the actual landing, respectively.
export const giantHits = {
  whale: [whale, 'heavy', 650, 1050, 1390],
  octopus: [octopus, 'heavy', 680, 940, 1150],
  elephant: [elephant, 'heavy', 780, 1340, 1060],
  airliner: [airliner, 'metal', 830, 1460, 1290],
  wheel: [wheel, 'metal', 920, 1190, 1380],
  freighter: [freighter, 'metal', 1020, 1270, 1490],
  train: [train, 'metal', 840, 1160, 1450],
  airship: [airship, 'brittle', 740, 1190, 1130],
  bell: [bell, 'metal', 1490, 1190, 1420],
  statue: [statue, 'heavy', 880, 1170, 1400],
  dragonboat: [dragonboat, 'wood', 820, 1100, 1350],
  ankylosaur: [ankylosaur, 'heavy', 760, 1160, 1210],
  mosasaur: [mosasaur, 'heavy', 725, 1420, 1470],
  triceratops: [triceratops, 'heavy', 810, 1250, 1120],
  meteor: [meteor, 'heavy', 870, 1190, 1490],
  rex: [rex, 'heavy', 960, 1490, 1320],
}
