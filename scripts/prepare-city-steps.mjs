// Optional asset preparation only. Normal builds embed the checked-in PCM.
// vmgraw, RUNNING 1.wav, CC0 https://freesound.org/people/vmgraw/sounds/257700/
import { prepareSteps } from './step-bank.mjs'

prepareSteps('city', 257700, {
  filters: ['pan=mono|c0=0.5*c0+0.5*c1', 'volume=24dB'],
})
