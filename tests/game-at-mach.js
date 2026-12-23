import { MACH_KMH, pace } from '../src/rules.js'

// Use the game's speed curve, including the subsonic and Mach 100+ segments.
// Choose the first representable time at or above the requested speed.
export function gameAtMach(mach) {
  let low=0, high=510
  const kmh=mach*MACH_KMH
  if (!(kmh>=pace(low).kmh && kmh<=pace(high).kmh)) throw RangeError('Unreachable test speed')
  for(let i=0;i<60;i++){
    const t=(low+high)/2
    if(pace(t).kmh<kmh)low=t
    else high=t
  }
  return high
}
