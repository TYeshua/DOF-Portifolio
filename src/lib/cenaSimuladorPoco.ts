import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { calcularFisicaPoco, POCO_CONFIG, type EntradasPoco, type TelemetriaPoco } from './fisicaPoco'
import type { Tema } from './tema'

export type VistaSimulador = 'hero' | 'rigRiser' | 'bopStack' | 'casings' | 'linerSal' | 'bha' | 'geology'

export type RotuloProjetado = {
  id: string
  titulo: string
  sub: string
  sx: number
  sy: number
  lx: number
  ly: number
  visivel: boolean
}

export type EstadoCenaSimulador = {
  vista: VistaSimulador
  tituloModo: string
  subModo: string
  legendaTour: string
  tourAtivo: boolean
  tourTempo: number
  tourDuracao: number
  beatIdx: number
  explode: number
  cutaway: number
  telemetria: TelemetriaPoco
  rotulos: RotuloProjetado[]
}

export type ControladorSimuladorPoco = {
  setEntradas: (e: EntradasPoco) => void
  setTema: (t: Tema) => void
  irParaVista: (vista: VistaSimulador, porTour?: boolean) => void
  setExplodido: (norm: number) => void
  setCorte: (norm: number) => void
  setFluxo: (v: boolean) => void
  setGeologia: (v: boolean) => void
  setRotulos: (v: boolean) => void
  setRotacao: (v: boolean) => void
  setTourAtivo: (v: boolean) => void
  setTourTempo: (seg: number) => void
  irParaBeat: (idx: number) => void
  redimensionar: () => void
  destruir: () => void
}

export type OpcoesCenaPoco = {
  entradasIniciais: EntradasPoco
  temaInicial: Tema
  aoAtualizar: (estado: EstadoCenaSimulador) => void
}

export const BEATS_TOUR = [
  { start: 0, end: 4.8, vista: 'hero' as VistaSimulador, explode: 0.0, cutaway: 1.0, rotulo: '01 Geral', caption: '01 Visão geral · poço vertical Pré-Sal' },
  { start: 4.8, end: 9.6, vista: 'rigRiser' as VistaSimulador, explode: 0.88, cutaway: 1.0, rotulo: '02 Riser', caption: '02 Semissub DP-3 & riser 21" bipartido' },
  { start: 9.6, end: 14.4, vista: 'bopStack' as VistaSimulador, explode: 1.0, cutaway: 1.0, rotulo: '03 BOP 15K', caption: '03 Desmontagem BOP 15K · LMRP + 8 bonnets' },
  { start: 14.4, end: 19.2, vista: 'casings' as VistaSimulador, explode: 0.9, cutaway: 1.0, rotulo: '04 Corte', caption: '04 Corte telescópico · 5 revestimentos' },
  { start: 19.2, end: 24.0, vista: 'linerSal' as VistaSimulador, explode: 0.78, cutaway: 1.0, rotulo: '05 Liner 7"', caption: '05 Liner Hanger 7", packer & zona de sal' },
  { start: 24.0, end: 28.8, vista: 'bha' as VistaSimulador, explode: 1.0, cutaway: 1.0, rotulo: '06 BHA/PDC', caption: '06 Teardown MWD eletrônica · PDM · PDC 7L' },
] as const

export const DURACAO_TOUR = 28.8

const DEPTH_STOPS = [
  { md: 0, y: 20.0 },
  { md: 2100, y: 9.5 },
  { md: 2820, y: 1.5 },
  { md: 3580, y: -6.5 },
  { md: 4220, y: -15.0 },
  { md: 4650, y: -23.5 },
] as const

function depthToY(md: number): number {
  const m = Math.max(0, Math.min(POCO_CONFIG.TD_PADRAO, md))
  for (let i = 0; i < DEPTH_STOPS.length - 1; i++) {
    const a = DEPTH_STOPS[i]
    const b = DEPTH_STOPS[i + 1]
    if (m <= b.md) {
      const f = (m - a.md) / (b.md - a.md)
      return a.y + f * (b.y - a.y)
    }
  }
  return DEPTH_STOPS[DEPTH_STOPS.length - 1].y
}

function buildThickHalfShell(yTop: number, yBot: number, rOut: number, rIn: number, isFrontHalf: boolean, radialSteps = 22): THREE.BufferGeometry {
  const startAng = isFrontHalf ? -Math.PI * 0.5 : Math.PI * 0.5
  const endAng = isFrontHalf ? Math.PI * 0.5 : Math.PI * 1.5

  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []

  const pushWall = (radius: number, invert: boolean) => {
    const base = positions.length / 3
    for (let row = 0; row < 2; row++) {
      const y = row === 0 ? yTop : yBot
      for (let j = 0; j <= radialSteps; j++) {
        const a = startAng + (j / radialSteps) * (endAng - startAng)
        const sx = Math.sin(a)
        const cz = Math.cos(a)
        positions.push(sx * radius, y, cz * radius)
        const s = invert ? -1 : 1
        normals.push(sx * s, 0, cz * s)
      }
    }
    const stride = radialSteps + 1
    for (let j = 0; j < radialSteps; j++) {
      const a = base + j
      const b = base + stride + j
      const c = base + stride + j + 1
      const d = base + j + 1
      if (!invert) indices.push(a, b, d, b, c, d)
      else indices.push(a, d, b, b, d, c)
    }
  }

  pushWall(rOut, false)
  pushWall(rIn, true)

  const pushCutFace = (angle: number, flip: boolean) => {
    const base = positions.length / 3
    const sx = Math.sin(angle)
    const cz = Math.cos(angle)
    const nx = flip ? -cz : cz
    const nz = flip ? sx : -sx
    positions.push(sx * rOut, yTop, cz * rOut, sx * rIn, yTop, cz * rIn, sx * rOut, yBot, cz * rOut, sx * rIn, yBot, cz * rIn)
    for (let k = 0; k < 4; k++) normals.push(nx, 0, nz)
    if (!flip) indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
    else indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3)
  }

  pushCutFace(startAng, false)
  pushCutFace(endAng, true)

  const pushCap = (yPos: number, up: boolean) => {
    const base = positions.length / 3
    const ny = up ? 1 : -1
    for (let j = 0; j <= radialSteps; j++) {
      const a = startAng + (j / radialSteps) * (endAng - startAng)
      const sx = Math.sin(a)
      const cz = Math.cos(a)
      positions.push(sx * rOut, yPos, cz * rOut, sx * rIn, yPos, cz * rIn)
      normals.push(0, ny, 0, 0, ny, 0)
    }
    for (let j = 0; j < radialSteps; j++) {
      const a = base + j * 2
      const b = a + 1
      const c = base + (j + 1) * 2
      const d = c + 1
      if (up) indices.push(a, c, b, b, c, d)
      else indices.push(a, b, c, b, d, c)
    }
  }

  pushCap(yTop, true)
  pushCap(yBot, false)

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geo.setIndex(indices)
  return geo
}

declare global {
  interface Window {
    __SIM_POCO?: {
      pronto: boolean
      pose: (vista: VistaSimulador, explode: number, cut: number, tema?: Tema) => void
    }
  }
}

export function criarCenaSimuladorPoco(canvas: HTMLCanvasElement, opcoes: OpcoesCenaPoco): ControladorSimuladorPoco {
  const scene = new THREE.Scene()
  const initW = Math.max(240, canvas.clientWidth || 380)
  const initH = Math.max(220, canvas.clientHeight || 340)

  const camera = new THREE.PerspectiveCamera(38, initW / initH, 0.1, 320)
  camera.position.set(25.0, 2.0, 62.0)

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setSize(initW, initH, false)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.06

  let envRT: THREE.WebGLRenderTarget | null = null
  try {
    const pmrem = new THREE.PMREMGenerator(renderer)
    const roomEnv = new RoomEnvironment()
    envRT = pmrem.fromScene(roomEnv, 0.04)
    scene.environment = envRT.texture
    roomEnv.dispose()
    pmrem.dispose()
  } catch {
    /* fallback sem PMREM */
  }

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.07
  controls.minDistance = 2.6
  controls.maxDistance = 125
  controls.target.set(0, -1.2, 0)

  // Iluminação de estúdio adaptável a tema escuro e claro
  const hemiLight = new THREE.HemisphereLight(0xfffaf4, 0x26262a, 1.05)
  scene.add(hemiLight)

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.55)
  keyLight.position.set(28, 42, 32)
  keyLight.castShadow = true
  keyLight.shadow.mapSize.set(1024, 1024)
  keyLight.shadow.camera.near = 4
  keyLight.shadow.camera.far = 140
  keyLight.shadow.camera.left = -28
  keyLight.shadow.camera.right = 28
  keyLight.shadow.camera.top = 34
  keyLight.shadow.camera.bottom = -34
  keyLight.shadow.bias = -0.0004
  keyLight.shadow.radius = 2.6
  scene.add(keyLight)

  const rimLight = new THREE.DirectionalLight(0xffcfb3, 0.92)
  rimLight.position.set(-30, 18, -26)
  scene.add(rimLight)

  const fillLight = new THREE.DirectionalLight(0xbbe6ff, 0.58)
  fillLight.position.set(16, -24, 18)
  scene.add(fillLight)

  const seaY = depthToY(0)
  const seabedY = depthToY(POCO_CONFIG.LDA)
  const tdY = depthToY(POCO_CONFIG.TD_PADRAO)

  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.16 })
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(68, 68), shadowMat)
  shadowPlane.rotation.x = -Math.PI / 2
  shadowPlane.position.set(0, tdY - 1.0, 0)
  shadowPlane.receiveShadow = true
  scene.add(shadowPlane)

  // Paleta Industrial Teardown adaptada ao portfólio:
  // Laranja Segurança #ff5500 + Branco Cerâmico + Grafite + Aço/Cromo + Ciano funcional p/ fluidos
  const MAT = {
    ceramic: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.34, metalness: 0.08 }),
    ceramicTint: new THREE.MeshStandardMaterial({ color: 0xe3ddd1, roughness: 0.38, metalness: 0.08 }),
    graphite: new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.40, metalness: 0.56 }),
    graphiteDeep: new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.34, metalness: 0.66 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x9aa3b2, roughness: 0.24, metalness: 0.88 }),
    steelBright: new THREE.MeshStandardMaterial({ color: 0xd2d7e0, roughness: 0.20, metalness: 0.90 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe8ecf2, roughness: 0.10, metalness: 0.98 }),
    accent: new THREE.MeshStandardMaterial({ color: 0xff5500, roughness: 0.28, metalness: 0.28 }),
    accentDeep: new THREE.MeshStandardMaterial({ color: 0xc94200, roughness: 0.32, metalness: 0.32 }),
    accentGlow: new THREE.MeshStandardMaterial({ color: 0xff5500, emissive: 0xcc3800, emissiveIntensity: 0.52, roughness: 0.24, metalness: 0.26 }),
    skyCyan: new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.24, metalness: 0.30 }),
    skyGlow: new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.48, roughness: 0.22, metalness: 0.24 }),
    obsidian: new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.14, metalness: 0.82 }),
    pcbDark: new THREE.MeshStandardMaterial({ color: 0x0f3c4c, roughness: 0.36, metalness: 0.28 }),
    cement: new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.62, metalness: 0.06, transparent: true, opacity: 0.42 }),
    edgeLine: new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.11 }),
  }

  const aplicarTema = (tema: Tema) => {
    if (tema === 'escuro') {
      hemiLight.color.setHex(0xfffaf4)
      hemiLight.groundColor.setHex(0x2d3038)
      hemiLight.intensity = 1.15
      keyLight.intensity = 1.62
      rimLight.color.setHex(0xffc9ab)
      rimLight.intensity = 1.05
      fillLight.intensity = 0.64
      shadowMat.opacity = 0.22
      MAT.edgeLine.color.setHex(0xffffff)
      MAT.edgeLine.opacity = 0.11
    } else {
      hemiLight.color.setHex(0xfffcf8)
      hemiLight.groundColor.setHex(0xcbc4b8)
      hemiLight.intensity = 1.02
      keyLight.intensity = 1.48
      rimLight.color.setHex(0xffdbc4)
      rimLight.intensity = 0.82
      fillLight.intensity = 0.48
      shadowMat.opacity = 0.11
      MAT.edgeLine.color.setHex(0x1e2024)
      MAT.edgeLine.opacity = 0.18
    }
  }
  aplicarTema(opcoes.temaInicial)

  const createMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, cast = true, edges = false, threshold = 28) => {
    const m = new THREE.Mesh(geo, mat)
    m.castShadow = cast
    m.receiveShadow = true
    if (edges) {
      m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, threshold), MAT.edgeLine))
    }
    return m
  }

  const addBoltedFlange = (radius: number, yPos: number, parent: THREE.Object3D, bolts = 12, thickness = 0.09) => {
    const flg = createMesh(new THREE.CylinderGeometry(radius, radius, thickness, 24), MAT.steelBright, true)
    flg.position.y = yPos
    parent.add(flg)
    const boltGeo = new THREE.CylinderGeometry(0.022, 0.022, thickness + 0.045, 6)
    for (let i = 0; i < bolts; i++) {
      const a = (i / bolts) * Math.PI * 2
      const b = createMesh(boltGeo, MAT.graphite, false)
      b.position.set(Math.cos(a) * (radius - 0.055), yPos, Math.sin(a) * (radius - 0.055))
      parent.add(b)
    }
  }

  const addStrut = (p1: THREE.Vector3, p2: THREE.Vector3, radius: number, mat: THREE.Material, parent: THREE.Object3D) => {
    const d = p2.clone().sub(p1)
    const m = createMesh(new THREE.CylinderGeometry(radius, radius, d.length(), 8), mat, false)
    m.position.copy(p1).add(p2).multiplyScalar(0.5)
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
    parent.add(m)
  }

  const wellRoot = new THREE.Group()
  scene.add(wellRoot)

  /* =========================================================================
     SUBCONJUNTO 1 — PLATAFORMA SEMISSUBMERSÍVEL DP-3 & RISER MARINHO 21"
     ========================================================================= */
  const rigRiser = new THREE.Group()
  wellRoot.add(rigRiser)

  const platform = new THREE.Group()
  platform.position.set(0, seaY, 0)
  rigRiser.add(platform)

  for (const zOff of [-1.85, 1.85]) {
    const pontoon = createMesh(new THREE.BoxGeometry(5.8, 0.52, 0.92), MAT.ceramic, true, true)
    pontoon.position.set(0, -0.78, zOff)
    platform.add(pontoon)

    const waterlineBand = createMesh(new THREE.BoxGeometry(5.72, 0.11, 0.95), MAT.accent, false)
    waterlineBand.position.set(0, -0.60, zOff)
    platform.add(waterlineBand)

    for (const xCap of [-2.9, 2.9]) {
      const cap = createMesh(new THREE.CylinderGeometry(0.46, 0.46, 0.52, 18), MAT.ceramic, true, true)
      cap.position.set(xCap, -0.78, zOff)
      platform.add(cap)

      const podLeg = createMesh(new THREE.CylinderGeometry(0.10, 0.10, 0.24, 10), MAT.graphite, false)
      podLeg.position.set(xCap * 0.86, -1.12, zOff)
      const nozzle = createMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.22, 14, 1, true), MAT.accent, false)
      nozzle.rotation.z = Math.PI / 2
      nozzle.position.set(xCap * 0.86, -1.24, zOff)
      const hub = createMesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 10), MAT.steelBright, false)
      hub.rotation.z = Math.PI / 2
      hub.position.set(xCap * 0.86, -1.24, zOff)
      platform.add(podLeg, nozzle, hub)
    }
  }

  for (const xPos of [-1.95, 0, 1.95]) {
    addStrut(new THREE.Vector3(xPos, -0.72, -1.85), new THREE.Vector3(xPos, -0.72, 1.85), 0.10, MAT.graphite, platform)
  }
  addStrut(new THREE.Vector3(-1.95, -0.68, -1.85), new THREE.Vector3(1.95, 1.25, -1.85), 0.075, MAT.steel, platform)
  addStrut(new THREE.Vector3(1.95, -0.68, -1.85), new THREE.Vector3(-1.95, 1.25, -1.85), 0.075, MAT.steel, platform)
  addStrut(new THREE.Vector3(-1.95, -0.68, 1.85), new THREE.Vector3(1.95, 1.25, 1.85), 0.075, MAT.steel, platform)
  addStrut(new THREE.Vector3(1.95, -0.68, 1.85), new THREE.Vector3(-1.95, 1.25, 1.85), 0.075, MAT.steel, platform)

  for (const [cx, cz] of [
    [-1.95, -1.85],
    [1.95, -1.85],
    [-1.95, 1.85],
    [1.95, 1.85],
  ]) {
    const col = createMesh(new THREE.CylinderGeometry(0.42, 0.44, 1.95, 20), MAT.ceramic, true, true)
    col.position.set(cx, 0.34, cz)
    const band = createMesh(new THREE.CylinderGeometry(0.445, 0.445, 0.18, 20), MAT.accent, false)
    band.position.set(cx, 0.12, cz)
    const neck = createMesh(new THREE.CylinderGeometry(0.46, 0.46, 0.12, 20), MAT.graphite, false)
    neck.position.set(cx, 1.26, cz)
    platform.add(col, band, neck)
  }

  const deckParts: Array<{ pos: [number, number, number]; size: [number, number, number] }> = [
    { pos: [0, 1.50, -1.52], size: [5.40, 0.42, 1.48] },
    { pos: [0, 1.50, 1.52], size: [5.40, 0.42, 1.48] },
    { pos: [-1.72, 1.50, 0], size: [1.96, 0.42, 1.56] },
    { pos: [1.72, 1.50, 0], size: [1.96, 0.42, 1.56] },
  ]
  for (const p of deckParts) {
    const box = createMesh(new THREE.BoxGeometry(...p.size), MAT.ceramic, true, true)
    box.position.set(...p.pos)
    platform.add(box)
  }

  const deckTopPlate = createMesh(new THREE.BoxGeometry(5.12, 0.06, 4.24), MAT.graphite, true)
  deckTopPlate.position.set(0, 1.73, 0)
  platform.add(deckTopPlate)

  const quarters = createMesh(new THREE.BoxGeometry(1.42, 0.92, 1.82), MAT.ceramic, true, true)
  quarters.position.set(-1.82, 2.22, -1.10)
  const bridgeWin = createMesh(new THREE.BoxGeometry(1.45, 0.16, 1.46), MAT.skyCyan, false)
  bridgeWin.position.set(-1.82, 2.48, -1.10)
  platform.add(quarters, bridgeWin)

  for (let i = 0; i < 3; i++) {
    const tx = 1.48 + i * 0.42
    const tank = createMesh(new THREE.CylinderGeometry(0.17, 0.17, 0.68, 16), MAT.ceramicTint, true, true)
    tank.position.set(tx, 2.10, -1.32)
    const ring = createMesh(new THREE.CylinderGeometry(0.176, 0.176, 0.08, 16), MAT.accent, false)
    ring.position.set(tx, 2.24, -1.32)
    const motor = createMesh(new THREE.CylinderGeometry(0.055, 0.065, 0.16, 10), MAT.graphite, false)
    motor.position.set(tx, 2.52, -1.32)
    platform.add(tank, ring, motor)
  }

  const rackFrame = createMesh(new THREE.BoxGeometry(1.56, 0.12, 1.42), MAT.ceramicTint, false, true)
  rackFrame.position.set(1.75, 1.82, 0.68)
  platform.add(rackFrame)
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < 6; i++) {
      const dp = createMesh(new THREE.CylinderGeometry(0.032, 0.032, 1.42, 8), MAT.steelBright, false)
      dp.rotation.z = Math.PI / 2
      dp.position.set(1.75, 1.92 + r * 0.065, 0.18 + i * 0.20)
      platform.add(dp)
    }
  }

  for (const { x, z, rotY } of [
    { x: 2.18, z: -1.75, rotY: 0.55 },
    { x: -2.18, z: 1.75, rotY: -2.45 },
  ]) {
    const cg = new THREE.Group()
    cg.position.set(x, 1.76, z)
    cg.rotation.y = rotY
    const ped = createMesh(new THREE.CylinderGeometry(0.14, 0.18, 0.56, 12), MAT.ceramic, true, true)
    ped.position.y = 0.28
    const cab = createMesh(new THREE.BoxGeometry(0.32, 0.34, 0.36), MAT.accent, true, true)
    cab.position.set(0, 0.68, 0)
    cg.add(ped, cab)

    const bRoot = new THREE.Vector3(0, 0.72, 0.12)
    const bTip = new THREE.Vector3(0, 2.38, 1.56)
    addStrut(bRoot.clone().add(new THREE.Vector3(-0.08, 0, 0)), bTip.clone().add(new THREE.Vector3(-0.04, 0, 0)), 0.022, MAT.graphite, cg)
    addStrut(bRoot.clone().add(new THREE.Vector3(0.08, 0, 0)), bTip.clone().add(new THREE.Vector3(0.04, 0, 0)), 0.022, MAT.graphite, cg)
    addStrut(bRoot.clone().add(new THREE.Vector3(0, 0.12, 0)), bTip.clone().add(new THREE.Vector3(0, 0.06, 0)), 0.022, MAT.accent, cg)
    platform.add(cg)
  }

  const flareG = new THREE.Group()
  flareG.position.set(2.65, 1.72, -0.30)
  const fTip = new THREE.Vector3(2.35, 1.75, -0.75)
  addStrut(new THREE.Vector3(0, 0, -0.14), fTip, 0.028, MAT.steel, flareG)
  addStrut(new THREE.Vector3(0, 0, 0.14), fTip, 0.028, MAT.steel, flareG)
  addStrut(new THREE.Vector3(0, 0.24, 0), fTip, 0.024, MAT.graphite, flareG)
  const flareNozzle = createMesh(new THREE.CylinderGeometry(0.05, 0.08, 0.28, 10), MAT.accent, false)
  flareNozzle.position.copy(fTip)
  flareG.add(flareNozzle)
  platform.add(flareG)

  // Helideck em balanço com "H" procedural e anel laranja de segurança
  const heliG = new THREE.Group()
  heliG.position.set(-3.02, 1.88, 1.25)
  platform.add(heliG)
  const heliBase = createMesh(new THREE.CylinderGeometry(0.88, 0.82, 0.10, 32), MAT.ceramicTint, true, true)
  const heliDeck = createMesh(new THREE.CylinderGeometry(0.78, 0.78, 0.02, 32), MAT.graphite, false)
  heliDeck.position.y = 0.055
  const heliRing = createMesh(new THREE.RingGeometry(0.60, 0.69, 32), MAT.accent, false)
  heliRing.rotation.x = -Math.PI / 2
  heliRing.position.y = 0.068
  const heliSafetyNet = createMesh(new THREE.TorusGeometry(0.90, 0.022, 8, 32), MAT.steelBright, false)
  heliSafetyNet.rotation.x = Math.PI / 2
  heliSafetyNet.position.y = 0.03
  const hL = createMesh(new THREE.BoxGeometry(0.09, 0.015, 0.50), MAT.ceramic, false)
  hL.position.set(-0.16, 0.070, 0)
  const hR = createMesh(new THREE.BoxGeometry(0.09, 0.015, 0.50), MAT.ceramic, false)
  hR.position.set(0.16, 0.070, 0)
  const hMid = createMesh(new THREE.BoxGeometry(0.32, 0.015, 0.09), MAT.ceramic, false)
  hMid.position.set(0, 0.070, 0)
  heliG.add(heliBase, heliDeck, heliRing, heliSafetyNet, hL, hR, hMid)

  // Torre de perfuração treliçada + Crown Block + Top Drive Laranja Segurança
  const derrick = new THREE.Group()
  derrick.position.set(0, 1.76, 0)
  platform.add(derrick)

  const derrickH = 3.65
  const dBase = 0.68
  const dTop = 0.30
  const dCorners: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]
  for (const [sx, sz] of dCorners) {
    addStrut(new THREE.Vector3(sx * dBase, 0, sz * dBase), new THREE.Vector3(sx * dTop, derrickH, sz * dTop), 0.044, MAT.graphite, derrick)
  }
  const dTiers = 6
  for (let t = 0; t <= dTiers; t++) {
    const f = t / dTiers
    const y = f * derrickH
    const w = THREE.MathUtils.lerp(dBase, dTop, f)
    for (let c = 0; c < 4; c++) {
      const [ax, az] = dCorners[c]
      const [bx, bz] = dCorners[(c + 1) % 4]
      const p1 = new THREE.Vector3(ax * w, y, az * w)
      const p2 = new THREE.Vector3(bx * w, y, bz * w)
      addStrut(p1, p2, 0.022, MAT.graphite, derrick)
      if (t < dTiers) {
        const f2 = (t + 1) / dTiers
        const w2 = THREE.MathUtils.lerp(dBase, dTop, f2)
        const p3 = new THREE.Vector3(bx * w2, f2 * derrickH, bz * w2)
        addStrut(p1, p3, 0.015, MAT.steel, derrick)
      }
    }
  }

  const crownFrame = createMesh(new THREE.BoxGeometry(0.68, 0.24, 0.68), MAT.graphite, true, true)
  crownFrame.position.y = derrickH + 0.12
  derrick.add(crownFrame)
  for (let s = -1; s <= 1; s++) {
    const sheave = createMesh(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 18), MAT.accent, false)
    sheave.rotation.z = Math.PI / 2
    sheave.position.set(s * 0.14, derrickH + 0.26, 0)
    derrick.add(sheave)
  }

  const topDriveGroup = new THREE.Group()
  topDriveGroup.position.set(0, 1.95, 0)
  derrick.add(topDriveGroup)

  const travelBlock = createMesh(new THREE.BoxGeometry(0.32, 0.44, 0.26), MAT.steelBright, true, true)
  travelBlock.position.y = 0.56
  const tdMotor = createMesh(new THREE.CylinderGeometry(0.20, 0.22, 0.52, 18), MAT.accent, true, true)
  tdMotor.position.y = 0.04
  topDriveGroup.add(travelBlock, tdMotor)

  for (let f = 0; f < 8; f++) {
    const ang = (f / 8) * Math.PI * 2
    const fin = createMesh(new THREE.BoxGeometry(0.025, 0.44, 0.07), MAT.accentDeep, false)
    fin.position.set(Math.sin(ang) * 0.22, 0.04, Math.cos(ang) * 0.22)
    fin.rotation.y = ang
    topDriveGroup.add(fin)
  }

  for (const bx of [-0.22, 0.22]) {
    const bail = createMesh(new THREE.CylinderGeometry(0.024, 0.024, 0.68, 8), MAT.chrome, false)
    bail.position.set(bx, -0.34, 0)
    topDriveGroup.add(bail)
  }

  const topDriveSpindle = new THREE.Group()
  topDriveSpindle.position.y = -0.38
  const spindleCyl = createMesh(new THREE.CylinderGeometry(0.11, 0.13, 0.30, 14), MAT.chrome, false)
  const spindleKey = createMesh(new THREE.BoxGeometry(0.34, 0.07, 0.07), MAT.skyCyan, false)
  topDriveSpindle.add(spindleCyl, spindleKey)
  topDriveGroup.add(topDriveSpindle)

  // Slip Joint + 6 Tensionadores Hidráulicos
  const slipJoint = createMesh(new THREE.CylinderGeometry(0.30, 0.32, 1.55, 18), MAT.steel, true, true)
  slipJoint.position.set(0, 0.38, 0)
  platform.add(slipJoint)
  const tensionRing = createMesh(new THREE.TorusGeometry(0.42, 0.055, 10, 24), MAT.accent, false)
  tensionRing.rotation.x = Math.PI / 2
  tensionRing.position.set(0, 0.02, 0)
  platform.add(tensionRing)

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6
    const pTop = new THREE.Vector3(Math.cos(a) * 0.92, 1.24, Math.sin(a) * 0.92)
    const pBot = new THREE.Vector3(Math.cos(a) * 0.42, 0.02, Math.sin(a) * 0.42)
    const pMid = pTop.clone().lerp(pBot, 0.54)
    addStrut(pTop, pMid, 0.052, MAT.accent, platform)
    addStrut(pMid, pBot, 0.028, MAT.chrome, platform)
  }

  // Riser Marinho 21" + 8 módulos de flutuabilidade bipartidos + 4 linhas auxiliares
  const riserTopY = seaY - 0.45
  const riserBotY = seabedY + 4.15
  const riserLen = riserTopY - riserBotY
  const riserMidY = (riserTopY + riserBotY) * 0.5

  const riserInnerBack = createMesh(buildThickHalfShell(riserTopY, riserBotY, 0.21, 0.165, false, 20), MAT.steel, true)
  rigRiser.add(riserInnerBack)

  const riserFrontMat = MAT.steel.clone()
  riserFrontMat.transparent = true
  const riserInnerFront = createMesh(buildThickHalfShell(riserTopY, riserBotY, 0.21, 0.165, true, 20), riserFrontMat, true)
  rigRiser.add(riserInnerFront)

  const auxLines: Array<{ mesh: THREE.Mesh; bx: number; bz: number; dx: number; dz: number }> = []
  const auxSpecs = [
    { ang: 0, r: 0.30, rad: 0.044, mat: MAT.chrome },
    { ang: Math.PI, r: 0.30, rad: 0.044, mat: MAT.chrome },
    { ang: Math.PI / 2, r: 0.30, rad: 0.036, mat: MAT.accent },
    { ang: -Math.PI / 2, r: 0.30, rad: 0.028, mat: MAT.skyCyan },
  ]
  for (const s of auxSpecs) {
    const bx = Math.cos(s.ang) * s.r
    const bz = Math.sin(s.ang) * s.r
    const lineMesh = createMesh(new THREE.CylinderGeometry(s.rad, s.rad, riserLen, 10), s.mat, true)
    lineMesh.position.set(bx, riserMidY, bz)
    rigRiser.add(lineMesh)
    auxLines.push({ mesh: lineMesh, bx, bz, dx: Math.cos(s.ang), dz: Math.sin(s.ang) })
  }

  const buoyHalvesL: THREE.Group[] = []
  const buoyHalvesR: THREE.Group[] = []
  const segCount = 8
  const segPitch = riserLen / segCount
  for (let i = 0; i < segCount; i++) {
    const jy = riserBotY + (i + 0.5) * segPitch
    const segH = segPitch * 0.78
    if (i > 0) addBoltedFlange(0.28, riserBotY + i * segPitch, rigRiser, 10, 0.06)

    const gL = new THREE.Group()
    gL.position.set(0, jy, 0)
    gL.add(createMesh(new THREE.CylinderGeometry(0.40, 0.40, segH, 18, 1, false, Math.PI, Math.PI), MAT.ceramic, true, true, 34))
    for (const sy of [-segH * 0.3, segH * 0.3]) {
      const band = createMesh(new THREE.CylinderGeometry(0.415, 0.415, 0.055, 18, 1, false, Math.PI, Math.PI), MAT.accent, false)
      band.position.y = sy
      gL.add(band)
    }
    rigRiser.add(gL)
    buoyHalvesL.push(gL)

    const gR = new THREE.Group()
    gR.position.set(0, jy, 0)
    gR.add(createMesh(new THREE.CylinderGeometry(0.40, 0.40, segH, 18, 1, false, 0, Math.PI), MAT.ceramic, true, true, 34))
    for (const sy of [-segH * 0.3, segH * 0.3]) {
      const band = createMesh(new THREE.CylinderGeometry(0.415, 0.415, 0.055, 18, 1, false, 0, Math.PI), MAT.accent, false)
      band.position.y = sy
      gR.add(band)
    }
    rigRiser.add(gR)
    buoyHalvesR.push(gR)
  }

  /* =========================================================================
     SUBCONJUNTO 2 — PILHA BOP SUBMARINA 15K & CABEÇA DE POÇO 18-3/4"
     ========================================================================= */
  const bopStack = new THREE.Group()
  bopStack.position.set(0, seabedY, 0)
  wellRoot.add(bopStack)

  const bopAnim = {
    lmrp: new THREE.Group(),
    frameFront: new THREE.Group(),
    annularSplitL: [] as THREE.Group[],
    annularSplitR: [] as THREE.Group[],
    bonnetsL: [] as Array<{ g: THREE.Group; baseX: number }>,
    bonnetsR: [] as Array<{ g: THREE.Group; baseX: number }>,
    ramBlocksL: [] as Array<{ g: THREE.Group; baseX: number }>,
    ramBlocksR: [] as Array<{ g: THREE.Group; baseX: number }>,
  }

  const mudmat = createMesh(new THREE.BoxGeometry(3.45, 0.14, 3.35), MAT.ceramicTint, true, true)
  mudmat.position.y = -0.06
  bopStack.add(mudmat)

  const pgbBase = createMesh(new THREE.BoxGeometry(2.65, 0.12, 2.65), MAT.graphite, true, true)
  pgbBase.position.y = 0.08
  bopStack.add(pgbBase)

  for (const [gx, gz] of [
    [-1.12, -1.12],
    [1.12, -1.12],
    [-1.12, 1.12],
    [1.12, 1.12],
  ]) {
    const post = createMesh(new THREE.CylinderGeometry(0.065, 0.075, 1.15, 12), MAT.steelBright, true)
    post.position.set(gx, 0.64, gz)
    const cone = createMesh(new THREE.ConeGeometry(0.08, 0.18, 12), MAT.accent, false)
    cone.position.set(gx, 1.30, gz)
    bopStack.add(post, cone)
  }

  const wellhead18 = createMesh(new THREE.CylinderGeometry(0.50, 0.62, 0.56, 22), MAT.graphite, true, true)
  wellhead18.position.y = 0.34
  bopStack.add(wellhead18)
  addBoltedFlange(0.60, 0.64, bopStack, 14, 0.10)

  for (const [fx, fz] of [
    [-1.32, -1.10],
    [1.32, -1.10],
    [-1.32, 1.10],
    [1.32, 1.10],
  ]) {
    const col = createMesh(new THREE.BoxGeometry(0.13, 3.65, 0.13), MAT.graphite, true, true)
    col.position.set(fx, 1.98, fz)
    const bTop = createMesh(new THREE.BoxGeometry(0.18, 0.28, 0.18), MAT.accent, false)
    bTop.position.set(fx, 3.70, fz)
    const bBot = createMesh(new THREE.BoxGeometry(0.18, 0.28, 0.18), MAT.accent, false)
    bBot.position.set(fx, 0.26, fz)
    if (fz > 0) bopAnim.frameFront.add(col, bTop, bBot)
    else bopStack.add(col, bTop, bBot)
  }

  for (const ry of [0.26, 1.98, 3.70]) {
    const rBack = createMesh(new THREE.BoxGeometry(2.74, 0.10, 0.10), MAT.graphite, false, true)
    rBack.position.set(0, ry, -1.10)
    bopStack.add(rBack)
    const rFront = createMesh(new THREE.BoxGeometry(2.74, 0.10, 0.10), MAT.graphite, false, true)
    rFront.position.set(0, ry, 1.10)
    bopAnim.frameFront.add(rFront)
  }
  bopStack.add(bopAnim.frameFront)

  for (const [ax, az] of [
    [-0.78, -0.96],
    [-0.26, -0.96],
    [0.26, -0.96],
    [0.78, -0.96],
    [-1.18, -0.58],
    [-1.18, -0.22],
    [1.18, -0.58],
    [1.18, -0.22],
  ]) {
    const bottle = createMesh(new THREE.CylinderGeometry(0.092, 0.092, 1.25, 14), MAT.steelBright, true)
    bottle.position.set(ax, 1.38, az)
    const dome = createMesh(new THREE.SphereGeometry(0.092, 12, 8), MAT.accent, false)
    dome.position.set(ax, 2.00, az)
    bopStack.add(bottle, dome)
  }

  const rovPanel = createMesh(new THREE.BoxGeometry(0.58, 0.72, 0.09), MAT.accent, true, true)
  rovPanel.position.set(1.02, 1.08, 0.94)
  bopAnim.frameFront.add(rovPanel)
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      const bucket = createMesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 12), MAT.graphiteDeep, false)
      bucket.rotation.x = Math.PI / 2
      bucket.position.set(0.88 + c * 0.28, 0.92 + r * 0.30, 0.99)
      const tee = createMesh(new THREE.BoxGeometry(0.09, 0.025, 0.03), MAT.chrome, false)
      tee.position.set(0.88 + c * 0.28, 0.92 + r * 0.30, 1.02)
      bopAnim.frameFront.add(bucket, tee)
    }
  }

  const ramLevels = [
    { y: 0.92, isShear: false, cylLen: 0.50 },
    { y: 1.34, isShear: false, cylLen: 0.50 },
    { y: 1.76, isShear: true, cylLen: 0.56 },
    { y: 2.18, isShear: true, cylLen: 0.60 },
  ]
  for (const lvl of ramLevels) {
    const bodyBack = createMesh(new THREE.BoxGeometry(0.96, 0.34, 0.36), MAT.graphite, true, true)
    bodyBack.position.set(0, lvl.y, -0.24)
    bopStack.add(bodyBack)

    const boreRing = createMesh(new THREE.TorusGeometry(0.24, 0.042, 10, 22), MAT.steelBright, false)
    boreRing.rotation.x = Math.PI / 2
    boreRing.position.set(0, lvl.y + 0.18, 0)
    bopStack.add(boreRing)

    const makeRamBlock = (side: -1 | 1) => {
      const rg = new THREE.Group()
      const baseX = side * 0.26
      rg.position.set(baseX, lvl.y, 0)
      rg.add(createMesh(new THREE.BoxGeometry(0.30, 0.22, 0.30), MAT.steel, true, true))
      if (lvl.isShear) {
        const blade = createMesh(new THREE.BoxGeometry(0.11, 0.14, 0.28), MAT.chrome, false)
        blade.position.set(-side * 0.17, side > 0 ? 0.03 : -0.03, 0)
        const sealBar = createMesh(new THREE.BoxGeometry(0.06, 0.05, 0.28), MAT.accent, false)
        sealBar.position.set(-side * 0.13, side > 0 ? -0.06 : 0.06, 0)
        rg.add(blade, sealBar)
      } else {
        const packer = createMesh(
          new THREE.CylinderGeometry(0.125, 0.125, 0.20, 14, 1, false, side > 0 ? Math.PI : 0, Math.PI),
          MAT.accent,
          false,
        )
        packer.position.set(-side * 0.16, 0, 0)
        rg.add(packer)
      }
      return { g: rg, baseX }
    }

    const blkL = makeRamBlock(-1)
    const blkR = makeRamBlock(1)
    bopStack.add(blkL.g, blkR.g)
    bopAnim.ramBlocksL.push(blkL)
    bopAnim.ramBlocksR.push(blkR)

    const makeBonnet = (side: -1 | 1) => {
      const bg = new THREE.Group()
      const baseX = side * 0.72
      bg.position.set(baseX, lvl.y, 0)

      const flg = createMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.075, 16), MAT.steelBright, true)
      flg.rotation.z = Math.PI / 2
      flg.position.x = -side * 0.24
      bg.add(flg)

      for (let b = 0; b < 6; b++) {
        const a = (b / 6) * Math.PI * 2
        const bolt = createMesh(new THREE.CylinderGeometry(0.016, 0.016, 0.11, 6), MAT.graphite, false)
        bolt.rotation.z = Math.PI / 2
        bolt.position.set(-side * 0.24, Math.cos(a) * 0.145, Math.sin(a) * 0.145)
        bg.add(bolt)
      }

      const cyl = createMesh(new THREE.CylinderGeometry(0.135, 0.135, lvl.cylLen, 16), MAT.accent, true, true)
      cyl.rotation.z = Math.PI / 2
      cyl.position.x = side * (lvl.cylLen * 0.5 - 0.18)
      bg.add(cyl)

      const cap = createMesh(new THREE.CylinderGeometry(0.148, 0.148, 0.07, 16), MAT.graphite, false)
      cap.rotation.z = Math.PI / 2
      cap.position.x = side * (lvl.cylLen - 0.15)
      bg.add(cap)

      const rod = createMesh(new THREE.CylinderGeometry(0.044, 0.044, 1.25, 12), MAT.chrome, true)
      rod.rotation.z = Math.PI / 2
      rod.position.x = -side * 0.52
      bg.add(rod)

      return { g: bg, baseX }
    }

    const bonL = makeBonnet(-1)
    const bonR = makeBonnet(1)
    bopStack.add(bonL.g, bonR.g)
    bopAnim.bonnetsL.push(bonL)
    bopAnim.bonnetsR.push(bonR)
  }

  for (const vx of [-0.64, 0.64]) {
    for (const vy of [1.12, 1.96]) {
      const vBody = createMesh(new THREE.BoxGeometry(0.22, 0.18, 0.22), MAT.steel, false, true)
      vBody.position.set(vx, vy, 0.42)
      const vAct = createMesh(new THREE.CylinderGeometry(0.08, 0.08, 0.28, 12), MAT.skyCyan, false)
      vAct.rotation.x = Math.PI / 2
      vAct.position.set(vx, vy, 0.62)
      bopStack.add(vBody, vAct)
    }
  }

  // Conector Hidráulico H4 (12 dedos revelados quando o LMRP sobe +3.2)
  const h4Mandrel = createMesh(new THREE.CylinderGeometry(0.36, 0.40, 0.44, 20), MAT.steelBright, true)
  h4Mandrel.position.y = 2.54
  bopStack.add(h4Mandrel)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const finger = createMesh(new THREE.BoxGeometry(0.065, 0.34, 0.08), MAT.accent, false)
    finger.position.set(Math.cos(a) * 0.44, 2.54, Math.sin(a) * 0.44)
    finger.rotation.y = -a
    finger.rotation.z = 0.12
    bopStack.add(finger)
  }

  // LMRP Superior: Dual Annular Preventers + Flex Joint + Dual MUX Pods
  bopAnim.lmrp.position.set(0, 2.74, 0)
  addBoltedFlange(0.56, 0.02, bopAnim.lmrp, 12, 0.10)

  for (const ay of [0.36, 0.94]) {
    const packing = createMesh(new THREE.TorusGeometry(0.26, 0.11, 14, 24), MAT.accent, true)
    packing.rotation.x = Math.PI / 2
    packing.position.y = ay
    bopAnim.lmrp.add(packing)

    const wrapL = new THREE.Group()
    const domL = createMesh(new THREE.CylinderGeometry(0.42, 0.48, 0.46, 20, 1, false, Math.PI, Math.PI), MAT.ceramic, true, true, 32)
    domL.position.y = ay
    const bandL = createMesh(new THREE.CylinderGeometry(0.49, 0.49, 0.08, 20, 1, false, Math.PI, Math.PI), MAT.accent, false)
    bandL.position.y = ay
    wrapL.add(domL, bandL)
    bopAnim.lmrp.add(wrapL)
    bopAnim.annularSplitL.push(wrapL)

    const wrapR = new THREE.Group()
    const domR = createMesh(new THREE.CylinderGeometry(0.42, 0.48, 0.46, 20, 1, false, 0, Math.PI), MAT.ceramic, true, true, 32)
    domR.position.y = ay
    const bandR = createMesh(new THREE.CylinderGeometry(0.49, 0.49, 0.08, 20, 1, false, 0, Math.PI), MAT.accent, false)
    bandR.position.y = ay
    wrapR.add(domR, bandR)
    bopAnim.lmrp.add(wrapR)
    bopAnim.annularSplitR.push(wrapR)
  }

  addBoltedFlange(0.46, 1.24, bopAnim.lmrp, 12, 0.08)

  const flexBall = createMesh(new THREE.SphereGeometry(0.30, 20, 16), MAT.chrome, true)
  flexBall.position.y = 1.44
  const flexCollar = createMesh(new THREE.CylinderGeometry(0.22, 0.28, 0.26, 18), MAT.graphite, true)
  flexCollar.position.y = 1.66
  bopAnim.lmrp.add(flexBall, flexCollar)

  for (const { x, mat } of [
    { x: -0.92, mat: MAT.accent },
    { x: 0.92, mat: MAT.skyCyan },
  ]) {
    const pod = createMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.88, 18), mat, true, true)
    pod.position.set(x, 0.62, -0.26)
    const podCap = createMesh(new THREE.CylinderGeometry(0.195, 0.195, 0.11, 18), MAT.ceramic, false)
    podCap.position.set(x, 1.09, -0.26)
    const stabPlate = createMesh(new THREE.BoxGeometry(0.24, 0.30, 0.08), MAT.steelBright, false, true)
    stabPlate.position.set(x, 0.62, -0.04)
    const bracket = createMesh(new THREE.BoxGeometry(0.48, 0.12, 0.12), MAT.graphite, false)
    bracket.position.set(x * 0.65, 0.62, -0.26)
    bopAnim.lmrp.add(pod, podCap, stabPlate, bracket)
  }
  bopStack.add(bopAnim.lmrp)

  /* =========================================================================
     SUBCONJUNTO 3 — COLUNA TELESCÓPICA 5× + CIMENTO + LINER HANGER 7"
     ========================================================================= */
  const casings = new THREE.Group()
  wellRoot.add(casings)

  const casingSpecs = [
    { md0: 2100, md1: 2210, rOut: 0.66, rIn: 0.58, mat: MAT.ceramic, stepZ: 2.35, stepX: -0.95 },
    { md0: 2100, md1: 2820, rOut: 0.52, rIn: 0.45, mat: MAT.ceramicTint, stepZ: 1.85, stepX: -0.68 },
    { md0: 2100, md1: 3580, rOut: 0.40, rIn: 0.34, mat: MAT.steelBright, stepZ: 1.38, stepX: -0.44 },
    { md0: 2100, md1: 4220, rOut: 0.30, rIn: 0.25, mat: MAT.steel, stepZ: 0.94, stepX: -0.22 },
    { md0: 4080, md1: 4650, rOut: 0.22, rIn: 0.18, mat: MAT.graphite, stepZ: 0.54, stepX: -0.06 },
  ]

  const casingFrontHalves: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; stepZ: number; stepX: number }> = []
  const casingBackHalves: Array<{ mesh: THREE.Mesh; backZ: number }> = []

  casingSpecs.forEach((spec, idx) => {
    const yTop = depthToY(spec.md0)
    const yBot = depthToY(spec.md1)

    const backMesh = createMesh(buildThickHalfShell(yTop, yBot, spec.rOut, spec.rIn, false, 22), spec.mat, true)
    casings.add(backMesh)
    casingBackHalves.push({ mesh: backMesh, backZ: -spec.stepZ * 0.22 })

    const fMat = spec.mat.clone()
    fMat.transparent = true
    const frontMesh = createMesh(buildThickHalfShell(yTop, yBot, spec.rOut, spec.rIn, true, 22), fMat, true)
    casings.add(frontMesh)
    casingFrontHalves.push({ mesh: frontMesh, mat: fMat, stepZ: spec.stepZ, stepX: spec.stepX })

    const shoeSteel = createMesh(new THREE.TorusGeometry(spec.rOut + 0.015, 0.028, 10, 28), MAT.steelBright, false)
    shoeSteel.rotation.x = Math.PI / 2
    shoeSteel.position.y = yBot
    const shoeAccent = createMesh(new THREE.TorusGeometry(spec.rOut + 0.042, 0.015, 8, 28), MAT.accent, false)
    shoeAccent.rotation.x = Math.PI / 2
    shoeAccent.position.y = yBot
    casings.add(shoeSteel, shoeAccent)

    if (idx === 3) {
      const floatCollarY = yBot + 0.72
      const fcRing = createMesh(new THREE.CylinderGeometry(spec.rOut + 0.03, spec.rOut + 0.03, 0.24, 22), MAT.accent, false, true)
      fcRing.position.y = floatCollarY
      const fcCheck = createMesh(new THREE.TorusGeometry(spec.rIn * 0.85, 0.025, 8, 20), MAT.skyCyan, false)
      fcCheck.rotation.x = Math.PI / 2
      fcCheck.position.y = floatCollarY
      const fsBevel = createMesh(new THREE.CylinderGeometry(spec.rOut + 0.02, spec.rOut - 0.04, 0.22, 22), MAT.chrome, false)
      fsBevel.position.y = yBot + 0.10
      casings.add(fcRing, fcCheck, fsBevel)
    }

    const cemTopY = depthToY(Math.max(spec.md0, spec.md1 - 520))
    const cemMesh = createMesh(buildThickHalfShell(cemTopY, yBot, spec.rOut + 0.06, spec.rOut + 0.008, false, 18), MAT.cement, false)
    casings.add(cemMesh)
    casingBackHalves.push({ mesh: cemMesh, backZ: -spec.stepZ * 0.22 })
  })

  // Liner Hanger 7" & Packer + 6 Slips Serrilhados
  const linerHangerGroup = new THREE.Group()
  linerHangerGroup.position.set(0, depthToY(4120), 0)
  casings.add(linerHangerGroup)

  linerHangerGroup.add(createMesh(new THREE.CylinderGeometry(0.245, 0.245, 1.35, 22), MAT.steelBright, true, true))
  for (const py of [0.42, 0.26, 0.10]) {
    const packEl = createMesh(new THREE.CylinderGeometry(0.278, 0.278, 0.11, 24), MAT.accent, true)
    packEl.position.y = py
    linerHangerGroup.add(packEl)
  }

  const linerSlips: Array<{ g: THREE.Group; ang: number; baseR: number }> = []
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const slipWrap = new THREE.Group()
    slipWrap.position.set(Math.sin(a) * 0.255, -0.34, Math.cos(a) * 0.255)
    slipWrap.rotation.y = a
    slipWrap.add(createMesh(new THREE.BoxGeometry(0.085, 0.42, 0.055), MAT.graphite, true))
    for (let d = -2; d <= 2; d++) {
      const tooth = createMesh(new THREE.BoxGeometry(0.09, 0.025, 0.072), MAT.chrome, false)
      tooth.position.y = d * 0.075
      slipWrap.add(tooth)
    }
    linerHangerGroup.add(slipWrap)
    linerSlips.push({ g: slipWrap, ang: a, baseR: 0.255 })
  }

  // 18 Canhoneios Radiais no Reservatório Pré-Sal
  const perfRingGeo = new THREE.TorusGeometry(0.034, 0.011, 8, 14)
  const perfTunnelGeo = new THREE.CylinderGeometry(0.022, 0.012, 0.24, 8)
  for (let i = 0; i < 18; i++) {
    const md = 4350 + i * 11.5
    const py = depthToY(md)
    const ang = i * 1.15
    const pRim = createMesh(perfRingGeo, MAT.skyGlow, false)
    pRim.position.set(Math.sin(ang) * 0.225, py, Math.cos(ang) * 0.225)
    pRim.rotation.y = ang
    const pTun = createMesh(perfTunnelGeo, MAT.accentGlow, false)
    pTun.position.set(Math.sin(ang) * 0.33, py, Math.cos(ang) * 0.33)
    pTun.rotation.z = -Math.PI / 2
    pTun.rotation.y = ang - Math.PI / 2
    casings.add(pRim, pTun)
  }

  /* =========================================================================
     SUBCONJUNTO 4 — ESTRATIGRAFIA & RÉGUA DE METROLOGIA GEOLÓGICA
     ========================================================================= */
  const geology = new THREE.Group()
  wellRoot.add(geology)

  const horizonSpecs = [
    { md: 0, r: 6.0, fill: 0x38bdf8, op: 0.11, ring: 0x0ea5e9, salt: false },
    { md: 2100, r: 6.4, fill: 0x94a3b8, op: 0.13, ring: 0x64748b, salt: false },
    { md: 2820, r: 5.8, fill: 0xd9a066, op: 0.10, ring: 0xc2783a, salt: false },
    { md: 3580, r: 6.0, fill: 0x38bdf8, op: 0.15, ring: 0x38bdf8, salt: true },
    { md: 4220, r: 6.0, fill: 0x7dd3fc, op: 0.16, ring: 0x0ea5e9, salt: true },
    { md: 4650, r: 5.6, fill: 0xff5500, op: 0.16, ring: 0xff5500, salt: false },
  ]

  for (const h of horizonSpecs) {
    const y = depthToY(h.md)
    const hg = new THREE.Group()
    hg.position.set(0, y, 0)

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(h.r, 64),
      new THREE.MeshBasicMaterial({ color: h.fill, transparent: true, opacity: h.op, side: THREE.DoubleSide, depthWrite: false }),
    )
    disc.rotation.x = -Math.PI / 2
    hg.add(disc)

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(h.r - 0.05, h.r, 72),
      new THREE.MeshBasicMaterial({ color: h.ring, transparent: true, opacity: 0.58, side: THREE.DoubleSide }),
    )
    ring.rotation.x = -Math.PI / 2
    hg.add(ring)

    const inner = new THREE.Mesh(
      new THREE.RingGeometry(h.r * 0.56, h.r * 0.568, 64),
      new THREE.MeshBasicMaterial({ color: 0x8c877e, transparent: true, opacity: 0.22, side: THREE.DoubleSide }),
    )
    inner.rotation.x = -Math.PI / 2
    hg.add(inner)

    if (h.salt) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2
        const crystal = createMesh(new THREE.OctahedronGeometry(0.14, 0), MAT.skyCyan, false)
        crystal.position.set(Math.cos(a) * (h.r * 0.76), 0, Math.sin(a) * (h.r * 0.76))
        crystal.rotation.set(0.4, a, 0.3)
        hg.add(crystal)
      }
    }
    geology.add(hg)
  }

  const rulerX = -3.85
  geology.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(rulerX, seaY, 0), new THREE.Vector3(rulerX, tdY, 0)]),
      new THREE.LineBasicMaterial({ color: 0xff5500, transparent: true, opacity: 0.52 }),
    ),
  )
  for (let md = 0; md <= POCO_CONFIG.TD_PADRAO; md += 250) {
    const y = depthToY(md)
    const major = md % 1000 === 0
    const tickLen = major ? 0.52 : 0.24
    geology.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(rulerX, y, 0), new THREE.Vector3(rulerX + tickLen, y, 0)]),
        new THREE.LineBasicMaterial({ color: major ? 0xff5500 : 0x8c877e, transparent: true, opacity: major ? 0.85 : 0.45 }),
      ),
    )
  }
  for (const st of DEPTH_STOPS) {
    const pin = createMesh(new THREE.SphereGeometry(0.085, 10, 10), MAT.accent, false)
    pin.position.set(rulerX, st.y, 0)
    geology.add(pin)
  }

  /* =========================================================================
     SUBCONJUNTO 5 — COLUNA DE PERFURAÇÃO 5" & BHA VERTICAL DE PRECISÃO
     ========================================================================= */
  const bha = new THREE.Group()
  wellRoot.add(bha)

  const bhaTopY = tdY + 6.40
  const drillTopY = seaY + 3.45
  const drillStringGroup = new THREE.Group()
  bha.add(drillStringGroup)

  const dpMain = createMesh(new THREE.CylinderGeometry(0.068, 0.068, drillTopY - bhaTopY, 14), MAT.graphite, true)
  dpMain.position.y = (drillTopY + bhaTopY) * 0.5
  drillStringGroup.add(dpMain)

  for (let md = 180; md <= 4150; md += 210) {
    const jy = depthToY(md)
    if (jy <= bhaTopY + 0.3) continue
    const upset = createMesh(new THREE.CylinderGeometry(0.095, 0.095, 0.18, 12), MAT.steelBright, false)
    upset.position.y = jy
    const stripe = createMesh(new THREE.BoxGeometry(0.205, 0.055, 0.036), MAT.accent, false)
    stripe.position.y = jy
    drillStringGroup.add(upset, stripe)
  }

  const bhaStack = new THREE.Group()
  bhaStack.position.set(0, tdY + 5.85, 0)
  bha.add(bhaStack)

  const bhaAnim = {
    spinCore: new THREE.Group(),
    hwdpJar: new THREE.Group(),
    mwdCore: new THREE.Group(),
    mwdSleeveL: new THREE.Group(),
    mwdSleeveR: new THREE.Group(),
    pdmStatorBack: new THREE.Group(),
    pdmStatorFront: new THREE.Group(),
    pdmFrontMat: MAT.graphite.clone(),
    pdmRotor: new THREE.Group(),
    stabilizers: new THREE.Group(),
    pdcBit: new THREE.Group(),
  }
  bhaAnim.pdmFrontMat.transparent = true

  const innerShaft = createMesh(new THREE.CylinderGeometry(0.062, 0.062, 5.4, 14), MAT.chrome, true)
  innerShaft.position.y = -2.75
  bhaAnim.spinCore.add(innerShaft)
  bhaStack.add(bhaAnim.spinCore)

  // HWDP + Drilling Jar estriado laranja + Shock Sub + NMDC
  bhaAnim.hwdpJar.position.y = -0.60
  const hwdpBody = createMesh(new THREE.CylinderGeometry(0.115, 0.115, 0.72, 16), MAT.steel, true, true)
  hwdpBody.position.y = 0.56
  const hwdpUpset = createMesh(new THREE.CylinderGeometry(0.145, 0.145, 0.18, 16), MAT.graphite, false)
  hwdpUpset.position.y = 0.56

  const jarBody = createMesh(new THREE.CylinderGeometry(0.135, 0.135, 0.52, 16), MAT.accent, true, true)
  jarBody.position.y = 0.0
  for (let s = 0; s < 8; s++) {
    const a = (s / 8) * Math.PI * 2
    const spline = createMesh(new THREE.BoxGeometry(0.025, 0.44, 0.04), MAT.chrome, false)
    spline.position.set(Math.sin(a) * 0.138, 0.0, Math.cos(a) * 0.138)
    spline.rotation.y = a
    bhaAnim.hwdpJar.add(spline)
  }

  const shockSub = createMesh(new THREE.CylinderGeometry(0.142, 0.142, 0.42, 18), MAT.graphite, true, true)
  shockSub.position.y = -0.48
  const shockRing = createMesh(new THREE.TorusGeometry(0.148, 0.02, 8, 20), MAT.skyCyan, false)
  shockRing.rotation.x = Math.PI / 2
  shockRing.position.y = -0.48
  const nmdc = createMesh(new THREE.CylinderGeometry(0.148, 0.148, 0.46, 18), MAT.steelBright, true, true)
  nmdc.position.y = -0.92
  bhaAnim.hwdpJar.add(hwdpBody, hwdpUpset, jarBody, shockSub, shockRing, nmdc)
  bhaStack.add(bhaAnim.hwdpJar)

  // Módulo MWD/LWD Explodível (baterias, gamma, PCBs, bobinas, turbina pulser)
  const mwdY = -2.28
  bhaAnim.mwdCore.position.y = mwdY
  bhaStack.add(bhaAnim.mwdCore)

  bhaAnim.mwdCore.add(createMesh(new THREE.CylinderGeometry(0.092, 0.092, 1.32, 16), MAT.graphiteDeep, true))
  for (let b = 0; b < 6; b++) {
    const a = (b / 6) * Math.PI * 2
    const cell = createMesh(new THREE.CylinderGeometry(0.024, 0.024, 0.34, 10), MAT.chrome, false)
    cell.position.set(Math.cos(a) * 0.105, 0.42, Math.sin(a) * 0.105)
    const cap = createMesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 10), MAT.accent, false)
    cap.position.set(Math.cos(a) * 0.105, 0.60, Math.sin(a) * 0.105)
    bhaAnim.mwdCore.add(cell, cap)
  }

  const gammaCrystal = createMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 14), MAT.skyGlow, false)
  gammaCrystal.position.set(0.07, 0.12, 0.07)
  bhaAnim.mwdCore.add(gammaCrystal)

  for (const side of [-1, 1]) {
    const pcb = createMesh(new THREE.BoxGeometry(0.018, 0.34, 0.14), MAT.pcbDark, false)
    pcb.position.set(side * 0.102, 0.06, 0)
    bhaAnim.mwdCore.add(pcb)
    for (let ic = 0; ic < 3; ic++) {
      const chip = createMesh(new THREE.BoxGeometry(0.026, 0.05, 0.06), MAT.graphiteDeep, false)
      chip.position.set(side * 0.112, -0.04 + ic * 0.09, 0)
      bhaAnim.mwdCore.add(chip)
    }
  }

  for (const cy of [-0.18, -0.28, -0.38, -0.48]) {
    const coil = createMesh(new THREE.TorusGeometry(0.118, 0.018, 10, 24), MAT.accentGlow, false)
    coil.rotation.x = Math.PI / 2
    coil.position.y = cy
    bhaAnim.mwdCore.add(coil)
  }

  const pulserHub = createMesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 12), MAT.chrome, false)
  pulserHub.position.y = -0.62
  bhaAnim.mwdCore.add(pulserHub)
  for (let p = 0; p < 6; p++) {
    const a = (p / 6) * Math.PI * 2
    const vane = createMesh(new THREE.BoxGeometry(0.02, 0.12, 0.085), MAT.skyCyan, false)
    vane.position.set(Math.sin(a) * 0.095, -0.62, Math.cos(a) * 0.095)
    vane.rotation.y = a
    vane.rotation.x = 0.55
    bhaAnim.mwdCore.add(vane)
  }

  bhaAnim.mwdSleeveL.position.y = mwdY
  const mwdBandL = createMesh(new THREE.CylinderGeometry(0.182, 0.182, 0.12, 20, 1, false, Math.PI, Math.PI), MAT.accent, false)
  mwdBandL.position.y = 0.52
  bhaAnim.mwdSleeveL.add(createMesh(new THREE.CylinderGeometry(0.175, 0.175, 1.42, 20, 1, false, Math.PI, Math.PI), MAT.ceramic, true, true, 32), mwdBandL)
  bhaStack.add(bhaAnim.mwdSleeveL)

  bhaAnim.mwdSleeveR.position.y = mwdY
  const mwdBandR = createMesh(new THREE.CylinderGeometry(0.182, 0.182, 0.12, 20, 1, false, 0, Math.PI), MAT.accent, false)
  mwdBandR.position.y = 0.52
  bhaAnim.mwdSleeveR.add(createMesh(new THREE.CylinderGeometry(0.175, 0.175, 1.42, 20, 1, false, 0, Math.PI), MAT.ceramic, true, true, 32), mwdBandR)
  bhaStack.add(bhaAnim.mwdSleeveR)

  // Motor de Fundo PDM (Estator Grafite bipartido + Rotor Helicoidal Laranja)
  const pdmY = -3.72
  bhaAnim.pdmStatorBack.position.y = pdmY
  bhaAnim.pdmStatorBack.add(createMesh(buildThickHalfShell(0.56, -0.56, 0.175, 0.128, false, 18), MAT.graphite, true))
  bhaStack.add(bhaAnim.pdmStatorBack)

  bhaAnim.pdmStatorFront.position.y = pdmY
  bhaAnim.pdmStatorFront.add(createMesh(buildThickHalfShell(0.56, -0.56, 0.175, 0.128, true, 18), bhaAnim.pdmFrontMat, true))
  bhaStack.add(bhaAnim.pdmStatorFront)

  const rotorGeo = new THREE.CylinderGeometry(0.088, 0.088, 1.06, 20, 44)
  const rPos = rotorGeo.attributes.position
  for (let i = 0; i < rPos.count; i++) {
    const vx = rPos.getX(i)
    const vy = rPos.getY(i)
    const vz = rPos.getZ(i)
    const ang = Math.atan2(vz, vx)
    const twist = vy * 12.0
    const lobe = 1.0 + 0.24 * Math.sin(4.0 * ang + twist)
    const r = Math.hypot(vx, vz) * lobe
    const eccX = Math.cos(twist * 0.35) * 0.018
    const eccZ = Math.sin(twist * 0.35) * 0.018
    rPos.setXYZ(i, Math.cos(ang) * r + eccX, vy, Math.sin(ang) * r + eccZ)
  }
  rotorGeo.computeVertexNormals()
  bhaAnim.pdmRotor.position.y = pdmY
  bhaAnim.pdmRotor.add(createMesh(rotorGeo, MAT.accent, true))
  bhaStack.add(bhaAnim.pdmRotor)

  // Estabilizadores Espirais (String & Near-Bit)
  const buildSpiralStabilizer = (yPos: number, scaleR = 1.0) => {
    const sg = new THREE.Group()
    sg.position.y = yPos
    sg.add(createMesh(new THREE.CylinderGeometry(0.145, 0.145, 0.50, 18), MAT.graphite, true))
    for (let i = 0; i < 3; i++) {
      const bw = new THREE.Group()
      bw.rotation.y = (i * Math.PI * 2) / 3
      const blade = createMesh(new THREE.BoxGeometry(0.056, 0.42, 0.14 * scaleR), MAT.ceramic, true, true)
      blade.position.set(0, 0, 0.155 * scaleR)
      blade.rotation.z = 0.28
      const hardface = createMesh(new THREE.BoxGeometry(0.06, 0.28, 0.028), MAT.accent, false)
      hardface.position.set(0, 0, 0.228 * scaleR)
      hardface.rotation.z = 0.28
      bw.add(blade, hardface)
      sg.add(bw)
    }
    return sg
  }
  bhaAnim.stabilizers.add(buildSpiralStabilizer(-1.46, 0.96), buildSpiralStabilizer(-4.62, 1.02))
  bhaStack.add(bhaAnim.stabilizers)

  // Broca PDC 7 Lâminas Parabólicas, 49 Cortadores Diamantados + 5 Jatos
  bhaAnim.pdcBit.position.y = -5.42
  const bitShank = createMesh(new THREE.CylinderGeometry(0.14, 0.165, 0.26, 20), MAT.steelBright, true)
  bitShank.position.y = 0.24
  bhaAnim.pdcBit.add(bitShank)
  for (let th = 0; th < 4; th++) {
    const tr = createMesh(new THREE.TorusGeometry(0.142, 0.010, 6, 20), MAT.chrome, false)
    tr.rotation.x = Math.PI / 2
    tr.position.y = 0.29 + th * 0.025
    bhaAnim.pdcBit.add(tr)
  }

  const bitCrown = createMesh(new THREE.SphereGeometry(0.20, 24, 18, 0, Math.PI * 2, Math.PI * 0.34, Math.PI * 0.66), MAT.graphiteDeep, true)
  bitCrown.scale.set(1, 1.42, 1)
  bitCrown.position.y = 0.02
  bhaAnim.pdcBit.add(bitCrown)

  const cutterTopGeo = new THREE.CylinderGeometry(0.021, 0.021, 0.012, 10)
  const cutterSubGeo = new THREE.CylinderGeometry(0.021, 0.019, 0.022, 10)
  for (let b = 0; b < 7; b++) {
    const bw = new THREE.Group()
    bw.rotation.y = (b * Math.PI * 2) / 7
    const blade = createMesh(new THREE.BoxGeometry(0.038, 0.38, 0.11), MAT.graphite, true)
    blade.position.set(0, -0.03, 0.19)
    blade.rotation.x = 0.26
    blade.rotation.z = -0.20
    bw.add(blade)

    const gaugePad = createMesh(new THREE.BoxGeometry(0.044, 0.12, 0.026), b % 2 === 0 ? MAT.steelBright : MAT.accent, false)
    gaugePad.position.set(-0.016, 0.08, 0.242)
    bw.add(gaugePad)

    for (let c = 0; c < 7; c++) {
      const u = c / 6
      const r = 0.235 * Math.sin((1 - u * 0.78) * Math.PI * 0.5)
      const cy = 0.11 - u * 0.31
      const twist = -0.05 + u * 0.085
      const cWrap = new THREE.Group()
      cWrap.position.set(0.022 + twist, cy, r)
      cWrap.rotation.z = Math.PI / 2
      cWrap.rotation.x = -0.22
      const sub = createMesh(cutterSubGeo, MAT.skyCyan, false)
      const diamond = createMesh(cutterTopGeo, MAT.obsidian, false)
      diamond.position.y = 0.015
      cWrap.add(sub, diamond)
      bw.add(cWrap)
    }
    bhaAnim.pdcBit.add(bw)
  }

  for (let n = 0; n < 5; n++) {
    const ang = (n * Math.PI * 2) / 5 + 0.22
    const nozzle = createMesh(new THREE.CylinderGeometry(0.025, 0.018, 0.072, 12), MAT.skyGlow, false)
    nozzle.position.set(Math.sin(ang) * 0.125, -0.18, Math.cos(ang) * 0.125)
    bhaAnim.pdcBit.add(nozzle)
  }
  bhaStack.add(bhaAnim.pdcBit)

  /* =========================================================================
     SUBCONJUNTO 6 — CIRCUITO HIDRÁULICO BI-DIRECIONAL & CASCALHOS
     ========================================================================= */
  const mudFlow = new THREE.Group()
  wellRoot.add(mudFlow)

  let lcg = 94650
  const randDet = () => {
    lcg = (lcg * 1664525 + 1013904223) % 4294967296
    return lcg / 4294967296
  }

  const DOWN_N = 120
  const downMesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.032, 0.16, 4, 8), MAT.accentGlow, DOWN_N)
  const downOffsets = Array.from({ length: DOWN_N }, (_, i) => i / DOWN_N)
  mudFlow.add(downMesh)

  const JET_N = 55
  const jetMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.026, 6, 6), MAT.skyGlow, JET_N)
  const jetSeeds = Array.from({ length: JET_N }, (_, i) => ({
    nozzle: i % 5,
    phase: randDet(),
    spread: 0.08 + randDet() * 0.14,
  }))
  mudFlow.add(jetMesh)

  const UP_N = 180
  const upMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.038, 8, 8), MAT.skyGlow, UP_N)
  const upSeeds = Array.from({ length: UP_N }, (_, i) => ({
    offset: i / UP_N,
    angle: randDet() * Math.PI * 2,
    radius: 0.13 + randDet() * 0.055,
    spiral: 5.0 + randDet() * 4.5,
  }))
  mudFlow.add(upMesh)

  const CUT_N = 70
  const cutMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.028, 0), MAT.graphite, CUT_N)
  const cutSeeds = Array.from({ length: CUT_N }, (_, i) => ({
    offset: i / CUT_N,
    angle: randDet() * Math.PI * 2,
    radius: 0.14 + randDet() * 0.05,
    spiral: 4.0 + randDet() * 3.5,
    rot: randDet() * Math.PI,
  }))
  mudFlow.add(cutMesh)

  const _dummy = new THREE.Object3D()

  /* =========================================================================
     PRESETS DE CÂMERA (ADAPTADOS PARA PROPORÇÃO MOBILE & DESKTOP)
     ========================================================================= */
  const CAMERA_PRESETS: Record<
    VistaSimulador,
    { pos: THREE.Vector3; target: THREE.Vector3; stamp: string; title: string; sub: string }
  > = {
    hero: {
      pos: new THREE.Vector3(28.0, 2.2, 74.0),
      target: new THREE.Vector3(0, 0.2, 0),
      stamp: 'VISÃO GERAL',
      title: 'PERFURANDO VERTICAL',
      sub: '4.650 M TVD · PRUMO 0,04° · PRÉ-SAL',
    },
    rigRiser: {
      pos: new THREE.Vector3(9.2, 23.0, 16.8),
      target: new THREE.Vector3(0, 20.6, 0),
      stamp: 'RIG DP-3 & RISER 21"',
      title: 'PLATAFORMA & RISER',
      sub: 'SEMISSUB DP-3 · 6 TENSIONADORES · 8 FLUTUADORES',
    },
    bopStack: {
      pos: new THREE.Vector3(5.8, 13.8, 11.8),
      target: new THREE.Vector3(0, seabedY + 2.85, 0),
      stamp: 'BOP SUBMARINO 15K',
      title: 'DESMONTAGEM BOP 15K',
      sub: 'LMRP + H4 · DUAL ANULAR · 8 GAVETAS',
    },
    casings: {
      pos: new THREE.Vector3(9.4, 2.2, 18.2),
      target: new THREE.Vector3(0, 0.2, 0),
      stamp: 'REVESTIMENTOS 5×',
      title: 'CORTE TELESCÓPICO',
      sub: '36" · 20" · 13⅜" · 9⅝" · 7" + CIMENTO',
    },
    linerSal: {
      pos: new THREE.Vector3(5.2, -13.0, 8.8),
      target: new THREE.Vector3(0, depthToY(4180), 0),
      stamp: 'LINER 7" & ZONA SAL',
      title: 'LINER HANGER & SAL',
      sub: 'FLOAT SHOE 9⅝" · PACKER + SLIPS 7"',
    },
    bha: {
      pos: new THREE.Vector3(5.4, -20.8, 9.6),
      target: new THREE.Vector3(0, tdY + 2.0, 0),
      stamp: 'BHA · MWD · PDM · PDC',
      title: 'TEARDOWN BHA / PDC',
      sub: 'MWD ELETRÔNICA · ROTOR PDM · BROCA 7L',
    },
    geology: {
      pos: new THREE.Vector3(21.0, -2.5, 42.0),
      target: new THREE.Vector3(-0.6, -4.2, 0),
      stamp: 'ESTRATIGRAFIA PRÉ-SAL',
      title: 'ESTRATIGRAFIA 4.650M',
      sub: 'LDA 2.100M · PÓS-SAL · EVAPORITO · PRÉ-SAL',
    },
  }

  /* =========================================================================
     ESTADO INTERNO & RÓTULOS 3D FILTRADOS POR VISTA (LIMPO NO CELULAR)
     ========================================================================= */
  const state = {
    entradas: { ...opcoes.entradasIniciais },
    vista: 'hero' as VistaSimulador,
    explodeTarget: 0.0,
    cutawayTarget: 1.0,
    showLabels: true,
    showFlow: true,
    showGeology: true,
    turntable: false,
    tourAtivo: true,
    tourTempo: 0.0,
    legendaTour: BEATS_TOUR[0].caption as string,
  }

  const anim = {
    explode: 0.0,
    cutaway: 1.0,
    spinAngle: 0.0,
    flowPhase: 0.0,
    elapsed: 0.0,
  }

  const CALLOUT_SPECS: Array<{
    id: string
    titulo: string
    sub: string
    vistas: VistaSimulador[]
    anchor: () => THREE.Vector3
    ox: number
    oy: number
  }> = [
    {
      id: 'topdrive',
      titulo: 'TOP DRIVE DP-3',
      sub: '0 m · 6 tensionadores',
      vistas: ['hero', 'rigRiser'],
      anchor: () => new THREE.Vector3(-0.45, seaY + 3.6, 0),
      ox: -72,
      oy: 8,
    },
    {
      id: 'riser',
      titulo: 'RISER 21" BIPARTIDO',
      sub: '8 módulos + 4 linhas',
      vistas: ['rigRiser'],
      anchor: () => new THREE.Vector3(0.45, 16.4, 0),
      ox: 68,
      oy: -6,
    },
    {
      id: 'lmrp',
      titulo: 'LMRP & CONECTOR H4',
      sub: 'Dual anular + pods MUX',
      vistas: ['bopStack'],
      anchor: () => new THREE.Vector3(-0.85, seabedY + 3.45 + anim.explode * 3.1, 0),
      ox: -74,
      oy: 6,
    },
    {
      id: 'bop',
      titulo: 'BOP 15K · 8 BONNETS',
      sub: '2.100 m LDA · cisalhante',
      vistas: ['hero', 'bopStack', 'geology'],
      anchor: () => new THREE.Vector3(-0.95, seabedY + 1.8, 0),
      ox: -72,
      oy: 10,
    },
    {
      id: 'sapata',
      titulo: 'REVEST. 5× + CIMENTO',
      sub: '3.580 m · topo do sal',
      vistas: ['casings', 'geology'],
      anchor: () => new THREE.Vector3(0.45, depthToY(3100), 0),
      ox: 70,
      oy: -10,
    },
    {
      id: 'liner',
      titulo: 'LINER HANGER 7"',
      sub: '4.120 m · packer + slips',
      vistas: ['linerSal', 'casings'],
      anchor: () => new THREE.Vector3(0.32, depthToY(4120), 0),
      ox: 70,
      oy: -14,
    },
    {
      id: 'mwd',
      titulo: 'MWD / LWD ELETRÔNICA',
      sub: 'Baterias · gamma · bobinas',
      vistas: ['bha'],
      anchor: () => new THREE.Vector3(-0.22, bhaStack.position.y - 2.28, 0),
      ox: -72,
      oy: -8,
    },
    {
      id: 'pdm',
      titulo: 'PDM + BROCA PDC 7L',
      sub: '4.650 m TD · 49 cortadores',
      vistas: ['hero', 'bha', 'geology'],
      anchor: () => new THREE.Vector3(0.24, bhaStack.position.y - 4.45 - anim.explode * 0.35, 0),
      ox: 70,
      oy: -8,
    },
  ]

  const camGoal = {
    pos: new THREE.Vector3(),
    target: new THREE.Vector3(),
    active: false,
  }

  const calcularPosPreset = (vista: VistaSimulador) => {
    const preset = CAMERA_PRESETS[vista]
    const aspect = camera.aspect || 1.15
    // Compensa telas estreitas (celular) para que estruturas largas (BOP explodido, Rig) não cortem nas laterais
    const fatorMobile = vista === 'hero' || vista === 'geology' ? (aspect < 1.15 ? 1.08 : 1.0) : aspect < 1.25 ? Math.min(1.32, 1.25 / Math.max(0.78, aspect)) : 1.0
    const offset = preset.pos.clone().sub(preset.target).multiplyScalar(fatorMobile)
    return { pos: preset.target.clone().add(offset), target: preset.target.clone() }
  }

  let lastTourBeat = -1

  const irParaVista = (vista: VistaSimulador, porTour = false) => {
    state.vista = vista
    const { pos, target } = calcularPosPreset(vista)
    camGoal.pos.copy(pos)
    camGoal.target.copy(target)
    camGoal.active = true
    if (!porTour) {
      state.legendaTour = `Operador · foco ${CAMERA_PRESETS[vista].stamp.toLowerCase()}`
    }
  }

  const aplicarBeatTour = (tourT: number, force = false) => {
    let idx = BEATS_TOUR.findIndex((b) => tourT >= b.start && tourT < b.end)
    if (idx === -1) idx = BEATS_TOUR.length - 1
    if (idx !== lastTourBeat || force) {
      lastTourBeat = idx
      const beat = BEATS_TOUR[idx]
      state.explodeTarget = beat.explode
      state.cutawayTarget = beat.cutaway
      state.legendaTour = beat.caption
      irParaVista(beat.vista, true)
    }
  }

  controls.addEventListener('start', () => {
    camGoal.active = false
    if (state.tourAtivo) {
      state.tourAtivo = false
      state.legendaTour = 'Controle manual · órbita livre'
    }
  })

  // Pose inicial imediata
  const initPose = calcularPosPreset('hero')
  camera.position.copy(initPose.pos)
  controls.target.copy(initPose.target)
  controls.update()

  const updateMudFlow = (phase: number) => {
    mudFlow.visible = state.showFlow
    if (!state.showFlow) return

    for (let i = 0; i < DOWN_N; i++) {
      const u = (downOffsets[i] + phase) % 1.0
      const y = depthToY(u * (POCO_CONFIG.TD_PADRAO - 20))
      _dummy.position.set(0, y, 0.038)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.setScalar(1.0)
      _dummy.updateMatrix()
      downMesh.setMatrixAt(i, _dummy.matrix)
    }
    downMesh.instanceMatrix.needsUpdate = true

    const bitWorldY = bhaStack.position.y + bhaAnim.pdcBit.position.y - 0.18
    for (let i = 0; i < JET_N; i++) {
      const s = jetSeeds[i]
      const life = (s.phase + phase * 6.5) % 1.0
      const ang = (s.nozzle * Math.PI * 2) / 5 + 0.22 + anim.spinAngle * 1.45
      const r = 0.125 + life * s.spread * 1.45
      const y = bitWorldY - life * 0.42 + (life > 0.65 ? (life - 0.65) * 0.7 : 0)
      _dummy.position.set(Math.sin(ang) * r, y, Math.cos(ang) * r)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.setScalar(1.25 - life * 0.75)
      _dummy.updateMatrix()
      jetMesh.setMatrixAt(i, _dummy.matrix)
    }
    jetMesh.instanceMatrix.needsUpdate = true

    for (let i = 0; i < UP_N; i++) {
      const s = upSeeds[i]
      const u = 1.0 - ((s.offset + phase * 0.78) % 1.0)
      const md = u * (POCO_CONFIG.TD_PADRAO - 25)
      const y = depthToY(md)
      const th = s.angle + u * s.spiral * Math.PI
      const r = md < POCO_CONFIG.LDA ? s.radius * 1.15 : s.radius
      _dummy.position.set(Math.cos(th) * r, y, Math.sin(th) * r * 0.88)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.setScalar(0.84 + 0.30 * Math.sin(th))
      _dummy.updateMatrix()
      upMesh.setMatrixAt(i, _dummy.matrix)
    }
    upMesh.instanceMatrix.needsUpdate = true

    for (let i = 0; i < CUT_N; i++) {
      const s = cutSeeds[i]
      const u = 1.0 - ((s.offset + phase * 0.72) % 1.0)
      const md = u * (POCO_CONFIG.TD_PADRAO - 25)
      const y = depthToY(md)
      const th = s.angle + u * s.spiral * Math.PI
      const r = md < POCO_CONFIG.LDA ? s.radius * 1.12 : s.radius
      _dummy.position.set(Math.cos(th) * r, y, Math.sin(th) * r * 0.88)
      _dummy.rotation.set(s.rot + phase * 8, s.rot * 1.4, phase * 5)
      _dummy.scale.setScalar(0.85)
      _dummy.updateMatrix()
      cutMesh.setMatrixAt(i, _dummy.matrix)
    }
    cutMesh.instanceMatrix.needsUpdate = true
  }

  const _proj = new THREE.Vector3()
  const projetarRotulos = (): RotuloProjetado[] => {
    if (!state.showLabels) return []
    const w = canvas.clientWidth || initW
    const h = canvas.clientHeight || initH
    const compacto = w < 540
    const padX = compacto ? 76 : 96
    const padTop = 54 // nunca colide com os botões Explodir / Corte no topo
    const padBot = 62 // nunca colide com o carimbo do modo na base

    const ativos = CALLOUT_SPECS.filter((c) => c.vistas.includes(state.vista))
    const proj: RotuloProjetado[] = []

    for (const cfg of ativos) {
      const wp = cfg.anchor().clone()
      wellRoot.localToWorld(wp)
      _proj.copy(wp).project(camera)
      if (_proj.z > 1.0) continue
      const sx = (_proj.x * 0.5 + 0.5) * w
      const sy = (-_proj.y * 0.5 + 0.5) * h
      const visivel = sx > 10 && sx < w - 10 && sy > 18 && sy < h - 18
      if (!visivel) continue

      const ox = compacto ? cfg.ox * 0.92 : cfg.ox * 1.25
      const lx = Math.max(padX, Math.min(w - padX, sx + ox))
      const ly = Math.max(padTop, Math.min(h - padBot, sy + cfg.oy))
      proj.push({ id: cfg.id, titulo: cfg.titulo, sub: cfg.sub, sx, sy, lx, ly, visivel })
    }

    // Evita sobreposição vertical entre rótulos próximos
    proj.sort((a, b) => a.ly - b.ly)
    for (let i = 1; i < proj.length; i++) {
      if (Math.abs(proj[i].lx - proj[i - 1].lx) < 135 && proj[i].ly - proj[i - 1].ly < 38) {
        proj[i].ly = Math.min(h - padBot, proj[i - 1].ly + 38)
      }
    }
    return proj
  }

  const applyTransforms = (eng: TelemetriaPoco, dt: number, instant = false) => {
    const damp = instant ? 1 : 1 - Math.exp(-5.8 * dt)
    anim.explode += (state.explodeTarget - anim.explode) * damp
    anim.cutaway += (state.cutawayTarget - anim.cutaway) * damp

    const exp = anim.explode
    const cut = anim.cutaway

    geology.visible = state.showGeology

    // Reação visual sutil ao diâmetro de fase escolhido na aba Hidráulica
    const escalaBroca = state.entradas.dPocoIn > 15 ? 1.22 : state.entradas.dPocoIn > 10 ? 1.11 : 1.0
    bhaAnim.pdcBit.scale.set(escalaBroca, 1, escalaBroca)

    topDriveGroup.position.y = 1.95 + eng.heave
    anim.spinAngle += eng.angularSpeed * dt
    topDriveSpindle.rotation.y = anim.spinAngle * 1.4
    drillStringGroup.rotation.y = anim.spinAngle
    bhaAnim.spinCore.rotation.y = anim.spinAngle * 1.45
    bhaAnim.hwdpJar.rotation.y = anim.spinAngle
    bhaAnim.pdmRotor.rotation.y = anim.spinAngle * 2.2
    bhaAnim.stabilizers.rotation.y = anim.spinAngle * 1.45
    bhaAnim.pdcBit.rotation.y = anim.spinAngle * 1.45

    // Riser 21"
    const buoyOut = exp * 1.08 + cut * 0.10
    for (const g of buoyHalvesL) g.position.x = -buoyOut
    for (const g of buoyHalvesR) g.position.x = buoyOut
    for (const ln of auxLines) {
      ln.mesh.position.x = ln.bx + ln.dx * exp * 0.48
      ln.mesh.position.z = ln.bz + ln.dz * exp * 0.48
    }
    riserInnerFront.position.z = exp * 0.56
    if (exp > 0.06) {
      riserInnerFront.visible = true
      riserFrontMat.opacity = THREE.MathUtils.lerp(0.20, 0.94, exp)
    } else {
      riserInnerFront.visible = cut < 0.90
      riserFrontMat.opacity = 1.0 - cut * 0.95
    }

    // Pilha BOP 15K
    bopAnim.lmrp.position.y = 2.74 + exp * 3.2
    for (const w of bopAnim.annularSplitL) w.position.x = -exp * 0.28
    for (const w of bopAnim.annularSplitR) w.position.x = exp * 0.28
    bopAnim.frameFront.position.z = exp * 1.65
    bopAnim.frameFront.visible = !(cut > 0.78 && exp < 0.06)
    for (const b of bopAnim.bonnetsL) b.g.position.x = b.baseX - exp * 1.12
    for (const b of bopAnim.bonnetsR) b.g.position.x = b.baseX + exp * 1.12
    for (const r of bopAnim.ramBlocksL) r.g.position.x = r.baseX - exp * 0.42
    for (const r of bopAnim.ramBlocksR) r.g.position.x = r.baseX + exp * 0.42

    // Coluna Telescópica 5× + Slips Liner Hanger
    for (const c of casingFrontHalves) {
      c.mesh.position.z = exp * c.stepZ
      c.mesh.position.x = exp * c.stepX
      if (exp > 0.06) {
        c.mesh.visible = true
        c.mat.opacity = THREE.MathUtils.lerp(0.18, 0.95, exp)
      } else {
        c.mesh.visible = cut < 0.92
        c.mat.opacity = 1.0 - cut * 0.96
      }
    }
    for (const c of casingBackHalves) c.mesh.position.z = exp * c.backZ
    for (const sl of linerSlips) {
      const r = sl.baseR + exp * 0.16
      sl.g.position.x = Math.sin(sl.ang) * r
      sl.g.position.z = Math.cos(sl.ang) * r
    }

    // BHA
    bhaAnim.hwdpJar.position.y = -0.60 + exp * 0.30
    bhaAnim.mwdSleeveL.position.x = -exp * 0.46
    bhaAnim.mwdSleeveR.position.x = exp * 0.46
    bhaAnim.pdmStatorFront.position.z = exp * 0.48
    if (exp > 0.06) {
      bhaAnim.pdmStatorFront.visible = true
      bhaAnim.pdmFrontMat.opacity = THREE.MathUtils.lerp(0.18, 0.92, exp)
    } else {
      bhaAnim.pdmStatorFront.visible = cut < 0.85
      bhaAnim.pdmFrontMat.opacity = 1.0 - cut * 0.95
    }
    bhaAnim.pdcBit.position.y = -5.42 - exp * 0.65

    // Fluxo de lama
    anim.flowPhase = (anim.flowPhase + eng.flowSpeed * dt) % 1.0
    updateMudFlow(anim.flowPhase)

    // Mesa giratória
    if (state.turntable) wellRoot.rotation.y += dt * 0.28
    else wellRoot.rotation.y += (0 - wellRoot.rotation.y) * damp

    // Transição de câmera
    if (camGoal.active) {
      camera.position.lerp(camGoal.pos, damp)
      controls.target.lerp(camGoal.target, damp)
      if (camera.position.distanceTo(camGoal.pos) < 0.04 && controls.target.distanceTo(camGoal.target) < 0.04) {
        camGoal.active = false
      }
    }
  }

  const redimensionar = () => {
    const w = Math.max(240, canvas.clientWidth)
    const h = Math.max(200, canvas.clientHeight)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
  }

  const ro = new ResizeObserver(redimensionar)
  ro.observe(canvas)

  let vivo = true
  let rafId = 0
  let prevNow = performance.now()
  let lastEmit = 0

  const emitirEstado = (eng: TelemetriaPoco) => {
    const preset = CAMERA_PRESETS[state.vista]
    const beatIdx = Math.min(BEATS_TOUR.length - 1, Math.floor((state.tourTempo / DURACAO_TOUR) * BEATS_TOUR.length))
    opcoes.aoAtualizar({
      vista: state.vista,
      tituloModo: preset.title,
      subModo: preset.sub,
      legendaTour: state.legendaTour,
      tourAtivo: state.tourAtivo,
      tourTempo: state.tourTempo,
      tourDuracao: DURACAO_TOUR,
      beatIdx,
      explode: anim.explode,
      cutaway: anim.cutaway,
      telemetria: eng,
      rotulos: projetarRotulos(),
    })
  }

  // Handle determinístico para a revisão visual GPU da skill teardown
  window.__SIM_POCO = {
    pronto: true,
    pose: (vista, explode, cut, tema) => {
      state.tourAtivo = false
      state.explodeTarget = Math.max(0, Math.min(1, explode))
      state.cutawayTarget = Math.max(0, Math.min(1, cut))
      if (tema) aplicarTema(tema)
      irParaVista(vista, false)
      const { pos, target } = calcularPosPreset(vista)
      camera.position.copy(pos)
      controls.target.copy(target)
      camGoal.active = false
      controls.update()
      const eng = calcularFisicaPoco(anim.elapsed, state.entradas)
      applyTransforms(eng, 0.016, true)
      renderer.render(scene, camera)
      emitirEstado(eng)
    },
  }

  const loop = (now: number) => {
    if (!vivo) return
    rafId = requestAnimationFrame(loop)
    if (document.hidden) {
      prevNow = now
      return
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000))
    prevNow = now
    anim.elapsed += dt

    if (state.tourAtivo) {
      state.tourTempo = (state.tourTempo + dt) % DURACAO_TOUR
      aplicarBeatTour(state.tourTempo, false)
    }

    const eng = calcularFisicaPoco(anim.elapsed, state.entradas)
    applyTransforms(eng, dt)
    controls.update()
    renderer.render(scene, camera)

    // Telemetria e projeção de rótulos a ~16 Hz para manter 60 fps fluidos no celular
    if (now - lastEmit >= 60) {
      lastEmit = now
      emitirEstado(eng)
    }
  }

  // Render inicial imediato (evita frame vazio)
  const engInit = calcularFisicaPoco(0, state.entradas)
  applyTransforms(engInit, 0.016, true)
  renderer.render(scene, camera)
  emitirEstado(engInit)
  rafId = requestAnimationFrame(loop)

  return {
    setEntradas: (e) => {
      state.entradas = { ...e }
    },
    setTema: aplicarTema,
    irParaVista: (vista, porTour = false) => {
      if (!porTour) state.tourAtivo = false
      irParaVista(vista, porTour)
    },
    setExplodido: (norm) => {
      state.tourAtivo = false
      state.explodeTarget = Math.max(0, Math.min(1, norm))
    },
    setCorte: (norm) => {
      state.tourAtivo = false
      state.cutawayTarget = Math.max(0, Math.min(1, norm))
    },
    setFluxo: (v) => {
      state.showFlow = v
    },
    setGeologia: (v) => {
      state.showGeology = v
    },
    setRotulos: (v) => {
      state.showLabels = v
    },
    setRotacao: (v) => {
      state.turntable = v
    },
    setTourAtivo: (v) => {
      state.tourAtivo = v
      if (v) lastTourBeat = -1
    },
    setTourTempo: (seg) => {
      state.tourAtivo = false
      state.tourTempo = Math.max(0, Math.min(DURACAO_TOUR, seg))
      aplicarBeatTour(state.tourTempo, true)
    },
    irParaBeat: (idx) => {
      const b = BEATS_TOUR[Math.max(0, Math.min(BEATS_TOUR.length - 1, idx))]
      state.tourAtivo = false
      state.tourTempo = b.start + 0.05
      aplicarBeatTour(state.tourTempo, true)
    },
    redimensionar,
    destruir: () => {
      vivo = false
      cancelAnimationFrame(rafId)
      ro.disconnect()
      controls.dispose()
      if (window.__SIM_POCO) delete window.__SIM_POCO
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose()
        const mat = (obj as THREE.Mesh).material
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose())
        else if (mat) mat.dispose()
      })
      envRT?.dispose()
      renderer.dispose()
    },
  }
}
