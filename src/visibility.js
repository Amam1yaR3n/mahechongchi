// A tile can be swapped when its nearest edge is two full tiles away.
// Leave a margin for models that extend beyond the edge.
import { SIZE } from './rules.js'

export const horizon = 1.875 * SIZE
export const canopyRange = SIZE
export const detailRange = 84
export const moverRange = 156

// Minimum distance over the whole lifetime of a static batch, not just
// the frame that built it. Also valid when the player reverses direction.
export function inReach(i, j, x, z, radius) {
  const dx = Math.max(0, Math.abs(x - i * SIZE) - SIZE / 2)
  const dz = Math.max(0, Math.abs(z - j * SIZE) - SIZE / 2)
  return dx * dx + dz * dz <= radius * radius
}

// A fixed screen-space pattern keeps foreground and distant geometry
// complementary without alpha sorting or writing invisible depth.
export const visibilityShader = `
float edgeFade(vec2 delta){
  return smoothstep(${horizon - 36}.,${horizon}.,length(delta));
}
float screenDoor(){
  return fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
}`
