// A procedural low-poly kitten: flat-shaded shapes, one colour per face, no
// textures and no imported model. Each body part follows one bone of a small
// skeleton (rigid skinning), so a whole kitten is a single draw call and every
// pose is computed from a handful of numbers: how far it is through a stride,
// how much it is sitting, loafing, crouching, swimming...
import * as THREE from 'three'
import { Poly, colour } from '../core/lowpoly.js'
import { makeRng, noise3 } from '../core/rng.js'
import { clamp } from '../core/mathx.js'

export const BONE = { root: 0, body: 1, head: 2, earL: 3, earR: 4, legFL: 5, legFR: 6, legBL: 7, legBR: 8, tail: 9 }
const TAIL = 5
// kitten proportions: a head too big for the body, on short legs
const BIG_HEAD = 1.3
const LEG = 0.125
const ARM_REACH = 0.17 / LEG // the menu's post was measured for longer arms

export const kittenMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })
export const eyeMaterial = new THREE.MeshBasicMaterial({ vertexColors: true })
// in the dark the eyes catch the laser light, bright enough for the bloom
export const eyeShineMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(4, 4, 4) })
for (const m of [kittenMaterial, eyeMaterial, eyeShineMaterial]) m.userData.shared = true

const MOUTH = '#5a3a40'
const EYE_RIM = '#1d1a17'
const PUPIL = '#15121a'

const _e = new THREE.Euler()
const _fur = new THREE.Color()
const _q = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)

// ---- coat ------------------------------------------------------------------
// Paints one face. `part` says which body part it is; positions are in the
// kitten's own space (facing +z, feet on y = 0).
function coatColour(g, part, p, n, J, seg, out) {
  const col = g.colours
  const bz = p.z
  const by = p.y - J.bodyY
  const hx = (p.x - J.head.x) / BIG_HEAD
  const hy = (p.y - J.head.y) / BIG_HEAD
  const hz = (p.z - J.head.z) / BIG_HEAD
  const under = (part === 'body' || part === 'chest') && n.y < -0.35
  const chest = (part === 'body' || part === 'chest') && bz > 0.07 && by < 0.03 && n.z > -0.2
  const paw = part === 'paw'
  const muzzle = part === 'muzzle'
  const blob = noise3(p.x * 9 + 3.1, p.y * 9, p.z * 9, g.noise)
  let c = col.base
  switch (g.pattern) {
    case 'solid':
      c = under || muzzle ? col.light : col.base
      break
    case 'tabby':
      if (part === 'body' && Math.sin(bz * 52 + Math.abs(p.x) * 14 + blob * 2) > 0.2) c = col.dark
      if (part === 'head' && hy > 0.035 && Math.sin(hz * 62 + 1) > 0.1) c = col.dark
      if (part === 'head' && hz > 0.06 && hy > 0.0 && Math.abs(Math.sin(hx * 75)) > 0.75) c = col.dark
      if ((part === 'leg' || part === 'haunch') && Math.sin(p.y * 70) > 0.4) c = col.dark
      if (part === 'tail') c = seg % 2 === 0 ? col.dark : col.base
      if (part === 'tailTip') c = col.dark
      if (under || muzzle || chest) c = col.light
      break
    case 'tuxedo':
      if (under || chest || paw || muzzle) c = col.white
      if (part === 'head' && Math.abs(hx) < 0.028 && hz > 0.05 && hy < 0.03) c = col.white
      break
    case 'bicolor':
      if (under || chest || paw || muzzle || (part === 'leg' && p.y < 0.1)) c = col.white
      if ((part === 'body' || part === 'haunch') && blob > 0.64) c = col.white
      // a white muzzle and chin, and a white throat
      if (part === 'head' && ((hz > 0.05 && hy < -0.03 && Math.abs(hx) < 0.075) || (hy < -0.07 && hz > -0.03))) c = col.white
      break
    case 'van':
      // white, with a patch of tabby on the crown and the backs of the ears
      c = col.white
      if ((part === 'head' && hy > 0.012 - Math.max(0, -hz) * 0.2 && hz < 0.115 && Math.abs(hx) < 0.075 + hy * 0.9) || (part === 'ear' && n.z < 0.3)) {
        c = Math.sin(hz * 70 + Math.abs(hx) * 30) > 0.3 ? col.patchDark : col.patch
      }
      if (part === 'tail' && seg >= 3) c = col.patch
      break
    case 'calico':
      c = col.white
      if (!(under || paw || muzzle || chest)) {
        if (blob > 0.58) c = col.patchA
        else if (blob < 0.38) c = col.patchB
      }
      if (part === 'tail' || part === 'tailTip') c = blob > 0.5 ? col.patchA : col.patchB
      break
    case 'masked': {
      // tortoiseshell and white with a black head: a white muzzle and chin
      // that sweep up one cheek, and a crooked stripe up that side of the nose
      // to between the eyes, all running down the throat to a white chest
      const m = noise3(p.x * 13, p.y * 13, p.z * 13, g.noise)
      c = m > 0.56 ? col.patchA : m > 0.5 ? '#7c4a2a' : col.patchB
      if (part === 'head' || part === 'ear') {
        c = col.patchB
        const cheek = hz > 0.03 && hy < -0.028 + Math.max(0, hx - 0.01) * 0.35 && hx > -0.06 && hx < 0.09
        const blaze = hz > 0.065 && hy < 0.045 && hx > -0.004 && hx < 0.038 - (hy + 0.03) * 0.3
        const throat = hy < -0.07 && hz > -0.03
        if (cheek || blaze || throat) c = col.white
      }
      if (muzzle || under || chest || paw || (part === 'leg' && p.y < 0.07)) c = col.white
      if (part === 'tail' || part === 'tailTip') c = seg % 2 ? col.patchA : col.patchB
      break
    }
    case 'tortie': {
      const m = noise3(p.x * 17, p.y * 17, p.z * 17, g.noise)
      c = m > 0.53 ? col.patchA : m > 0.46 ? '#7c4a2a' : col.patchB
      break
    }
    case 'point':
      if (part === 'ear' || paw || part === 'tailTip' || muzzle) c = col.points
      if (part === 'leg' && p.y < 0.11) c = col.points
      if (part === 'tail' && seg >= 2) c = col.points
      if (part === 'head' && hz > 0.045 && Math.hypot(hx * 0.9, hy + 0.025) < 0.07) c = col.points
      if (under) c = col.light
      break
    case 'spotted': {
      const s = noise3(p.x * 23, p.y * 23, p.z * 23, g.noise)
      if ((part === 'body' || part === 'haunch') && s > 0.63) c = col.dark
      if (part === 'leg' && s > 0.68) c = col.dark
      if (part === 'tail') c = seg % 2 === 0 ? col.dark : col.base
      if (under || muzzle || chest) c = col.light
      break
    }
  }
  if (part === 'ear' && col.ear) c = col.ear
  if (part === 'collar') c = g.collar
  out.copy(colour(c))
  if (part === 'ear' && n.z > 0.3 && !col.ear) out.lerp(colour(g.innerEar), 0.75)
  // a little fake occlusion: faces that look down are darker
  out.multiplyScalar(0.82 + 0.18 * (n.y * 0.5 + 0.5))
}

// ---- model -----------------------------------------------------------------
export function buildKitten(g, { shine = false } = {}) {
  const rand = makeRng((g.seed ^ 0x9e3779b9) >>> 0)
  const P = new Poly(rand, { skinned: true })
  const w = g.chonk
  const hs = g.head * BIG_HEAD
  const fluff = g.fluff ?? 0 // a long coat: rounder all over, a ruff, a flat face, a brush of a tail
  const L = LEG * g.legs
  const bodyY = L + 0.045
  const J = {
    bodyY,
    body: new THREE.Vector3(0, bodyY, 0),
    neck: new THREE.Vector3(0, bodyY + 0.075, 0.15),
    head: new THREE.Vector3(0, bodyY + 0.18, 0.185),
    shoulder: new THREE.Vector3(0.068 * w, L + 0.005, 0.105),
    hip: new THREE.Vector3(0.072 * w, L + 0.005, -0.115),
    tail: new THREE.Vector3(0, bodyY + 0.035, -0.215),
  }
  const ear = (sx) => new THREE.Vector3(sx * 0.08 * hs, J.head.y + 0.058 * hs, J.head.z - 0.012)
  J.earL = ear(1)
  J.earR = ear(-1)
  let seg = 0
  const paint = (part) => (p, n, out) => coatColour(g, part, p, n, J, seg, out)
  // one lock of long hair: a short wide cone from `at`, pointing along `dir`
  const tuft = (at, dir, len, r, part) => {
    dir.normalize()
    _q.setFromUnitVectors(UP, dir)
    _e.setFromQuaternion(_q)
    const c = at.clone().addScaledVector(dir, len * 0.5)
    P.cone(r, len, 4, { at: [c.x, c.y, c.z], rot: [_e.x, _e.y, _e.z], paint: paint(part), vary: 0.04 })
  }

  // torso: a lathe along the spine, so stripes come out as bands
  P.bone = BONE.body
  const profile = [
    [0, -0.235], [0.08, -0.215], [0.122, -0.16], [0.138, -0.085], [0.138, 0],
    [0.128, 0.07], [0.108, 0.128], [0.07, 0.17], [0, 0.185],
  ].map(([r, z]) => new THREE.Vector2(r, z))
  P.add(new THREE.LatheGeometry(profile, 8), {
    at: [0, bodyY, 0], rot: [Math.PI / 2, 0, 0], scale: [w, 1, 0.88], paint: paint('body'), vary: 0.035,
  })
  P.ico(0.086, 1, { at: [0, bodyY + 0.045, 0.12], scale: [w * 0.95, 0.95, 1], paint: paint('chest'), vary: 0.03 })

  // head
  P.bone = BONE.head
  const H = J.head
  P.ico(0.13, 2, { at: [H.x, H.y, H.z], scale: [(1.12 + 0.12 * fluff) * hs, (0.86 + 0.05 * fluff) * hs, hs], paint: paint('head'), vary: 0.02 })
  // round cheeks, two whisker pads, a button nose and a small smile
  for (const sx of [-1, 1]) {
    P.ico(0.052 * hs, 1, { at: [sx * 0.074 * hs, H.y - 0.048 * hs, H.z + 0.04 * hs], scale: [1.1, 0.85, 1], paint: paint('head'), vary: 0.02 })
    P.ico(0.03 * hs, 1, { at: [sx * 0.02 * hs, H.y - 0.05 * hs, H.z + (0.108 - 0.012 * fluff) * hs], scale: [1.05, 0.8, 0.9], paint: paint('muzzle'), vary: 0.01 })
    P.add(new THREE.TorusGeometry(0.0095 * hs, 0.0019 * hs, 4, 6, Math.PI), {
      at: [sx * 0.0095 * hs, H.y - 0.05 * hs, H.z + (0.135 - 0.012 * fluff) * hs], rot: [0.12, 0, Math.PI], color: MOUTH, vary: 0,
    })
  }
  // a long coat: full round jowls, and a bib of fur under the chin
  if (fluff > 0) {
    // and long hair: tufts that hang down and back off the cheeks
    for (const sx of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const a = -0.35 - i * 0.3
        const at = new THREE.Vector3(sx * Math.cos(a) * 0.15 * hs, Math.sin(a) * 0.11 * hs, -0.03 * hs).add(H)
        tuft(at, new THREE.Vector3(sx * Math.cos(a) * 0.8, -0.75, -0.25), (0.055 + 0.012 * (i % 2)) * hs * fluff, 0.03 * hs, 'head')
      }
    for (const sx of [-1, 1])
      P.ico(0.07 * hs * fluff, 1, { at: [sx * 0.1 * hs, H.y - 0.035 * hs, H.z - 0.02 * hs], scale: [0.9, 0.9, 0.8], paint: paint('head'), vary: 0.02 })
    P.bone = BONE.body
    P.ico(0.11 * fluff, 1, { at: [0, bodyY + 0.05, 0.14], scale: [w * 1.15, 0.95, 0.72], paint: paint('chest'), vary: 0.02 })
    // a shaggy ruff over the chest, and a fringe all along the belly and flanks
    for (let i = 0; i < 7; i++) {
      const x = (i / 6 - 0.5) * 0.2 * w
      tuft(new THREE.Vector3(x, bodyY - 0.02, 0.19), new THREE.Vector3(x * 2, -1, 0.35), (0.045 + 0.012 * (i % 2)) * fluff, 0.034, 'chest')
    }
    for (const sx of [-1, 1])
      for (let i = 0; i < 6; i++) {
        const z = 0.13 - i * 0.065
        tuft(new THREE.Vector3(sx * 0.11 * w, bodyY - 0.045, z), new THREE.Vector3(sx * 0.45, -1, -0.15), (0.045 + 0.01 * (i % 2)) * fluff, 0.032, 'body')
      }
    P.bone = BONE.head
  }
  P.ico(0.0115 * hs, 1, { at: [0, H.y - 0.035 * hs, H.z + (0.134 - 0.012 * fluff) * hs], scale: [1.25, 0.8, 0.8], color: g.nose, vary: 0 })

  // tufts in the ears
  if (fluff > 0)
    for (const at of [J.earL, J.earR]) tuft(at.clone().add(new THREE.Vector3(0, 0.025 * g.ears, 0.012)), new THREE.Vector3(0, 1, 0.5), 0.055 * g.ears * fluff, 0.016, 'chest')

  // ears: three-sided cones turned so one face looks forward (that face gets the pink)
  const eh = 0.16 * g.ears
  const er = 0.1 * g.ears
  for (const [sx, bone, at] of [[1, BONE.earL, J.earL], [-1, BONE.earR, J.earR]]) {
    P.bone = bone
    _e.set(-0.12, 0, -sx * 0.32)
    const centre = new THREE.Vector3(0, eh / 2, 0).applyEuler(_e).add(at)
    P.add(new THREE.ConeGeometry(er, eh, 3).rotateY(Math.PI), {
      at: [centre.x, centre.y, centre.z], rot: [_e.x, _e.y, _e.z], paint: paint('ear'), vary: 0.02,
    })
  }

  // a collar, round the neck under the chin, with a little bell
  if (g.collar) {
    P.bone = BONE.body
    const at = J.neck.clone()
    P.add(new THREE.TorusGeometry(0.1 * w, 0.021, 4, 16), { at: [0, at.y - 0.035, at.z + 0.012], rot: [Math.PI / 2 - 0.75, 0, 0], paint: paint('collar'), vary: 0.02 })
    P.ico(0.02, 1, { at: [0, at.y - 0.105, at.z + 0.085], color: '#e9c44a', vary: 0 })
  }

  // legs, with haunches on the back pair and a paw on each
  const legs = [[BONE.legFL, J.shoulder, 1], [BONE.legFR, J.shoulder, -1], [BONE.legBL, J.hip, 1], [BONE.legBR, J.hip, -1]]
  for (const [bone, j, sx] of legs) {
    P.bone = bone
    const x = sx * j.x
    P.cyl(0.042 * (1 + 0.3 * fluff), 0.037 * (1 + 0.3 * fluff), L, 6, { at: [x, j.y - L / 2, j.z], paint: paint('leg'), vary: 0.03 })
    P.ico(0.046, 1, { at: [x, 0.026, j.z + 0.014], scale: [1, 0.6, 1.2], paint: paint('paw'), vary: 0.02 })
    if (bone >= BONE.legBL)
      P.ico(0.062, 0, { at: [x * 1.06, j.y + 0.005, j.z - 0.005], scale: [0.85 * w, 1.1, 1.15], paint: paint('haunch'), vary: 0.03 })
  }

  // tail: five segments, straight up in the rest pose
  const segL = 0.068 * g.tail
  for (let s = 0; s < TAIL; s++) {
    P.bone = BONE.tail + s
    seg = s
    const r0 = (0.031 - s * 0.0034) * (1 + 0.9 * fluff)
    P.cyl(r0 - 0.0034, r0, segL * 1.18, 5, { at: [0, J.tail.y + s * segL + segL * 0.5, J.tail.z], paint: paint('tail'), vary: 0.03 })
    // a plume: tufts all round each segment, swept toward the tip
    if (fluff > 0)
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + s
        const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a))
        const at = out.clone().multiplyScalar(r0 * 0.8).add(new THREE.Vector3(0, J.tail.y + s * segL + segL * 0.4, J.tail.z))
        tuft(at, out.add(new THREE.Vector3(0, 0.9, 0)), 0.05 * fluff, 0.022, 'tail')
      }
  }
  seg = TAIL - 1
  P.ico(0.016 * (1 + 0.9 * fluff), 0, { at: [0, J.tail.y + TAIL * segL - 0.004, J.tail.z], paint: paint('tailTip'), vary: 0 })

  const geometry = P.build()

  // ---- skeleton
  const joints = [
    [-1, new THREE.Vector3()],
    [0, J.body],
    [1, J.neck],
    [2, J.earL],
    [2, J.earR],
    [1, new THREE.Vector3(J.shoulder.x, J.shoulder.y, J.shoulder.z)],
    [1, new THREE.Vector3(-J.shoulder.x, J.shoulder.y, J.shoulder.z)],
    [1, new THREE.Vector3(J.hip.x, J.hip.y, J.hip.z)],
    [1, new THREE.Vector3(-J.hip.x, J.hip.y, J.hip.z)],
  ]
  for (let s = 0; s < TAIL; s++) joints.push([s === 0 ? 1 : BONE.tail + s - 1, new THREE.Vector3(0, J.tail.y + s * segL, J.tail.z)])
  const bones = joints.map(([parent, at]) => {
    const bone = new THREE.Bone()
    const from = parent >= 0 ? joints[parent][1] : new THREE.Vector3()
    bone.position.copy(at).sub(from)
    return bone
  })
  joints.forEach(([parent], i) => parent >= 0 && bones[parent].add(bones[i]))
  bones[BONE.head].rotation.order = 'YXZ'

  const mesh = new THREE.SkinnedMesh(geometry, kittenMaterial)
  mesh.add(bones[0])
  mesh.bind(new THREE.Skeleton(bones))
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false

  // ---- eyes: unlit, curved to the face, on a pivot so a blink squashes them in
  // place. Big, low and wide apart, and nearly all pupil: that is most of what
  // makes a kitten look like a kitten (slit pupils make it look like a snake).
  const E = new Poly(rand)
  const R = new THREE.Vector3(0.13 * (1.12 + 0.12 * fluff) * hs, 0.13 * (0.86 + 0.05 * fluff) * hs, 0.13 * hs)
  const spots = [1, -1].map((sx) => {
    const normal = new THREE.Vector3(sx * 0.5, -0.1, 0.86).normalize()
    const side = new THREE.Vector3(0, 1, 0).cross(normal).normalize()
    return { sx, normal, side, up: normal.clone().cross(side) }
  })
  // a point on the face in this direction, `lift` times as far out as the fur
  const onFace = (dir, lift) => dir.multiplyScalar(lift / Math.sqrt((dir.x / R.x) ** 2 + (dir.y / R.y) ** 2 + (dir.z / R.z) ** 2))
  const pivotAt = onFace(spots[0].normal.clone(), 1).setX(0).add(H)
  const lids = new Poly(rand)
  for (const { sx, normal, side, up } of spots) {
    const iris = sx > 0 ? g.eyes.left : g.eyes.right
    // x, y and the radii are fractions of the head's size
    const es = g.eyeSize ?? 1
    const put = (x, y, rx, ry, lift, color, sides = 16) => {
      x *= es
      y *= es
      rx *= es
      ry *= es
      const geo = new THREE.CircleGeometry(1, sides)
      const at = geo.attributes.position
      for (let i = 0; i < at.count; i++) {
        const p = normal.clone().addScaledVector(side, x + at.getX(i) * rx).addScaledVector(up, y + at.getY(i) * ry)
        onFace(p, lift).add(H).sub(pivotAt)
        at.setXYZ(i, p.x, p.y, p.z)
      }
      E.add(geo, { color, vary: 0 })
    }
    put(0, 0, 0.235, 0.26, 1.02, EYE_RIM)
    put(0, 0, 0.217, 0.24, 1.035, '#' + colour(iris).clone().multiplyScalar(0.72).getHexString())
    put(0, 0, 0.18, 0.203, 1.05, PUPIL)
    put(-0.05, 0.08, 0.088, 0.095, 1.065, '#ffffff', 10)
    put(0.065, -0.085, 0.045, 0.045, 1.065, '#ffffff', 8)
    // closed, an eye is a happy curve, light on dark fur and dark on light
    coatColour(g, 'head', onFace(normal.clone(), 1).add(H), normal, J, 0, _fur)
    const lid = _fur.r * 0.3 + _fur.g * 0.6 + _fur.b * 0.1 < 0.08 ? '#d9c3a8' : EYE_RIM
    const arc = new THREE.RingGeometry(0.17, 0.215, 12, 1, Math.PI * 0.1, Math.PI * 0.8)
    const at = arc.attributes.position
    for (let i = 0; i < at.count; i++) {
      const p = normal.clone().addScaledVector(side, at.getX(i)).addScaledVector(up, at.getY(i) * 0.8 - 0.09)
      onFace(p, 1.035).add(H).sub(J.neck)
      at.setXYZ(i, p.x, p.y, p.z)
    }
    lids.add(arc, { color: lid, vary: 0 })
  }
  const eyesMesh = new THREE.Mesh(E.build(), shine ? eyeShineMaterial : eyeMaterial)
  const eyes = new THREE.Object3D()
  eyes.position.copy(pivotAt).sub(J.neck)
  eyes.add(eyesMesh)
  const closed = new THREE.Mesh(lids.build(), eyeMaterial)
  closed.visible = false
  eyesMesh.geometry.addEventListener('dispose', () => closed.geometry.dispose())
  bones[BONE.head].add(eyes, closed)

  return {
    mesh,
    bones,
    rest: bones.map((b) => b.position.clone()),
    eyes,
    closed,
    eyesMesh,
    joints: J,
    setShine(on) {
      eyesMesh.material = on ? eyeShineMaterial : eyeMaterial
    },
  }
}

// ---- poses -----------------------------------------------------------------
// The numbers a pose is made of. The kitten's brain moves these toward
// targets every frame; poseKitten turns them into bone rotations.
export function newPose() {
  return {
    time: 0, phase: 0, stride: 0, run: 0,
    sit: 0, loaf: 0, crouch: 0, arch: 0, swim: 0, sleep: 0, eat: 0, groom: 0,
    air: 0, squash: 0, wiggle: 0, swat: 0, shake: 0, meow: 0,
    lookYaw: 0, lookPitch: 0, tilt: 0,
    earFlat: 0, twitchL: 0, twitchR: 0,
    blink: 0, eyesClosed: 0, breath: 0,
    tailUp: 0.4, tailWag: 0.15, tailSway: 0, tailCurl: 0, tailPuff: 0,
    // on the menu's scratching post (see poseKitten)
    hang: 0, cling: 0, climb: 0, kick: 0, bat: 0,
  }
}

const LEG_TROT = [0, Math.PI, Math.PI, 0]
const LEG_RUN = [0, 0.4, Math.PI, Math.PI + 0.4]

export function poseKitten(rig, a) {
  const b = rig.bones
  const r = rig.rest
  const t = a.time
  const settle = Math.max(a.sit, a.loaf, a.swim)
  const stride = a.stride * (1 - settle)

  // on a post the kitten is turned nose-up by whoever places it, so "along
  // the spine" is up: squash runs that way, and the limbs reach and grip
  const post = clamp(a.hang + a.cling, 0, 1)

  // root: bob, crouch, settling down, squash and stretch
  const bob = Math.abs(Math.sin(a.phase)) * 0.018 * stride * (1 - a.run * 0.6) + Math.max(0, Math.sin(a.phase * 2)) * 0.016 * a.run * stride
  const rootY = (bob - 0.05 * a.crouch - 0.03 * a.sit - (LEG - 0.082) * a.loaf - 0.17 * a.swim + 0.035 * a.arch) * (1 - post)
  b[0].position.set(r[0].x, r[0].y + rootY, r[0].z)
  const sq = clamp(a.squash, -0.4, 0.4)
  b[0].scale.set(1 + sq * 0.5, 1 - sq * (1 - post) + sq * 0.5 * post, 1 + sq * 0.5 * (1 - post) - sq * post)
  b[0].rotation.set(0, Math.sin(t * 26) * 0.08 * a.wiggle, Math.sin(t * 40) * 0.28 * a.shake)

  // body
  const sitTilt = -0.62 * a.sit
  const gallop = Math.sin(a.phase + 0.6) * 0.13 * a.run * stride
  b[1].rotation.set(sitTilt + gallop + 0.12 * a.crouch - 0.06 * a.swim, 0, 0)
  const breathe = Math.sin(a.breath) * 0.02 * (0.4 + a.loaf + a.sleep)
  b[1].scale.set(1 + breathe * 0.5, 1 + breathe + 0.2 * a.arch, 1 + 0.08 * a.hang)
  b[1].position.set(r[1].x, r[1].y + 0.02 * a.arch, r[1].z)

  // legs
  const amp = 0.78 * stride
  const tuck = 1 - 0.82 * a.loaf
  for (let k = 0; k < 4; k++) {
    const leg = b[BONE.legFL + k]
    const front = k < 2
    const off = LEG_TROT[k] + (LEG_RUN[k] - LEG_TROT[k]) * a.run
    let rx = Math.sin(a.phase + off) * amp
    let sy = tuck * (1 - 0.3 * a.crouch) * (1 + 0.1 * a.arch)
    if (front) {
      rx += 0.62 * a.sit - 0.12 * a.crouch - 0.9 * a.air
      sy *= 1 + 0.22 * a.sit
      if (k === 0) rx -= 1.5 * a.swat + 1.3 * a.groom
    } else {
      rx += -0.7 * a.sit - 0.12 * a.crouch + 0.95 * a.air
      sy *= 1 - 0.1 * a.sit
    }
    rx += Math.sin(t * 13 + k * 1.6) * 0.65 * a.swim
    let rz = k === 0 ? -0.25 * a.groom : 0
    if (post > 0) {
      // claw over claw: each pair takes turns, the front ones opposite the back
      const step = Math.sin(a.climb + (k % 2) * Math.PI + (front ? 0 : Math.PI * 0.5))
      const w = post > 0 ? a.hang / post : 0
      let hx
      let hs
      if (front) {
        // hanging: arms stretched straight up, paws curled over the rim; clinging: up and into the rope
        hx = (-1.4 + 0.18 * step) * w + (-1.15 + 0.38 * step) * (1 - w)
        hs = (1.28 * w + (0.92 + 0.1 * step) * (1 - w)) * ARM_REACH
      } else {
        // hanging: legs dangle and kick; clinging: bent, feet in the rope below
        const kick = Math.sin(t * 2.6 + k * Math.PI) * a.kick
        hx = (1.4 + 0.5 * kick) * w + (0.95 - 0.35 * step) * (1 - w)
        hs = (1 - 0.15 * Math.max(0, kick)) * w + 0.86 * (1 - w)
      }
      rx = rx * (1 - post) + hx * post
      sy = sy * (1 - post) + hs * post
      // a swipe at the feather toy: one front paw lets go and sweeps sideways
      if (k === 0 && a.bat > 0) {
        rx = rx * (1 - a.bat) + -1.25 * a.bat
        rz += 0.95 * a.bat
      }
    }
    leg.rotation.set(rx, 0, rz)
    leg.scale.set(1, Math.max(0.08, sy), 1)
  }

  // head: look where it is told, stay level when the body tilts
  const head = b[BONE.head]
  let pitch = a.lookPitch - sitTilt - gallop * 0.6 - 0.12 * a.crouch
  pitch += 0.42 * a.sleep + 0.95 * a.eat + 0.55 * a.groom - 0.35 * a.swim - 0.25 * a.meow
  const yaw = clamp(a.lookYaw, -1.15, 1.15) + 0.45 * a.groom
  const tilt = a.tilt + 0.35 * a.sleep + 0.2 * a.groom
  head.rotation.set(pitch, yaw, tilt)
  head.position.set(r[2].x, r[2].y - 0.03 * a.sleep - 0.01 * a.loaf, r[2].z + 0.03 * a.eat - 0.015 * a.sleep)

  // ears
  for (const [i, sx, tw] of [[BONE.earL, 1, a.twitchL], [BONE.earR, -1, a.twitchR]]) {
    b[i].rotation.set(-0.75 * a.earFlat, 0, sx * (-0.55 * a.earFlat - 0.45 * tw))
  }

  // eyes
  const shut = clamp(Math.max(a.blink, a.eyesClosed), 0, 1)
  rig.eyes.scale.y = 1 - 0.9 * shut
  rig.closed.visible = shut > 0.7
  rig.eyes.visible = !rig.closed.visible

  // tail: a resting curve, a happy question mark, wrapped around when settled
  const up = clamp(a.tailUp, 0, 1)
  const curl = clamp(Math.max(a.tailCurl, a.loaf, a.sit * 0.8), 0, 1)
  const puff = 1 + 0.75 * a.tailPuff
  for (let s = 0; s < TAIL; s++) {
    const bone = b[BONE.tail + s]
    let rx
    if (s === 0) rx = -1.05 + 0.75 * up
    else rx = 0.12 + (s >= 3 ? 0.3 * up : 0.06 * up)
    // settled: lie back along the ground and wrap round the side
    if (s === 0) rx = rx * (1 - curl) + (-1.95) * curl
    else if (s === 1) rx = rx * (1 - curl) + 0.55 * curl
    else rx = rx * (1 - curl) + 0.05 * curl
    rx = rx * (1 - a.tailPuff) + (s === 0 ? -0.15 : 0.02) * a.tailPuff
    rx = rx * (1 - a.swim) + (s === 0 ? -1.5 : 0.04) * a.swim
    // on the post the tail hangs straight down the spine and swings
    rx = rx * (1 - post) + (s === 0 ? -1.45 : 0.07) * post
    const wag = Math.sin(t * (3 + a.tailWag * 6) - s * 0.75) * a.tailWag * (0.25 + s * 0.12)
    const rz = wag + a.tailSway * (0.2 + s * 0.08) + (s > 0 ? curl * 0.5 : 0)
    bone.rotation.set(rx, 0, rz)
    // the bones are chained, so the puff goes on the first and the rest inherit it
    if (s === 0) bone.scale.set(puff, 1, puff)
  }
}

// Turn the head toward a point in the world, crown up. Runs after poseKitten
// and blends over the head it set, so it works in any pose, including nose-up
// on a post. `reach` is how far round from the way the kitten faces it may
// turn (leave it out on the post, where "ahead" is straight up).
const _to = new THREE.Vector3()
const _side = new THREE.Vector3()
const _up = new THREE.Vector3()
const _basis = new THREE.Matrix4()
const _look = new THREE.Quaternion()
const _base = new THREE.Quaternion()
export function aimHead(rig, target, amount = 1, reach = null) {
  const head = rig.bones[BONE.head]
  head.parent.updateWorldMatrix(true, false)
  head.parent.localToWorld(_to.copy(head.position))
  _to.subVectors(target, _to)
  if (_to.lengthSq() < 1e-8) return
  _to.normalize()
  if (reach !== null) {
    rig.mesh.getWorldQuaternion(_base)
    _to.applyQuaternion(_look.copy(_base).invert())
    const yaw = clamp(Math.atan2(_to.x, _to.z), -reach, reach)
    const pitch = clamp(Math.asin(clamp(_to.y, -1, 1)), -0.4, 0.5)
    _to.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).applyQuaternion(_base)
  }
  _side.set(0, 1, 0).cross(_to)
  if (_side.lengthSq() < 1e-6) return
  _side.normalize()
  _basis.makeBasis(_side, _up.crossVectors(_to, _side), _to)
  _look.setFromRotationMatrix(_basis).premultiply(head.parent.getWorldQuaternion(_base).invert())
  head.quaternion.slerp(_look, amount)
}

// A sitting pose for adoption-card portraits.
export function portraitPose(seed) {
  const rng = makeRng(seed)
  const a = newPose()
  a.sit = 1
  a.tailCurl = 1
  a.tailUp = 0.2
  a.tailWag = 0
  a.tilt = rng.range(-0.28, 0.28)
  a.lookYaw = rng.range(-0.25, 0.25)
  a.lookPitch = -0.08
  a.time = rng.range(0, 10)
  return a
}
