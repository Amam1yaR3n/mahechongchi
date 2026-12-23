// Nox_Sound, Footsteps_Mountain_Boots_Wet_Sand_Sequence_Mono, CC0
// https://freesound.org/people/Nox_Sound/sounds/564893/
import { prepareSteps } from './step-bank.mjs'

// Start on the boot contact and keep the softer sand release on each stride.
prepareSteps('beach', 564893, {
  trimMs: [7, 9, 9, 10, 12, 15, 10, 23],
  gainDb: [9, 8.5, 8, 8.5, 8.5, 9, 8, 6.5],
  duration: .185, fadeIn: .004, fadeOut: .04,
})
