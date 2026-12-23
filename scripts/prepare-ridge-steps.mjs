// Nox_Sound, Footsteps_Boots_Gritty_Ground_(Gravel), CC0
// https://freesound.org/people/Nox_Sound/sounds/530589/
import { prepareSteps } from './step-bank.mjs'

// The last five takes are running contacts. Keep the crunch after the foot hits.
prepareSteps('ridge', 530589, {
  count: 5,
  trimMs: [8, 7, 10, 8, 13],
  gainDb: [0, 2, -1.5, -.5, 2],
  duration: .175, fadeIn: .003, fadeOut: .035,
})
