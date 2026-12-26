import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export type Where = 'home' | 'gate' | 'desk'
export type Lamp = 'off' | 'work' | 'ok' | 'bad'
export interface Look { where: Where; lamps: Lamp[]; coins: boolean }
const DESK = 0.945, ORANGE = 0xff4b0a
const DESKS = [[4.3, 2.75, 0.5], [5.1, 0.95, 1.0], [4.5, -0.9, 0.3], [5.3, -2.7, 0.9]] as const

/** The tube post. Everything it does is told to it; it holds no state about payments. */
export function makePost(box: HTMLElement, tags: (HTMLElement | null)[]) {
  const gl = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  gl.toneMapping = T.NeutralToneMapping; gl.toneMappingExposure = 1.02; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap
  gl.domElement.setAttribute('aria-hidden', 'true'); box.prepend(gl.domElement)
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, 0.1, 80), pm = new T.PMREMGenerator(gl), env = pm.fromScene(new RoomEnvironment(), 0.03).texture
  scene.environment = env; scene.environmentIntensity = 0.75
  const key = new T.DirectionalLight(0xfff4e8, 2.1); key.position.set(-2.5, 9, 13); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 11
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 7, bottom: -7, near: 1, far: 30 }); scene.add(key)
  const root = new T.Group(); scene.add(root)
  const steel = new T.MeshStandardMaterial({ color: 0xc9ced4, metalness: 1, roughness: 0.2 }), enamel = new T.MeshPhysicalMaterial({ color: 0xfbfbf9, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2 }), dark = new T.MeshStandardMaterial({ color: 0x23252a, roughness: 0.55, metalness: 0.3 })
  const orange = new T.MeshPhysicalMaterial({ color: ORANGE, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 }), gold = new T.MeshStandardMaterial({ color: 0xf2b632, metalness: 1, roughness: 0.24 })
  const clear = (face: number, edge: number) => { // see-through when faced, solid at the edge, like acrylic
    const m = new T.MeshPhysicalMaterial({ color: 0x9db4c2, roughness: 0.05, metalness: 0, clearcoat: 1, transparent: true, depthWrite: false, envMapIntensity: 1.3 })
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n diffuseColor.a = mix(${face.toFixed(2)}, ${edge.toFixed(2)}, pow(1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.6));`) }
    m.customProgramCacheKey = () => `clear${face}${edge}`; return m
  }
  const glass = clear(0.05, 0.8), pane = clear(0.34, 0.9)
  const add = (g: T.BufferGeometry, m: T.Material, p: T.Object3D, cast = true) => { const o = new T.Mesh(g, m); o.castShadow = cast; o.receiveShadow = m !== glass && m !== pane; p.add(o); return o }

  const wall = add(new T.PlaneGeometry(60, 40), new T.ShadowMaterial({ opacity: 0.1 }), root, false); wall.position.z = -1.9; wall.receiveShadow = true
  // Dispatch cabinet
  const cab = new T.Group(); cab.position.set(-4.7, 0, 0); root.add(cab)
  add(new RoundedBoxGeometry(1.5, 5.3, 1.7, 6, 0.24), enamel, cab)
  add(new RoundedBoxGeometry(0.16, 4.5, 1.16, 4, 0.07), dark, cab).position.set(0.73, 0, 0)
  const dial = add(new T.CylinderGeometry(0.36, 0.36, 0.16, 48), steel, cab); dial.rotation.x = Math.PI / 2; dial.position.set(-0.1, 1.55, 0.87)
  const cap = add(new T.CylinderGeometry(0.2, 0.22, 0.22, 48), orange, cab); cap.rotation.x = Math.PI / 2; cap.position.set(-0.1, 1.55, 0.95)
  for (let i = 0; i < 5; i++) add(new RoundedBoxGeometry(0.72, 0.05, 0.05, 2, 0.02), dark, cab).position.set(-0.1, -1.1 - i * 0.17, 0.85)

  const ring = new T.TorusGeometry(0.335, 0.055, 14, 44), collar = new T.CylinderGeometry(0.37, 0.37, 0.2, 40, 1, true), up = new T.Vector3(0, 0, 1), yUp = new T.Vector3(0, 1, 0)
  const curves = DESKS.map(([x, y, z], i) => {
    const h = (1.5 - i) * 1.18, g = (1.5 - i) * 1.3
    return new T.CatmullRomCurve3([[-4.05, h, 0], [-3.1, h, 0], [-1.9, g + 0.12, 0.05], [-0.7, g, 0], [0, g, 0], [0.7, g, 0], [1.9, (g + y) / 2 + (i % 2 ? -0.1 : 0.16), z * 0.55 + (i % 2 ? 0.5 : -0.35)], [x - 1.5, y, z], [x - 0.42, y, z]].map(p => new T.Vector3(...p as [number, number, number])), false, 'centripetal')
  })
  const lamps: T.MeshStandardMaterial[] = [], desks: T.Vector3[] = []
  curves.forEach((c, i) => {
    add(new T.TubeGeometry(c, 150, 0.31, 28), glass, root, false).renderOrder = 3
    for (const u of [0.13, 0.31, 0.64, 0.8, 0.93]) { const p = c.getPointAt(u), t = c.getTangentAt(u), r = add(ring, steel, root, false); r.position.copy(p); r.quaternion.setFromUnitVectors(up, t) }
    const mouth = add(collar, steel, root); mouth.position.copy(c.getPointAt(0.012)); mouth.quaternion.setFromUnitVectors(yUp, c.getTangentAt(0.01))
    const [x, y, z] = DESKS[i], d = new T.Group(); d.position.set(x, y, z); root.add(d); desks.push(new T.Vector3(x + 0.66, y, z + 0.4))
    add(new RoundedBoxGeometry(0.95, 1.12, 1.12, 5, 0.17), enamel, d); add(collar, steel, d).rotation.z = Math.PI / 2; d.children[1].position.x = -0.48
    const lamp = new T.MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.35, emissive: 0x000000 }); lamps.push(lamp)
    add(new RoundedBoxGeometry(0.44, 0.13, 0.08, 3, 0.04), lamp, d).position.set(0, 0.28, 0.56); add(new RoundedBoxGeometry(0.6, 0.06, 0.06, 2, 0.02), dark, d).position.set(0, -0.22, 0.56)
  })
  // One gate across all four tubes
  const gateX = curves[0].getPointAt(0.52).x, gate = new T.Group(); gate.position.x = gateX; root.add(gate)
  const frame = new RoundedBoxGeometry(0.3, 0.94, 0.94, 4, 0.12)
  curves.forEach((_, i) => { const y = (1.5 - i) * 1.3; for (const s of [-1, 1]) { const r = add(ring, steel, root, false); r.position.set(gateX + s * 0.2, y, 0); r.rotation.y = Math.PI / 2; r.scale.setScalar(1.12) }
    const blade = add(new T.CylinderGeometry(0.29, 0.29, 0.07, 40), orange, gate); blade.rotation.z = Math.PI / 2; blade.position.y = y; add(new T.CylinderGeometry(0.05, 0.05, 0.5, 16), steel, gate).position.set(0, y + 0.42, 0); add(new T.CylinderGeometry(0.05, 0.05, 0.42, 16), steel, gate).position.set(0, y + 0.62, 0.21); gate.children[gate.children.length - 1].rotation.x = Math.PI / 2 }); frame.dispose()
  add(new T.CylinderGeometry(0.075, 0.075, 5.1, 24), steel, gate).position.set(0, 0.62, 0.42); const grip = add(new T.SphereGeometry(0.23, 36, 24), orange, gate); grip.position.set(0, 3.25, 0.42)
  // Every capsule stops at the same distance from the gate, whatever the length of its tube.
  const uAt = (c: T.CatmullRomCurve3, x: number) => { let lo = 0, hi = 1; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (c.getPointAt(m).x < x) lo = m; else hi = m } return lo }
  const homes = curves.map(c => uAt(c, -3.42)), gates = curves.map(c => uAt(c, gateX - 0.68)), pass = curves.map(c => uAt(c, gateX + 0.1))
  // Capsules
  const dome = new T.SphereGeometry(0.225, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), shell = new T.CylinderGeometry(0.215, 0.215, 0.44, 36, 1, true), band = new T.CylinderGeometry(0.245, 0.245, 0.1, 36), coin = new T.CylinderGeometry(0.165, 0.165, 0.055, 40), coins: T.Mesh[] = []
  const caps = curves.map(() => { const g = new T.Group(); root.add(g); for (const s of [1, -1]) { const e = add(dome, orange, g); e.position.y = s * 0.25; if (s < 0) e.rotation.x = Math.PI; add(band, orange, g).position.y = s * 0.23 } add(shell, pane, g, false).renderOrder = 2; const c = add(coin, gold, g); c.rotation.x = Math.PI / 2; coins.push(c); return g })

  const mq = matchMedia('(prefers-reduced-motion: reduce)'), at = homes.slice(), vel = curves.map(() => 0), ptr = { x: 0, y: 0, sx: 0, sy: 0 }
  let look: Look = { where: 'home', lamps: ['off', 'off', 'off', 'off'], coins: true }, lift = 0, raf = 0, before = 0, seen = true, W = 1, H = 1, dead = false
  const COLOR: Record<Lamp, [number, number]> = { off: [0xb9bec4, 0], work: [ORANGE, 1], ok: [0x12a066, 0.75], bad: [0xc4122f, 0.9] }, v = new T.Vector3()
  const draw = (now: number) => {
    raf = 0; const still = mq.matches, dt = Math.min(0.04, (now - before) / 1000 || 0.016), s = now / 1000; before = now
    const through = look.where === 'desk'; lift += ((through ? 1 : 0) - lift) * (still ? 1 : 1 - Math.exp(-dt * 9)); if (!through && at.some((a, i) => a > pass[i])) lift = Math.max(lift, 0.98)
    gate.position.y = lift * 0.72
    const goals = look.where === 'home' ? homes : look.where === 'gate' ? gates : homes.map(() => DESK)
    at.forEach((_, i) => {
      const goal = goals[i]
      if (still) at[i] = goal; else { const far = goal - at[i], max = through && lift < 0.8 ? 0 : 0.62; vel[i] += (Math.max(-max, Math.min(max, far * 4.2)) - vel[i]) * (1 - Math.exp(-dt * (7 - i * 0.5))); at[i] += vel[i] * dt }
      const u = Math.max(0.01, Math.min(0.985, at[i])), g = caps[i]; g.position.copy(curves[i].getPointAt(u)); if (!still && look.where === 'gate' && Math.abs(goal - at[i]) < 0.01) g.position.x += Math.sin(s * 9 + i * 2) * 0.008
      g.quaternion.setFromUnitVectors(yUp, curves[i].getTangentAt(u)); coins[i].visible = look.coins; coins[i].rotation.z = still ? 0 : s * 0.9 + i
      const [c, e] = COLOR[look.lamps[i]], l = lamps[i]; l.color.setHex(c); l.emissive.setHex(e ? c : 0); l.emissiveIntensity = look.lamps[i] === 'work' && !still ? 0.55 + 0.55 * Math.sin(s * 7) : e
    })
    ptr.sx += (ptr.x - ptr.sx) * 0.05; ptr.sy += (ptr.y - ptr.sy) * 0.05
    root.rotation.set(0.1 + ptr.sy * 0.07 + (still ? 0 : Math.sin(s * 0.4) * 0.008), -0.3 + ptr.sx * 0.12 + (still ? 0 : Math.sin(s * 0.3) * 0.018), 0); root.updateMatrixWorld()
    gl.render(scene, cam)
    desks.forEach((p, i) => { const el = tags[i]; if (!el) return; v.copy(p).applyMatrix4(root.matrixWorld).project(cam); const narrow = W < 620, x = (v.x * 0.5 + 0.5) * W, y = (0.5 - v.y * 0.5) * H; el.style.transform = narrow ? 'none' : `translate(${Math.min(W - el.offsetWidth - 8, x + 6)}px,${y - el.offsetHeight / 2}px)`; el.style.opacity = '1' })
    if (seen && !still && !dead) raf = requestAnimationFrame(draw)
  }
  const kick = () => { if (!raf && !dead) { before = performance.now(); raf = requestAnimationFrame(draw) } }
  const size = () => {
    W = box.clientWidth; H = box.clientHeight; const d = Math.min(W < 620 ? 1.75 : 2, devicePixelRatio || 1); gl.setPixelRatio(d); gl.setSize(W, H); cam.aspect = W / H
    const wide = W < 620 ? 12 : 14.1, tall = 8.4, f = 2 * Math.tan((cam.fov * Math.PI) / 360); cam.position.set(W < 620 ? 0.35 : 1.1, 0.1, Math.max(tall / f, wide / f / cam.aspect)); cam.lookAt(cam.position.x, 0.1, 0); cam.updateProjectionMatrix(); kick()
  }
  const move = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; ptr.x = (e.clientX / innerWidth) * 2 - 1; ptr.y = (e.clientY / innerHeight) * 2 - 1 }
  const ro = new ResizeObserver(size), io = new IntersectionObserver(x => { seen = x[x.length - 1].isIntersecting; if (seen) kick() })
  ro.observe(box); io.observe(box); addEventListener('pointermove', move); mq.addEventListener('change', kick); size()
  return {
    set(l: Look) { look = l; kick() },
    stop() { dead = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); removeEventListener('pointermove', move); mq.removeEventListener('change', kick); scene.traverse(o => { const m = o as T.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as T.Material).dispose() } }); env.dispose(); pm.dispose(); gl.dispose(); gl.domElement.remove() },
  }
}
