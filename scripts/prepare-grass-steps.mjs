// Nox_Sound, Footsteps_Mountain_Boots_Grass_Mono, CC0
// https://freesound.org/people/Nox_Sound/sounds/556042/
import { prepareSteps } from './step-bank.mjs'

prepareSteps('grass', 556042, {
  // Align first contact, not the loudest crunch. Leave the softer rustle behind it.
  trimMs: [14, 9, 14, 13, 12, 22, 14, 16],
  gainDb: [14, 16.5, 16, 14, 11.5, 13.5, 11, 13.5],
  duration: .18, fadeIn: .004, fadeOut: .04,
})
