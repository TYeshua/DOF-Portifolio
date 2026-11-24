import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import {
  ADOUE_CONFIG,
  AMOSTRAS_LAB,
  calcularMetricasAdoue,
  limitesBlocoFt,
  PERFIL_ADOUE,
  type ClasseSuporte,
  type MetricasOOF,
  type ParametrosAdoue,
} from './dadosAdoue1H'
import type { Tema } from './tema'

export type VistaAdoue = 'geral' | 'fontes' | 'fusao' | 'blocos' | 'sintetico' | 'payzone'

export type RotuloAdoue = {
  id: string
  titulo: string
  sub: string
  sx: number
  sy: number
  lx: number
  ly: number
}

export type EstadoCenaAdoue = {
  vista: VistaAdoue
  tituloModo: string
  subModo: string
  legendaTour: string
  tourAtivo: boolean
  tourTempo: number
  tourDuracao: number
  beatIdx: number
  progresso: number // 0..1 (Fontes -> Fusão -> Blocos CV -> Perfil Sintético)
  explode: number // 0..1
  profundidadeCursorFt: number
  metricas: MetricasOOF
  rotulos: RotuloAdoue[]
}

export type ControladorAdoue = {
  setParametros: (p: ParametrosAdoue) => void
  setTema: (t: Tema) => void
  irParaVista: (v: VistaAdoue, porTour?: boolean) => void
  setProgresso: (norm: number) => void
  setExplodido: (norm: number) => void
  setRotulos: (v: boolean) => void
  setRotacao: (v: boolean) => void
  setTourAtivo: (v: boolean) => void
  setTourTempo: (seg: number) => void
  irParaBeat: (idx: number) => void
  focarProfundidade: (ft: number) => void
  redimensionar: () => void
  destruir: () => void
}

export const DURACAO_TOUR_ADOUE = 14.0

export const BEATS_ADOUE = [
  {
    start: 0,
    end: 2.8,
    vista: 'fontes' as VistaAdoue,
    progresso: 0.06,
    explode: 0.0,
    rotulo: '01 Fontes',
    caption: '01 Dados separados · perfis geofísicos × ED-XRF e testemunho',
  },
  {
    start: 2.8,
    end: 5.6,
    vista: 'fusao' as VistaAdoue,
    progresso: 0.44,
    explode: 0.0,
    rotulo: '02 Fusão',
    caption: '02 Integração ±0,50 ft · 385 variáveis → 180 árvores Extra-Trees',
  },
  {
    start: 5.6,
    end: 8.4,
    vista: 'blocos' as VistaAdoue,
    progresso: 0.72,
    explode: 0.15,
    rotulo: '03 Blocos CV',
    caption: '03 Validação espacial · 6 blocos contíguos + faixa de exclusão ε',
  },
  {
    start: 8.4,
    end: 11.2,
    vista: 'sintetico' as VistaAdoue,
    progresso: 1.0,
    explode: 0.0,
    rotulo: '04 Sintético',
    caption: '04 Perfil contínuo P10–P50–P90 + classe de suporte no Cline',
  },
  {
    start: 11.2,
    end: 14.0,
    vista: 'geral' as VistaAdoue,
    progresso: 1.0,
    explode: 0.92,
    rotulo: '05 Explodida',
    caption: '05 Teardown completo · camadas paralelas do fluxo Adoue 1H',
  },
] as const

const COL_TOP_Y = 10.5
const COL_BOT_Y = -10.5
const COL_H = COL_TOP_Y - COL_BOT_Y // 21 unidades

function ftToY(ft: number): number {
  const norm = Math.max(0, Math.min(1, (ft - ADOUE_CONFIG.TOP_FT) / (ADOUE_CONFIG.BOT_FT - ADOUE_CONFIG.TOP_FT)))
  return COL_TOP_Y - norm * COL_H
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v))
}

function smoothstep(a: number, b: number, x: number) {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

declare global {
  interface Window {
    __SIM_ADOUE?: {
      pronto: boolean
      pose: (vista: VistaAdoue, progresso: number, explode: number, tema?: Tema) => void
    }
  }
}

export function criarCenaAdoue1H(
  canvas: HTMLCanvasElement,
  opcoes: {
    parametrosIniciais: ParametrosAdoue
    temaInicial: Tema
    aoAtualizar: (st: EstadoCenaAdoue) => void
  },
): ControladorAdoue {
  const scene = new THREE.Scene()
  const initW = Math.max(240, canvas.clientWidth || 380)
  const initH = Math.max(220, canvas.clientHeight || 340)

  const camera = new THREE.PerspectiveCamera(38, initW / initH, 0.1, 220)
  camera.position.set(11.0, 1.5, 30.0)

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
  controls.minDistance = 5.5
  controls.maxDistance = 68
  controls.target.set(0, 0, 0)

  // Iluminação de estúdio adaptável
  const hemiLight = new THREE.HemisphereLight(0xfffaf4, 0x262830, 1.12)
  scene.add(hemiLight)

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.55)
  keyLight.position.set(18, 24, 22)
  keyLight.castShadow = true
  keyLight.shadow.mapSize.set(1024, 1024)
  keyLight.shadow.camera.near = 2
  keyLight.shadow.camera.far = 90
  keyLight.shadow.camera.left = -18
  keyLight.shadow.camera.right = 18
  keyLight.shadow.camera.top = 18
  keyLight.shadow.camera.bottom = -18
  keyLight.shadow.bias = -0.0004
  scene.add(keyLight)

  const rimLight = new THREE.DirectionalLight(0xffcfb3, 0.92)
  rimLight.position.set(-20, 12, -18)
  scene.add(rimLight)

  const fillLight = new THREE.DirectionalLight(0xbbe6ff, 0.62)
  fillLight.position.set(10, -16, 14)
  scene.add(fillLight)

  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.16 })
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), shadowMat)
  shadowPlane.rotation.x = -Math.PI / 2
  shadowPlane.position.y = COL_BOT_Y - 1.15
  shadowPlane.receiveShadow = true
  scene.add(shadowPlane)

  // Materiais PBR consistentes com o portfólio
  const MAT = {
    ceramic: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.34, metalness: 0.08 }),
    ceramicDim: new THREE.MeshStandardMaterial({ color: 0xddd6c8, roughness: 0.42, metalness: 0.08 }),
    graphite: new THREE.MeshStandardMaterial({ color: 0x24272e, roughness: 0.40, metalness: 0.56 }),
    graphiteDeep: new THREE.MeshStandardMaterial({ color: 0x14161b, roughness: 0.34, metalness: 0.68 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x9aa3b2, roughness: 0.24, metalness: 0.86 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe6ebf2, roughness: 0.12, metalness: 0.96 }),
    accent: new THREE.MeshStandardMaterial({ color: 0xff5500, roughness: 0.26, metalness: 0.28 }),
    accentGlow: new THREE.MeshStandardMaterial({ color: 0xff5500, emissive: 0xcc3800, emissiveIntensity: 0.58, roughness: 0.22, metalness: 0.25 }),
    cyan: new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.24, metalness: 0.30 }),
    cyanGlow: new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.46, roughness: 0.22, metalness: 0.24 }),
    emerald: new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.28, metalness: 0.25 }),
    amber: new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.30, metalness: 0.24 }),
    crimson: new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.38, roughness: 0.26, metalness: 0.24 }),
    ribbonP10P90: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0369a1,
      emissiveIntensity: 0.22,
      roughness: 0.35,
      metalness: 0.1,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    ribbonLogGr: new THREE.MeshStandardMaterial({
      color: 0x10b981,
      roughness: 0.4,
      metalness: 0.1,
      transparent: true,
      opacity: 0.20,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    ribbonLogRes: new THREE.MeshStandardMaterial({
      color: 0xff5500,
      roughness: 0.4,
      metalness: 0.1,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    blockTrain: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.32,
      metalness: 0.18,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    }),
    blockVal: new THREE.MeshStandardMaterial({
      color: 0xff5500,
      emissive: 0xcc3800,
      emissiveIntensity: 0.28,
      roughness: 0.28,
      metalness: 0.22,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
    bufferExcl: new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xbe123c,
      emissiveIntensity: 0.45,
      roughness: 0.26,
      metalness: 0.18,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    }),
    edgeLine: new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16 }),
    edgeAccent: new THREE.LineBasicMaterial({ color: 0xff5500, transparent: true, opacity: 0.85 }),
    edgeCyan: new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 }),
    synthGlass: new THREE.MeshStandardMaterial({
      color: 0x111217,
      roughness: 0.4,
      metalness: 0.1,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  }

  const aplicarTema = (tema: Tema) => {
    if (tema === 'escuro') {
      hemiLight.color.setHex(0xfffaf4)
      hemiLight.groundColor.setHex(0x282b33)
      hemiLight.intensity = 1.15
      keyLight.intensity = 1.62
      rimLight.intensity = 1.02
      shadowMat.opacity = 0.22
      MAT.edgeLine.color.setHex(0xffffff)
      MAT.edgeLine.opacity = 0.14
      MAT.synthGlass.color.setHex(0x111217)
      MAT.synthGlass.opacity = 0.58
    } else {
      hemiLight.color.setHex(0xfffdf9)
      hemiLight.groundColor.setHex(0xcbc4b8)
      hemiLight.intensity = 1.04
      keyLight.intensity = 1.48
      rimLight.intensity = 0.82
      shadowMat.opacity = 0.11
      MAT.edgeLine.color.setHex(0x18181b)
      MAT.edgeLine.opacity = 0.22
      MAT.synthGlass.color.setHex(0xf8f5ef)
      MAT.synthGlass.opacity = 0.62
    }
  }
  aplicarTema(opcoes.temaInicial)

  const root = new THREE.Group()
  scene.add(root)

  /* =========================================================================
     1. TESTEMUNHO ESTRATIFICADO CENTRAL (INTERVALO CLINE, 7.136–7.422 FT)
        + RÉGUA VERTICAL DE PROFUNDIDADE
     ========================================================================= */
  const coreGroup = new THREE.Group()
  root.add(coreGroup)

  // Pedestal técnico inferior e anel superior do testemunho
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, 0.28, 32), MAT.graphite)
  basePlate.position.y = COL_BOT_Y - 0.35
  basePlate.castShadow = true
  basePlate.receiveShadow = true
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.04, 10, 32), MAT.accent)
  baseRing.rotation.x = Math.PI / 2
  baseRing.position.y = COL_BOT_Y - 0.20
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.02, 0.22, 32), MAT.graphite)
  topCap.position.y = COL_TOP_Y + 0.22
  coreGroup.add(basePlate, baseRing, topCap)

  // Lâminas sedimentares do testemunho Cline (coloridas por riqueza orgânica / carbonato real!)
  const CORE_SLICES = PERFIL_ADOUE.length
  const sliceH = COL_H / CORE_SLICES
  const coreGeo = new THREE.CylinderGeometry(0.76, 0.76, sliceH * 0.96, 22)
  const coreMat = new THREE.MeshStandardMaterial({ roughness: 0.56, metalness: 0.14 })
  const coreInst = new THREE.InstancedMesh(coreGeo, coreMat, CORE_SLICES)
  coreInst.castShadow = true
  coreInst.receiveShadow = true

  const _m4 = new THREE.Matrix4()
  const _col = new THREE.Color()
  PERFIL_ADOUE.forEach((lv, i) => {
    const y = ftToY(lv.ft)
    const rScale = 1.0 - lv.caXrf * 0.06 + (lv.cotP50 > 5.0 ? 0.04 : 0)
    _m4.makeScale(rScale, 1, rScale)
    _m4.setPosition(0, y, 0)
    coreInst.setMatrixAt(i, _m4)
    // Folhelho orgânico rico (grafite escuro), folhelho intermediário (cinza), carbonato (areia claro)
    if (lv.caXrf > 0.65) _col.setHex(0xd9d0be)
    else if (lv.cotP50 >= 4.5) _col.setHex(0x1b1c20)
    else if (lv.cotP50 >= 2.2) _col.setHex(0x3a3d45)
    else _col.setHex(0x6d6a63)
    coreInst.setColorAt(i, _col)
  })
  coreInst.instanceMatrix.needsUpdate = true
  if (coreInst.instanceColor) coreInst.instanceColor.needsUpdate = true
  coreGroup.add(coreInst)

  // Régua vertical de profundidade (7.150..7.400 ft)
  const rulerGroup = new THREE.Group()
  const rulerX = -6.8
  rulerGroup.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(rulerX, COL_TOP_Y, 0), new THREE.Vector3(rulerX, COL_BOT_Y, 0)]),
      new THREE.LineBasicMaterial({ color: 0xff5500, transparent: true, opacity: 0.45 }),
    ),
  )
  for (let ft = 7150; ft <= 7400; ft += 25) {
    const y = ftToY(ft)
    const major = ft % 50 === 0
    rulerGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(rulerX, y, 0),
          new THREE.Vector3(rulerX + (major ? 0.65 : 0.30), y, 0),
        ]),
        new THREE.LineBasicMaterial({ color: major ? 0xff5500 : 0x8c877e, transparent: true, opacity: major ? 0.85 : 0.45 }),
      ),
    )
    if (major) {
      const pin = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), MAT.accent)
      pin.position.set(rulerX, y, 0)
      rulerGroup.add(pin)
    }
  }
  root.add(rulerGroup)

  /* =========================================================================
     2. TRILHO ESQUERDO — PERFIS GEOFÍSICOS CONTÍNUOS (12 CURVAS WIRELINE)
        (Raio Gama GR em esmeralda + Resistividade log10(R) em Laranja Segurança)
     ========================================================================= */
  const logsGroup = new THREE.Group()
  root.add(logsGroup)

  // Moldura metálica fina dos perfis geofísicos
  const logRailL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, COL_H + 0.5, 10), MAT.steel)
  logRailL.position.set(-1.35, 0, 0)
  const logRailR = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, COL_H + 0.5, 10), MAT.steel)
  logRailR.position.set(1.35, 0, 0)
  logsGroup.add(logRailL, logRailR)

  for (const yBar of [COL_TOP_Y + 0.2, COL_BOT_Y - 0.2]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 0.22), MAT.graphite)
    bar.position.y = yBar
    logsGroup.add(bar)
  }

  // Constrói tubo 3D + fita translúcida para uma série
  function criarCurva3D(
    pontos: THREE.Vector3[],
    baseX: number,
    matTubo: THREE.Material,
    matFita: THREE.Material,
    raio = 0.068,
  ) {
    const grp = new THREE.Group()
    const curve = new THREE.CatmullRomCurve3(pontos)
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 150, raio, 8, false), matTubo)
    tube.castShadow = true
    grp.add(tube)

    // Fita de área até a linha base
    const pos: number[] = []
    const idx: number[] = []
    for (let i = 0; i < pontos.length; i++) {
      const p = pontos[i]
      pos.push(baseX, p.y, p.z, p.x, p.y, p.z)
      if (i < pontos.length - 1) {
        const a = i * 2
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
    const gRibbon = new THREE.BufferGeometry()
    gRibbon.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    gRibbon.setIndex(idx)
    gRibbon.computeVertexNormals()
    grp.add(new THREE.Mesh(gRibbon, matFita))
    return grp
  }

  const grPts = PERFIL_ADOUE.map((lv) => new THREE.Vector3(-1.25 + ((lv.grApi - 25) / 195) * 1.15, ftToY(lv.ft), 0.14))
  const resPts = PERFIL_ADOUE.map((lv) => new THREE.Vector3(0.08 + ((lv.logRes - 1.0) / 2.2) * 1.18, ftToY(lv.ft), 0.14))
  const sonicPts = PERFIL_ADOUE.map(
    (lv) => new THREE.Vector3(-0.35 + ((lv.cotP50 / 8.5) * 0.45 + (1 - lv.caXrf) * 0.25), ftToY(lv.ft), -0.18),
  )

  logsGroup.add(criarCurva3D(grPts, -1.25, MAT.emerald, MAT.ribbonLogGr, 0.056))
  logsGroup.add(criarCurva3D(resPts, 0.08, MAT.accent, MAT.ribbonLogRes, 0.062))
  logsGroup.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sonicPts), 120, 0.028, 6, false), MAT.chrome))

  /* =========================================================================
     3. TRILHO DIREITO — GEOQUÍMICA DISCRETA (COT & S2) + ESPECTRO ED-XRF (30 EL.)
     ========================================================================= */
  const xrfGroup = new THREE.Group()
  root.add(xrfGroup)

  // Rack cerâmico-metálico das 30 curvas elementares ED-XRF
  const xrfSubGroup = new THREE.Group()
  xrfGroup.add(xrfSubGroup)

  const xrfRail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, COL_H + 0.5, 10), MAT.steel)
  xrfRail.position.set(0.95, 0, 0)
  xrfSubGroup.add(xrfRail)

  // Barras horizontais espectrais ED-XRF (Ciano = Redox U/Mo/V; Cerâmica = Ca carbonático; Aço = Si/Al/K)
  const XRF_BARS = 72
  const xrfRedoxInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.11, 0.11), MAT.cyanGlow, XRF_BARS)
  const xrfCaInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.09, 0.09), MAT.ceramic, XRF_BARS)
  const xrfSiAlInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.08, 0.08), MAT.steel, XRF_BARS)

  for (let i = 0; i < XRF_BARS; i++) {
    const lv = PERFIL_ADOUE[Math.min(PERFIL_ADOUE.length - 1, i * 2)]
    const y = ftToY(lv.ft)

    const wRedox = 0.25 + lv.redoxXrf * 1.15
    _m4.makeScale(wRedox, 1, 1)
    _m4.setPosition(0.15 + wRedox * 0.5, y, 0.24)
    xrfRedoxInst.setMatrixAt(i, _m4)

    const wCa = 0.18 + lv.caXrf * 1.05
    _m4.makeScale(wCa, 1, 1)
    _m4.setPosition(0.15 + wCa * 0.5, y + 0.07, -0.02)
    xrfCaInst.setMatrixAt(i, _m4)

    const wSi = 0.22 + (1 - lv.caXrf) * 0.82
    _m4.makeScale(wSi, 1, 1)
    _m4.setPosition(0.15 + wSi * 0.5, y - 0.07, -0.24)
    xrfSiAlInst.setMatrixAt(i, _m4)
  }
  xrfRedoxInst.instanceMatrix.needsUpdate = true
  xrfCaInst.instanceMatrix.needsUpdate = true
  xrfSiAlInst.instanceMatrix.needsUpdate = true
  xrfSubGroup.add(xrfRedoxInst, xrfCaInst, xrfSiAlInst)

  // Pontos laboratoriais discretos (COT denso = esferas grafite/âmbar; Rock-Eval & S2 = cubos/tetraedros)
  const labGroup = new THREE.Group()
  xrfGroup.add(labGroup)

  const amostrasDenso = AMOSTRAS_LAB.filter((a) => a.tipo === 'denso')
  const amostrasRe = AMOSTRAS_LAB.filter((a) => a.tipo === 'rockeval')

  const densoMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.22, metalness: 0.35 })
  const densoInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.115, 10, 10), densoMat, amostrasDenso.length)
  densoInst.castShadow = true

  const reMat = new THREE.MeshStandardMaterial({ color: 0xff5500, roughness: 0.24, metalness: 0.30 })
  const reInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), reMat, amostrasRe.length)
  reInst.castShadow = true

  const s2Inst = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.135, 0), MAT.crimson, amostrasRe.length)
  s2Inst.castShadow = true

  labGroup.add(densoInst, reInst, s2Inst)

  /* =========================================================================
     4. CÂMARA DE FUSÃO ±0,50 FT & ENSEMBLE EXTRA-TREES (180 ÁRVORES · 385 VAR.)
     ========================================================================= */
  const fusionGroup = new THREE.Group()
  root.add(fusionGroup)

  // Anel scanner móvel (±0,50 ft)
  const scanRing = new THREE.Group()
  const outerScan = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.055, 12, 42), MAT.accentGlow)
  outerScan.rotation.x = Math.PI / 2
  const innerScan = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.025, 10, 36), MAT.cyanGlow)
  innerScan.rotation.x = Math.PI / 2
  const scanBand = new THREE.Mesh(
    new THREE.CylinderGeometry(1.36, 1.36, 0.36, 36, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xff5500, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
  )
  scanRing.add(outerScan, innerScan, scanBand)
  fusionGroup.add(scanRing)

  // 120 partículas de atributos (385 variáveis -> Extra-Trees) convergindo dos dois lados para o centro
  const PART_N = 120
  const partInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.085, 0.085, 0.085), MAT.cyanGlow, PART_N)
  const partSeeds = Array.from({ length: PART_N }, (_, i) => ({
    side: i % 2 === 0 ? -1 : 1,
    phase: i / PART_N,
    yNorm: ((i * 37) % 100) / 100,
    zOff: ((i % 7) - 3) * 0.14,
  }))
  fusionGroup.add(partInst)

  // Anéis prismáticos sutis do Ensemble Extra-Trees (3 níveis de decisão ao longo da coluna)
  const treeRings: THREE.Mesh[] = []
  for (let i = 0; i < 6; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.022, 6, 6), MAT.chrome)
    r.rotation.x = Math.PI / 2
    r.position.y = COL_TOP_Y - ((i + 0.5) / 6) * COL_H
    fusionGroup.add(r)
    treeRings.push(r)
  }

  /* =========================================================================
     5. VALIDAÇÃO ESPACIAL: 6 BLOCOS CONTÍGUOS + FAIXAS DE EXCLUSÃO (±ε ft)
     ========================================================================= */
  const blocksGroup = new THREE.Group()
  root.add(blocksGroup)

  type BlocoMesh = {
    wrap: THREE.Group
    box: THREE.Mesh
    wire: THREE.LineSegments
  }
  const blocosVis: BlocoMesh[] = []
  const unitBox = new THREE.BoxGeometry(2.45, 1, 2.25)
  const unitEdges = new THREE.EdgesGeometry(unitBox)

  for (let i = 0; i < ADOUE_CONFIG.N_BLOCOS; i++) {
    const wrap = new THREE.Group()
    const box = new THREE.Mesh(unitBox, MAT.blockTrain)
    const wire = new THREE.LineSegments(unitEdges, MAT.edgeCyan)
    wrap.add(box, wire)
    blocksGroup.add(wrap)
    blocosVis.push({ wrap, box, wire })
  }

  // Duas placas de Faixa de Exclusão (±ε ft acima e abaixo do bloco de avaliação)
  const bufGeo = new THREE.BoxGeometry(2.68, 1, 2.48)
  const bufEdges = new THREE.EdgesGeometry(bufGeo)
  const bufTop = new THREE.Group()
  bufTop.add(new THREE.Mesh(bufGeo, MAT.bufferExcl), new THREE.LineSegments(bufEdges, MAT.edgeAccent))
  const bufBot = new THREE.Group()
  bufBot.add(new THREE.Mesh(bufGeo, MAT.bufferExcl), new THREE.LineSegments(bufEdges, MAT.edgeAccent))
  blocksGroup.add(bufTop, bufBot)

  /* =========================================================================
     6. PRODUTO FINAL — PERFIL SINTÉTICO CONTÍNUO (P10–P50–P90) + SUPORTE
     ========================================================================= */
  const synthGroup = new THREE.Group()
  root.add(synthGroup)

  // Moldura + placa translúcida de vidro fosco atrás do perfil sintético (evita confusão visual com os perfis de fundo)
  const synthBackGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.75, COL_H + 0.3), MAT.synthGlass)
  synthBackGlass.position.set(0.32, 0, -0.08)
  const synthBackRail = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, COL_H + 0.4, 10), MAT.chrome)
  synthBackRail.position.set(-1.02, 0, 0)
  synthGroup.add(synthBackGlass, synthBackRail)

  // Constroi faixa P10–P90 + curva central P50 para COT e S2
  function criarPerfilSintetico(modo: 'cot' | 's2') {
    const g = new THREE.Group()
    const maxVal = modo === 'cot' ? 9.5 : 27.0
    const mapX = (v: number) => -0.92 + (v / maxVal) * 2.45

    const ptsP50 = PERFIL_ADOUE.map((lv) => new THREE.Vector3(mapX(modo === 'cot' ? lv.cotP50 : lv.s2P50), ftToY(lv.ft), 0.08))
    const curveP50 = new THREE.CatmullRomCurve3(ptsP50)
    const tubeP50 = new THREE.Mesh(new THREE.TubeGeometry(curveP50, 180, 0.074, 10, false), modo === 'cot' ? MAT.accentGlow : MAT.crimson)
    tubeP50.castShadow = true
    g.add(tubeP50)

    // Envelope translúcido P10–P90
    const pos: number[] = []
    const idx: number[] = []
    PERFIL_ADOUE.forEach((lv, i) => {
      const y = ftToY(lv.ft)
      const x10 = mapX(modo === 'cot' ? lv.cotP10 : lv.s2P10)
      const x90 = mapX(modo === 'cot' ? lv.cotP90 : lv.s2P90)
      pos.push(x10, y, 0.0, x90, y, 0.0)
      if (i < PERFIL_ADOUE.length - 1) {
        const a = i * 2
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    })
    const gEnv = new THREE.BufferGeometry()
    gEnv.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    gEnv.setIndex(idx)
    gEnv.computeVertexNormals()
    g.add(new THREE.Mesh(gEnv, MAT.ribbonP10P90))

    // Pontos laboratoriais sobrepostos ao perfil sintético (mostra o ajuste real e a suavização dos extremos >6%)
    const ptsLab = modo === 'cot' ? AMOSTRAS_LAB : amostrasRe
    const dotInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.082, 8, 8),
      modo === 'cot' ? MAT.ceramic : MAT.amber,
      ptsLab.length,
    )
    ptsLab.forEach((a, i) => {
      const v = modo === 'cot' ? a.cot : a.s2 ?? 0
      _m4.makeTranslation(mapX(v), ftToY(a.ft), 0.16)
      dotInst.setMatrixAt(i, _m4)
    })
    dotInst.instanceMatrix.needsUpdate = true
    g.add(dotInst)

    return g
  }

  const synthCotGroup = criarPerfilSintetico('cot')
  const synthS2Group = criarPerfilSintetico('s2')
  synthGroup.add(synthCotGroup, synthS2Group)

  // Coluna lateral de Classe de Suporte Estimado (Alto=verde, Moderado=amarelo, Baixo=laranja, Fora=vermelho)
  const supportGroup = new THREE.Group()
  root.add(supportGroup)

  const supGeo = new THREE.BoxGeometry(0.30, sliceH * 0.96, 0.24)
  const supMat = new THREE.MeshStandardMaterial({ roughness: 0.30, metalness: 0.22 })
  const supInst = new THREE.InstancedMesh(supGeo, supMat, CORE_SLICES)
  const corSuporte: Record<ClasseSuporte, number> = {
    alto: 0x10b981,
    moderado: 0xeab308,
    baixo: 0xff5500,
    fora: 0xf43f5e,
  }
  PERFIL_ADOUE.forEach((lv, i) => {
    _m4.makeTranslation(0, ftToY(lv.ft), 0)
    supInst.setMatrixAt(i, _m4)
    _col.setHex(corSuporte[lv.suporte])
    supInst.setColorAt(i, _col)
  })
  supInst.instanceMatrix.needsUpdate = true
  if (supInst.instanceColor) supInst.instanceColor.needsUpdate = true
  supportGroup.add(supInst)

  // Marcador horizontal de profundidade clicada pelo usuário na aba Perfil Sintético
  const cursorPlane = new THREE.Mesh(
    new THREE.TorusGeometry(2.1, 0.032, 8, 48),
    MAT.accentGlow,
  )
  cursorPlane.rotation.x = Math.PI / 2
  cursorPlane.visible = false
  root.add(cursorPlane)

  /* =========================================================================
     PRESETS DE CÂMERA & RÓTULOS 3D FILTRADOS POR VISTA
     ========================================================================= */
  const CAMERA_PRESETS: Record<VistaAdoue, { pos: THREE.Vector3; target: THREE.Vector3; title: string; sub: string }> = {
    geral: {
      pos: new THREE.Vector3(3.5, 1.0, 39.5),
      target: new THREE.Vector3(0.9, 0.0, 0),
      title: 'FLUXO COMPLETO ADOUE 1H',
      sub: 'CLINE · 7.136–7.422 FT · 1.600 NÍVEIS',
    },
    fontes: {
      pos: new THREE.Vector3(0.0, 1.0, 32.5),
      target: new THREE.Vector3(0.0, 0.0, 0),
      title: 'FONTES SEPARADAS',
      sub: '12 PERFIS GEOFÍSICOS × 30 ED-XRF + LAB',
    },
    fusao: {
      pos: new THREE.Vector3(10.5, 2.2, 25.0),
      target: new THREE.Vector3(0.0, 0.2, 0),
      title: 'FUSÃO ±0,50 FT · EXTRA-TREES',
      sub: '385 VARIÁVEIS → 180 ÁRVORES ALEATORIZADAS',
    },
    blocos: {
      pos: new THREE.Vector3(11.5, 1.2, 24.5),
      target: new THREE.Vector3(0.0, 0.0, 0),
      title: 'VALIDAÇÃO EM 6 BLOCOS CV',
      sub: 'BLOCOS CONTÍGUOS + FAIXA DE EXCLUSÃO ε',
    },
    sintetico: {
      pos: new THREE.Vector3(5.8, 0.8, 27.5),
      target: new THREE.Vector3(0.7, 0.0, 0.6),
      title: 'PERFIL SINTÉTICO CONTÍNUO',
      sub: 'CURVA P50 + DISPERSÃO P10–P90 + SUPORTE',
    },
    payzone: {
      pos: new THREE.Vector3(6.8, -2.0, 14.5),
      target: new THREE.Vector3(0.4, ftToY(7312), 0.5),
      title: 'INTERVALO RICO CLINE',
      sub: '7.295–7.325 FT · COT > 6% · PICO 10³ Ω·M',
    },
  }

  const state = {
    params: { ...opcoes.parametrosIniciais },
    vista: 'fontes' as VistaAdoue,
    progressoTarget: 0.06,
    explodeTarget: 0.0,
    showLabels: true,
    turntable: false,
    tourAtivo: true,
    tourTempo: 0.0,
    legendaTour: BEATS_ADOUE[0].caption as string,
    cursorFt: 7312,
    cursorAtivo: false,
  }

  const anim = {
    progresso: 0.06,
    explode: 0.0,
    elapsed: 0.0,
  }

  const CALLOUT_SPECS: Array<{
    id: string
    titulo: string
    sub: string
    vistas: VistaAdoue[]
    anchor: () => THREE.Vector3
    ox: number
    oy: number
  }> = [
    {
      id: 'perfis',
      titulo: '12 PERFIS GEOFÍSICOS',
      sub: 'GR (API) · log₁₀(R) · contínuos',
      vistas: ['geral', 'fontes'],
      anchor: () => new THREE.Vector3(logsGroup.position.x, 5.6, logsGroup.position.z),
      ox: -48,
      oy: -10,
    },
    {
      id: 'testemunho',
      titulo: 'TESTEMUNHO · GEOQUÍMICA',
      sub: 'Cline (7.136–7.422 ft) · COT & S2',
      vistas: ['geral', 'fontes'],
      anchor: () => new THREE.Vector3(0, 0.5, 0.78),
      ox: 0,
      oy: -14,
    },
    {
      id: 'xrf',
      titulo: 'ED-XRF (30 EL.) + LAB',
      sub: '242 COT · 62 Rock-Eval/S2',
      vistas: ['geral', 'fontes'],
      anchor: () => new THREE.Vector3(xrfGroup.position.x, -4.8, xrfGroup.position.z),
      ox: 42,
      oy: 6,
    },
    {
      id: 'janela',
      titulo: 'JANELA ±0,50 FT · 385 VAR.',
      sub: '9 descritores/curva + 7 razões',
      vistas: ['fusao'],
      anchor: () => new THREE.Vector3(0.8, scanRing.position.y, 0.8),
      ox: 66,
      oy: -10,
    },
    {
      id: 'et',
      titulo: 'EXTRA-TREES (T = 180)',
      sub: 'Padronização mediana/IQR',
      vistas: ['fusao'],
      anchor: () => new THREE.Vector3(-1.1, 4.2, 0.6),
      ox: -64,
      oy: -10,
    },
    {
      id: 'bloco',
      titulo: 'BLOCO DE AVALIAÇÃO OOF',
      sub: '1 de 6 blocos contíguos',
      vistas: ['blocos'],
      anchor: () => {
        const b = limitesBlocoFt(state.params.blocoAtivo, state.params.deslocamentoFt)
        return new THREE.Vector3(1.1, ftToY((b.topoFt + b.baseFt) * 0.5), 0.9)
      },
      ox: 68,
      oy: -8,
    },
    {
      id: 'buffer',
      titulo: 'FAIXA DE EXCLUSÃO ±ε',
      sub: 'Controla autocorrelação vertical',
      vistas: ['blocos'],
      anchor: () => {
        const b = limitesBlocoFt(state.params.blocoAtivo, state.params.deslocamentoFt)
        return new THREE.Vector3(-1.1, ftToY(Math.max(ADOUE_CONFIG.TOP_FT + 8, b.topoFt - state.params.faixaExclusaoFt * 0.5)), 0.9)
      },
      ox: -68,
      oy: -14,
    },
    {
      id: 'sintetico',
      titulo: 'PERFIL SINTÉTICO P50',
      sub: 'Banda P10–P90 + amostras lab',
      vistas: ['geral', 'sintetico', 'payzone'],
      anchor: () => new THREE.Vector3(synthGroup.position.x + 0.5, ftToY(7306), synthGroup.position.z + 0.2),
      ox: 66,
      oy: -12,
    },
    {
      id: 'suporte',
      titulo: 'DOMÍNIO DE SUPORTE',
      sub: 'Alto · Moderado · Baixo · Fora',
      vistas: ['sintetico'],
      anchor: () => new THREE.Vector3(supportGroup.position.x, ftToY(7236), supportGroup.position.z),
      ox: 62,
      oy: 8,
    },
  ]

  const camGoal = {
    pos: new THREE.Vector3(),
    target: new THREE.Vector3(),
    active: false,
  }

  const calcularPosPreset = (v: VistaAdoue) => {
    const preset = CAMERA_PRESETS[v]
    const aspect = camera.aspect || 1.15
    const fatorMobile = aspect < 1.25 ? Math.min(1.26, 1.25 / Math.max(0.80, aspect)) : 1.0
    const offset = preset.pos.clone().sub(preset.target).multiplyScalar(fatorMobile)
    return { pos: preset.target.clone().add(offset), target: preset.target.clone() }
  }

  let lastTourBeat = -1

  const irParaVista = (v: VistaAdoue, porTour = false) => {
    state.vista = v
    const { pos, target } = calcularPosPreset(v)
    camGoal.pos.copy(pos)
    camGoal.target.copy(target)
    camGoal.active = true
    if (!porTour) {
      state.legendaTour = `Operador · ${CAMERA_PRESETS[v].title.toLowerCase()}`
    }
  }

  const aplicarBeatTour = (t: number, force = false) => {
    let idx = BEATS_ADOUE.findIndex((b) => t >= b.start && t < b.end)
    if (idx === -1) idx = BEATS_ADOUE.length - 1
    if (idx !== lastTourBeat || force) {
      lastTourBeat = idx
      const beat = BEATS_ADOUE[idx]
      state.progressoTarget = beat.progresso
      state.explodeTarget = beat.explode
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

  const initPose = calcularPosPreset('fontes')
  camera.position.copy(initPose.pos)
  controls.target.copy(initPose.target)
  controls.update()

  const _proj = new THREE.Vector3()
  const projetarRotulos = (): RotuloAdoue[] => {
    if (!state.showLabels) return []
    const w = canvas.clientWidth || initW
    const h = canvas.clientHeight || initH
    const compacto = w < 540
    const padX = compacto ? 86 : 100
    const padTop = 54
    const padBot = 62

    const ativos = CALLOUT_SPECS.filter((c) => c.vistas.includes(state.vista))
    const proj: RotuloAdoue[] = []

    for (const cfg of ativos) {
      const wp = cfg.anchor().clone()
      root.localToWorld(wp)
      _proj.copy(wp).project(camera)
      if (_proj.z > 1.0) continue
      const sx = (_proj.x * 0.5 + 0.5) * w
      const sy = (-_proj.y * 0.5 + 0.5) * h
      if (sx <= 10 || sx >= w - 10 || sy <= 18 || sy >= h - 18) continue

      const ox = compacto ? cfg.ox * 0.92 : cfg.ox * 1.2
      const lx = Math.max(padX, Math.min(w - padX, sx + ox))
      const ly = Math.max(padTop, Math.min(h - padBot, sy + cfg.oy))
      proj.push({ id: cfg.id, titulo: cfg.titulo, sub: cfg.sub, sx, sy, lx, ly })
    }

    proj.sort((a, b) => a.ly - b.ly)
    for (let i = 1; i < proj.length; i++) {
      if (Math.abs(proj[i].lx - proj[i - 1].lx) < 135 && proj[i].ly - proj[i - 1].ly < 38) {
        proj[i].ly = Math.min(h - padBot, proj[i - 1].ly + 38)
      }
    }
    return proj
  }

  const _dummy = new THREE.Object3D()

  const applyTransforms = (dt: number, instant = false) => {
    const damp = instant ? 1 : 1 - Math.exp(-5.4 * dt)
    anim.progresso += (state.progressoTarget - anim.progresso) * damp
    anim.explode += (state.explodeTarget - anim.explode) * damp

    const p = anim.progresso
    const exp = anim.explode
    const t = anim.elapsed

    // Fases contínuas do fluxo científico:
    // merge: 0 (separados) -> 1 (fundidos no testemunho central)
    // cvShow: 0 -> 1 (6 blocos contíguos + faixas de exclusão ε)
    // synthShow: 0 -> 1 (perfil sintético P10-P50-P90 + suporte)
    const merge = smoothstep(0.08, 0.44, p)
    const fusionPulse = smoothstep(0.18, 0.36, p) * (1 - smoothstep(0.62, 0.80, p) * 0.55)
    const cvShow = smoothstep(0.48, 0.72, p)
    const synthShow = smoothstep(0.74, 0.96, p)

    // 1. Posições dos 2 conjuntos de entrada (Separados em X=±4.3 -> Convergem -> 5 faixas paralelas sem sobreposição em Explodida)
    const logsX = THREE.MathUtils.lerp(-4.3, -1.65, merge) - exp * 4.25
    const xrfX = THREE.MathUtils.lerp(4.3, 1.55, merge) + exp * 0.78
    logsGroup.position.set(logsX, 0, -exp * 0.35)
    xrfGroup.position.set(xrfX, 0, -exp * 0.35)

    // Ablação ED-XRF: quando desligado, barras XRF recuam e somem suavemente!
    xrfSubGroup.visible = state.params.usarXrf

    // Atualiza instâncias de amostras laboratoriais (com destaque/exclusão para o buffer ε na fase CV!)
    const blk = limitesBlocoFt(state.params.blocoAtivo, state.params.deslocamentoFt)
    const eps = state.params.faixaExclusaoFt

    const posAmostra = (ft: number, valNorm: number, zBase: number) => {
      const inVal = ft >= blk.topoFt && ft <= blk.baseFt
      const inBuf = !inVal && ((ft >= blk.topoFt - eps && ft < blk.topoFt) || (ft > blk.baseFt && ft <= blk.baseFt + eps))
      const pullZ = cvShow * (inVal ? 0.65 : inBuf ? -0.55 : 0)
      const scale = cvShow > 0.35 && inBuf ? 0.45 : inVal && cvShow > 0.35 ? 1.25 : 1.0
      return { x: -0.35 + valNorm * 0.7, y: ftToY(ft), z: zBase + pullZ, scale }
    }

    amostrasDenso.forEach((a, i) => {
      const tr = posAmostra(a.ft, a.cot / 10, 0.46)
      _dummy.position.set(tr.x, tr.y, tr.z)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.setScalar(tr.scale)
      _dummy.updateMatrix()
      densoInst.setMatrixAt(i, _dummy.matrix)
    })
    densoInst.instanceMatrix.needsUpdate = true

    amostrasRe.forEach((a, i) => {
      const tr = posAmostra(a.ft, a.cot / 9, 0.66)
      _dummy.position.set(tr.x, tr.y, tr.z)
      _dummy.rotation.set(0, t * 0.4 + i, 0)
      _dummy.scale.setScalar(tr.scale)
      _dummy.updateMatrix()
      reInst.setMatrixAt(i, _dummy.matrix)

      const trS2 = posAmostra(a.ft, (a.s2 ?? 0) / 26, 0.86)
      _dummy.position.set(trS2.x, trS2.y, trS2.z)
      _dummy.rotation.set(t * 0.5, i * 0.4, 0)
      _dummy.scale.setScalar(trS2.scale)
      _dummy.updateMatrix()
      s2Inst.setMatrixAt(i, _dummy.matrix)
    })
    reInst.instanceMatrix.needsUpdate = true
    s2Inst.instanceMatrix.needsUpdate = true

    // 2. Câmara de Fusão ±0,50 ft & partículas Extra-Trees
    fusionGroup.visible = fusionPulse > 0.02
    if (fusionGroup.visible) {
      const scanNorm = 0.42 + 0.32 * Math.sin(t * 0.85)
      scanRing.position.y = COL_TOP_Y - scanNorm * COL_H
      scanRing.scale.setScalar(0.88 + 0.14 * fusionPulse)

      for (let i = 0; i < PART_N; i++) {
        const s = partSeeds[i]
        const u = (s.phase + t * 0.32) % 1.0
        const startX = s.side < 0 ? logsX + 0.8 : xrfX - 0.5
        const x = THREE.MathUtils.lerp(startX, 0, u)
        const y = COL_TOP_Y - s.yNorm * COL_H + Math.sin(u * Math.PI * 2 + i) * 0.25
        const z = s.zOff * (1 - u) + Math.sin(u * Math.PI) * 0.45
        _dummy.position.set(x, y, z)
        _dummy.rotation.set(t * 2 + i, t * 1.4, 0)
        _dummy.scale.setScalar(fusionPulse * Math.sin(u * Math.PI) * 1.1)
        _dummy.updateMatrix()
        partInst.setMatrixAt(i, _dummy.matrix)
      }
      partInst.instanceMatrix.needsUpdate = true

      treeRings.forEach((r, i) => {
        r.rotation.z = t * (i % 2 === 0 ? 0.35 : -0.35)
        r.scale.setScalar(0.75 + 0.25 * fusionPulse)
      })
    }

    // 3. 6 Blocos Contíguos de Validação + Faixas de Exclusão ±ε ft
    blocksGroup.visible = cvShow > 0.02
    if (blocksGroup.visible) {
      const span = ADOUE_CONFIG.BOT_FT - ADOUE_CONFIG.TOP_FT
      for (let i = 0; i < ADOUE_CONFIG.N_BLOCOS; i++) {
        const idx1 = i + 1
        const lim = limitesBlocoFt(idx1, state.params.deslocamentoFt)
        const yTop = ftToY(lim.topoFt)
        const yBot = ftToY(lim.baseFt)
        const h = Math.max(0.4, yTop - yBot - 0.12)
        const ativo = idx1 === state.params.blocoAtivo
        const bm = blocosVis[i]
        bm.wrap.position.set(-exp * 2.45, (yTop + yBot) * 0.5, ativo ? 0.52 * cvShow : 0)
        bm.wrap.scale.set(cvShow, h, cvShow)
        bm.box.material = ativo ? MAT.blockVal : MAT.blockTrain
        bm.wire.material = ativo ? MAT.edgeAccent : MAT.edgeCyan
      }

      // Faixas de exclusão acima e abaixo do bloco ativo (espessura proporcional a ε ft!)
      const hEps = Math.max(0.18, (eps / span) * COL_H)
      const topLimitY = ftToY(blk.topoFt)
      const botLimitY = ftToY(blk.baseFt)

      bufTop.visible = blk.topoFt > ADOUE_CONFIG.TOP_FT + 2
      if (bufTop.visible) {
        const yCenter = Math.min(COL_TOP_Y - hEps * 0.5, topLimitY + hEps * 0.5)
        bufTop.position.set(-exp * 2.45, yCenter, 0.34 * cvShow)
        bufTop.scale.set(cvShow, hEps, cvShow)
      }

      bufBot.visible = blk.baseFt < ADOUE_CONFIG.BOT_FT - 2
      if (bufBot.visible) {
        const yCenter = Math.max(COL_BOT_Y + hEps * 0.5, botLimitY - hEps * 0.5)
        bufBot.position.set(-exp * 2.45, yCenter, 0.34 * cvShow)
        bufBot.scale.set(cvShow, hEps, cvShow)
      }
    }

    // 4. Perfil Sintético Contínuo (P10–P50–P90) + Coluna de Suporte Estimado
    synthGroup.visible = synthShow > 0.02
    supportGroup.visible = synthShow > 0.02
    if (synthGroup.visible) {
      const isS2 = state.params.alvo === 's2'
      synthCotGroup.visible = !isS2
      synthS2Group.visible = isS2

      synthGroup.position.set(0.35 * synthShow + exp * 5.65, 0, THREE.MathUtils.lerp(0.35, 2.25, synthShow) - exp * 1.35)
      synthGroup.scale.set(synthShow, 1, synthShow)

      supportGroup.position.set(2.45 * synthShow + exp * 5.95, 0, THREE.MathUtils.lerp(0.35, 2.25, synthShow) - exp * 1.35)
      supportGroup.scale.set(synthShow, 1, synthShow)
    }

    // Cursor de profundidade interativo
    cursorPlane.visible = state.cursorAtivo
    if (state.cursorAtivo) {
      cursorPlane.position.y = ftToY(state.cursorFt)
    }

    // Mesa giratória
    if (state.turntable) root.rotation.y += dt * 0.28
    else root.rotation.y += (0 - root.rotation.y) * damp

    // Câmera suave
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

  const emitirEstado = () => {
    const preset = CAMERA_PRESETS[state.vista]
    const beatIdx = Math.min(BEATS_ADOUE.length - 1, Math.floor((state.tourTempo / DURACAO_TOUR_ADOUE) * BEATS_ADOUE.length))
    opcoes.aoAtualizar({
      vista: state.vista,
      tituloModo: preset.title,
      subModo: preset.sub,
      legendaTour: state.legendaTour,
      tourAtivo: state.tourAtivo,
      tourTempo: state.tourTempo,
      tourDuracao: DURACAO_TOUR_ADOUE,
      beatIdx,
      progresso: anim.progresso,
      explode: anim.explode,
      profundidadeCursorFt: state.cursorFt,
      metricas: calcularMetricasAdoue(state.params),
      rotulos: projetarRotulos(),
    })
  }

  window.__SIM_ADOUE = {
    pronto: true,
    pose: (vista, progresso, explode, tema) => {
      state.tourAtivo = false
      state.progressoTarget = clamp01(progresso)
      state.explodeTarget = clamp01(explode)
      if (tema) aplicarTema(tema)
      irParaVista(vista, false)
      const { pos, target } = calcularPosPreset(vista)
      camera.position.copy(pos)
      controls.target.copy(target)
      camGoal.active = false
      controls.update()
      applyTransforms(0.016, true)
      renderer.render(scene, camera)
      emitirEstado()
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
      state.tourTempo = (state.tourTempo + dt) % DURACAO_TOUR_ADOUE
      aplicarBeatTour(state.tourTempo, false)
    }

    applyTransforms(dt)
    controls.update()
    renderer.render(scene, camera)

    if (now - lastEmit >= 65) {
      lastEmit = now
      emitirEstado()
    }
  }

  applyTransforms(0.016, true)
  renderer.render(scene, camera)
  emitirEstado()
  rafId = requestAnimationFrame(loop)

  return {
    setParametros: (p) => {
      state.params = { ...p }
      emitirEstado()
    },
    setTema: aplicarTema,
    irParaVista: (v, porTour = false) => {
      if (!porTour) state.tourAtivo = false
      irParaVista(v, porTour)
    },
    setProgresso: (norm) => {
      state.tourAtivo = false
      state.progressoTarget = clamp01(norm)
    },
    setExplodido: (norm) => {
      state.tourAtivo = false
      state.explodeTarget = clamp01(norm)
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
      state.tourTempo = Math.max(0, Math.min(DURACAO_TOUR_ADOUE, seg))
      aplicarBeatTour(state.tourTempo, true)
    },
    irParaBeat: (idx) => {
      const b = BEATS_ADOUE[Math.max(0, Math.min(BEATS_ADOUE.length - 1, idx))]
      state.tourAtivo = false
      state.tourTempo = b.start + 0.05
      aplicarBeatTour(state.tourTempo, true)
    },
    focarProfundidade: (ft) => {
      state.tourAtivo = false
      state.cursorAtivo = true
      state.cursorFt = Math.max(ADOUE_CONFIG.TOP_FT, Math.min(ADOUE_CONFIG.BOT_FT, ft))
      state.progressoTarget = Math.max(state.progressoTarget, 0.96)
      camGoal.target.set(0.2, ftToY(state.cursorFt), 0.3)
      camGoal.pos.set(6.5, ftToY(state.cursorFt) + 0.8, 15.0)
      camGoal.active = true
    },
    redimensionar,
    destruir: () => {
      vivo = false
      cancelAnimationFrame(rafId)
      ro.disconnect()
      controls.dispose()
      if (window.__SIM_ADOUE) delete window.__SIM_ADOUE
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
