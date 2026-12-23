// Each mark shares a 64-unit die. The broken rim follows the slant of the HUD.
const marks = [
  // Sprinter and trailing scarf
  '<circle cx="43" cy="17" r="5"/><path d="m14 22 11-4 14 4-5 6-10-5zm14 3 9-3 6 10 10-5-9 10-8-5-5 5 9 4-8 13 1-10-12-5zM12 44l8-7 5 6-14 4z"/><path d="M10 30h14l-4 3H8z" class="gleam"/>',
  // Sonic cone
  '<path d="M20 13 51 32 20 51l17-19z"/><path class="line" d="M32 13q-14 19 0 38M21 18q-11 14 0 28"/><path class="gleam" d="m8 34 46-2-46-2z"/>',
  // Speed streak
  '<path d="M10 39 39 21q7-4 16-3-2 8-10 13L16 44l17-12z"/><path class="gleam" d="m10 45 35-16-26 18zM13 33l20-15-16 7zM24 51l21-15-10 11z"/>',
  // Orbiting lab
  '<g transform="rotate(-32 32 32)"><path d="M10 25h15v14H10zm29 0h15v14H39zM28 20h8v23h-8z"/><path class="cut" d="M17 25v14m30-14v14M9 32h16m14 0h16"/><path class="line" d="M24 32h16m-13-11h10m-12 23q7 8 14 0"/></g>',
  // Earth in orbit
  '<circle cx="32" cy="32" r="16"/><path class="ink" d="m18 23 9-6 7 3-5 6-3-2-4 6 7 2 1 4 8 1-9 10-2-9-5-4zm23-4-6 10 5 5 6-2 2-9z"/><ellipse cx="32" cy="32" rx="26" ry="9" transform="rotate(-29 32 32)" class="line"/><circle class="gleam" cx="12" cy="42" r="3"/>',
  // Solar probe, heat shield first
  '<g transform="rotate(42 32 32)"><path d="M17 22Q32 6 47 22zm9 3h12l-2 14h-8zM13 29h11v8H13zm27 0h11v8H40z"/><path class="gleam" d="m29 41 3 13 3-13zM18 39l1 7 2-7zm25 0 2 7 1-7z"/></g>',
  // Chequered finish
  '<path d="m15 51 9-38h3l-8 38zm12-35h24l-5 20H22z"/><path class="ink" d="M27 16h8l-2 7h-8zm16 0h8l-2 7h-8zM33 23h8l-2 6h-8zm-9 6h7l-2 7h-7zm15 0h8l-2 7h-8z"/><path class="gleam" d="M26 41h20l-6 3H24zm-2 6h12l-6 3h-7z"/>',
  // Circumnavigation
  '<g class="line"><circle cx="31" cy="33" r="17"/><ellipse cx="31" cy="33" rx="8" ry="17"/><path d="M15 30h32M15 37h32"/></g><path class="gleam" d="M8 42Q38 42 49 18l-6-1 11-5v13l-4-3Q38 49 8 42"/>',
  // Light-speed starburst
  '<path d="m34 7 4 18 14-9-10 13 16 3-19 5-8 20-3-19-17 9 13-15-16-1 19-5z"/><path class="gleam" d="m35 16-1 14 13 2-14 2-2 13-1-13-11-2 12-2z"/>',
  // Rewinding clock
  '<path class="line" d="M16 24a18 18 0 1 1 0 16M32 20v12l10 6"/><path d="m10 15 2 15 14-4zm-1 21h17l-4 3H9zm0-5h19l-3 3H9z"/>',
  // Crescent
  '<path d="M35 12a20 20 0 1 0 17 26A18 18 0 0 1 35 12"/><path class="gleam" d="m44 13 2 8 8 2-8 2-2 8-2-8-8-2 8-2zM25 34l2 5 5 2-5 1-2 6-1-6-5-1 5-2z"/>',
  // Six-sided snow crystal
  '<g class="line">' + Array.from({ length: 6 }, (_, i) =>
    '<path transform="rotate(' + i * 60 + ' 32 32)" d="M32 11v21m-6-18 6 6 6-6m-12 8 6 6 6-6"/>').join('') + '</g>',
  // Tyrannosaur
  '<path d="m11 25 14 12 8-5V19l5-4h12l4 6v5H41l9 4H39l-2 5h5v4l-6-2-3 5 3 8h-7l-1-9-6 3 1 6h-7l3-11-6-6z"/><circle cx="40" cy="20" r="2" class="ink"/><path class="gleam" d="m44 26 2 3 2-3 2 3 2-3z"/>',
  // Pangaea
  '<circle class="line" cx="32" cy="32" r="20"/><path d="m16 24 9-10 11 3 8-1 5 10-6 1-4-3-7 5 8 4 4-2 4 10-10 6-8-6-4 3-2-7-8-5 5-4z"/>',
  // Primordial lava
  '<path d="M9 45q11-3 18-19h10q6 14 18 19z"/><path class="ink" d="m30 27-8 14 9-8 1 5 4-2 7 5-9-14z"/><path class="gleam" d="M32 22q0-9-7-13 10 1 7 13m4 0q2-10 11-8-7 2-11 8m-9 0q-7-6-12-4 5-6 12 4M17 48h29l-6 3H22z"/>',
  // Sun overtaken by the runner's trail
  '<circle cx="32" cy="32" r="13"/><path d="m32 6 4 10h-8zm0 52-4-10h8zM6 32l10-4v8zm52 0-10 4v-8zM14 14l10 4-6 6zm36 36-10-4 6-6zM14 50l4-10 6 6zm36-36-4 10-6-6z"/><path class="gleam" d="M5 42 60 20 31 35l8-1-18 9 5-5z"/>',
]

export function awardIcon(i) {
  return `<svg class="medal" viewBox="0 0 64 64" aria-hidden="true">${marks[i]}</svg>`
}

export function medal(i) {
  return `<svg class="medal" viewBox="0 0 64 64" aria-hidden="true">
    <circle class="disc" cx="32" cy="32" r="29"/>
    <path class="rim" d="M7 40A26 26 0 0 1 49 12M57 24A26 26 0 0 1 15 52"/>
    <path d="m5 45 7 5-7-1zm54-26-7-5 7 1z"/>
    ${marks[i]}</svg>`
}
