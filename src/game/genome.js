// Everything about one kitten that can be rebuilt from a single number: coat,
// eyes, proportions, voice, name and the lines on its adoption card. The trait
// (shy, greedy...) comes from the level, because traits are the puzzle.
import { makeRng } from '../core/rng.js'
import { strings } from '../strings.js'

// the kinds of kitten; their names, blurbs and tips are in strings.js
export const TRAITS = strings.traits

const COATS = {
  ginger: { base: '#e3893f', dark: '#b4592a', light: '#f5c38f', label: strings.kittens.coats.ginger },
  cream: { base: '#eccb98', dark: '#c99b62', light: '#f8e6c8', label: strings.kittens.coats.cream },
  grey: { base: '#8a94a1', dark: '#59616d', light: '#bcc4ce', label: strings.kittens.coats.grey },
  black: { base: '#2c2a31', dark: '#1a191e', light: '#4b4751', label: strings.kittens.coats.black },
  brown: { base: '#94704f', dark: '#5a3f2d', light: '#c9a37d', label: strings.kittens.coats.brown },
  white: { base: '#f1ede4', dark: '#d8d0c3', light: '#ffffff', label: strings.kittens.coats.white },
  chocolate: { base: '#6c4838', dark: '#452c22', light: '#94705a', label: strings.kittens.coats.chocolate },
  silver: { base: '#c2c6cc', dark: '#676c75', light: '#e5e8eb', label: strings.kittens.coats.silver },
}

const PATTERNS = [
  { id: 'solid', weight: 2, coats: ['ginger', 'cream', 'grey', 'black', 'white', 'chocolate'] },
  { id: 'tabby', weight: 4, coats: ['ginger', 'brown', 'grey', 'silver', 'cream'] },
  { id: 'tuxedo', weight: 2.2, coats: ['black', 'grey', 'chocolate'] },
  { id: 'calico', weight: 1.8, coats: ['white'] },
  { id: 'tortie', weight: 1.4, coats: ['black'] },
  { id: 'point', weight: 1.4, coats: ['cream'] },
  { id: 'bicolor', weight: 2.2, coats: ['ginger', 'grey', 'black', 'brown', 'cream'] },
  { id: 'spotted', weight: 1, coats: ['silver', 'brown', 'cream'] },
]

const EYES = [
  { label: strings.kittens.eyes[0], color: '#7ccc5c' },
  { label: strings.kittens.eyes[1], color: '#f2b13a' },
  { label: strings.kittens.eyes[2], color: '#e57a2c' },
  { label: strings.kittens.eyes[3], color: '#ffd545' },
  { label: strings.kittens.eyes[4], color: '#b8a64a' },
  { label: strings.kittens.eyes[5], color: '#5fb2f2' },
]

const NAMES = strings.kittens.names

const LOVES = strings.kittens.loves
const FEARS = strings.kittens.fears
const TALENTS = strings.kittens.talents

function weighted(rng, list) {
  const total = list.reduce((s, x) => s + x.weight, 0)
  let r = rng() * total
  for (const x of list) if ((r -= x.weight) <= 0) return x
  return list[list.length - 1]
}

// A kitten from its number: one of the real cats if the number is theirs,
// otherwise a new one rolled from it.
export function makeGenome(seed, trait = 'plain', avoidNames = new Set()) {
  const mine = MY_CATS.find((id) => MINE[id].seed === seed)
  return mine ? myCat(mine, trait) : rollGenome(seed, trait, avoidNames)
}

function rollGenome(seed, trait = 'plain', avoidNames = new Set()) {
  const rng = makeRng(seed)
  const pattern = weighted(rng, PATTERNS)
  const coatId = rng.pick(pattern.coats)
  const coat = COATS[coatId]
  let eyes = rng.pick(EYES)
  if (pattern.id === 'point') eyes = EYES[5] // colorpoints have blue eyes
  const oddEyed = coatId === 'white' && pattern.id === 'solid' && rng.chance(0.35)

  // colours each pattern paints with
  const colours = { base: coat.base, dark: coat.dark, light: coat.light, white: '#f4f0e8', patchA: '#dd8740', patchB: '#2c2a31' }
  let label = `${coat.label} ${pattern.id}`
  switch (pattern.id) {
    case 'solid':
      label = coat.label
      break
    case 'tabby':
      label = strings.kittens.patterns.tabby(coat.label)
      break
    case 'tuxedo':
      label = coatId === 'black' ? strings.kittens.patterns.tuxedo : strings.kittens.patterns.colouredTuxedo(coat.label)
      break
    case 'calico':
      label = strings.kittens.patterns.calico
      break
    case 'tortie':
      label = strings.kittens.patterns.tortie
      colours.base = '#2c2a31'
      break
    case 'point': {
      const seal = rng.chance(0.6)
      colours.points = seal ? '#5a4031' : '#6d7480'
      label = seal ? strings.kittens.patterns.seal : strings.kittens.patterns.blue
      break
    }
    case 'bicolor':
      label = strings.kittens.patterns.bicolor(coat.label)
      break
    case 'spotted':
      label = strings.kittens.patterns.spotted(coat.label)
      break
  }

  const darkCoat = ['black', 'grey', 'chocolate'].includes(coatId) || pattern.id === 'tortie'
  let name = rng.pick(NAMES)
  for (let k = 0; k < 20 && avoidNames.has(name); k++) name = rng.pick(NAMES)

  return {
    seed,
    trait,
    name,
    pattern: pattern.id,
    coat: coatId,
    label,
    colours,
    nose: darkCoat ? '#5b4047' : '#e88f96',
    innerEar: darkCoat ? '#a8737a' : '#f2a9ad',
    eyes: { label: oddEyed ? 'odd' : eyes.label, left: oddEyed ? EYES[5].color : eyes.color, right: oddEyed ? EYES[1].color : eyes.color },
    size: rng.range(0.92, 1.08),
    chonk: rng.range(0.94, 1.2),
    head: rng.range(0.95, 1.08),
    ears: rng.range(0.85, 1.2),
    tail: rng.range(0.85, 1.15),
    legs: rng.range(0.9, 1.1),
    pitch: rng.range(0.85, 1.25),
    noise: rng.int(1, 9999), // seed for coat patches
    loves: rng.pick(LOVES),
    fears: rng.pick(FEARS),
    talent: rng.pick(TALENTS),
  }
}

// The real cats. Each is an ordinary genome with the coat, eyes and build
// set by hand; `fluff` (0 to 1) is a long coat, `collar` a colour. Their
// seeds are fixed, so a card for one of them always draws the same cat.
const MINE = {
  pieni: { seed: 7001, pattern: 'van', coat: 'white', eyes: 4, patch: '#7d6a58', patchDark: '#4f4238', chonk: 1.0, ears: 1.15, head: 1.0 },
  tigger: { seed: 7002, pattern: 'bicolor', coat: 'ginger', eyes: 4, chonk: 1.32, size: 1.1, head: 1.02, ears: 0.95, legs: 0.95, eyeSize: 0.88, pitch: 0.8 },
  piku: { seed: 7003, pattern: 'solid', coat: 'grey', base: '#76787f', light: '#9a9ca3', eyes: 2, fluff: 1, chonk: 1.25, size: 1.08, ears: 0.72, head: 1.06, legs: 0.9 },
  killua: { seed: 7004, pattern: 'solid', coat: 'black', eyes: 3, size: 0.78, head: 1.1, ears: 1.15, chonk: 0.95, legs: 0.95, pitch: 1.3 },
  fizzy: { seed: 7005, pattern: 'tabby', coat: 'brown', eyes: 5, fluff: 0.6, size: 0.86, chonk: 1.15, ears: 1.0, head: 1.08, pitch: 1.2 },
  miwa: { seed: 7006, pattern: 'solid', coat: 'white', eyes: 2, fluff: 1, chonk: 1.22, ears: 0.72, head: 1.06, legs: 0.9, light: '#ffffff' },
  cyan: { seed: 7007, pattern: 'masked', coat: 'white', eyes: 4, ear: '#2c2a31', collar: '#ff2f9c', chonk: 1.05, ears: 1.05 },
}
export const MY_CATS = Object.keys(MINE)
export const catSeed = (id) => MINE[id].seed

export function myCat(id, trait = 'plain') {
  const m = MINE[id]
  const g = rollGenome(m.seed, trait)
  const coat = COATS[m.coat]
  Object.assign(g, {
    id,
    name: strings.kittens.mine[id].name,
    label: strings.kittens.mine[id].label,
    pattern: m.pattern,
    coat: m.coat,
    colours: { ...g.colours, base: m.base ?? coat.base, dark: coat.dark, light: m.light ?? coat.light, patchA: '#dd8740', patchB: '#2c2a31', patch: m.patch, patchDark: m.patchDark, ear: m.ear },
    eyes: { label: EYES[m.eyes].label, left: EYES[m.eyes].color, right: EYES[m.eyes].color },
    fluff: m.fluff ?? 0,
    collar: m.collar ?? null,
    eyeSize: m.eyeSize ?? 1,
  })
  for (const k of ['size', 'chonk', 'head', 'ears', 'legs', 'pitch']) if (m[k] !== undefined) g[k] = m[k]
  const dark = m.coat === 'black' || m.coat === 'grey'
  g.nose = dark ? '#5b4047' : '#e88f96'
  g.innerEar = dark ? '#a8737a' : '#f2a9ad'
  return g
}

export function eyeLabel(g) {
  return g.eyes.label === 'odd' ? strings.kittens.oddEyes : g.eyes.label
}
