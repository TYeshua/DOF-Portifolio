import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { criarVeuTrofeu, type VeuTrofeu } from './ditherTrofeu'

export type VistaTrofeu = 'frente' | 'tresQuartos' | 'perfil' | 'traseira'

export type CenaTrofeu = {
  girar360: () => void
  irParaVista: (vista: VistaTrofeu) => void
  alternarExplodido: (ativo?: boolean) => boolean
  pulsar: () => void
  destruir: () => void
}

type PoseCam = { az: number; el: number; d: number }

const VISTAS: Record<VistaTrofeu, PoseCam> = {
  frente: { az: -0.05, el: 0.14, d: 5.25 },
  tresQuartos: { az: -0.44, el: 0.34, d: 5.30 },
  perfil: { az: Math.PI / 2 - 0.04, el: 0.08, d: 5.35 },
  traseira: { az: Math.PI - 0.12, el: 0.22, d: 5.30 },
}

// Offsets da vista explodida (teardown) em metros (escala 1 unidade = 100 mm)
const EXPLODE_OFFSET: Record<string, [number, number, number]> = {
  Base_Acrilico_Cristal: [0, -0.22, 0],
  Encaixe_Base_Cristal: [0, -0.08, 0],
  Base_Espelho_Prata: [0, -0.14, 0],
  Suporte_Acrilico_Cristal: [0, 0, 0],
  Gota_Traseira: [0, 0, -0.24],
  Placa_Traseira_Inox: [0, 0, -0.24],
  Gota_Frontal: [0, 0, 0.22],
  Placa_Frontal_PDPetro: [0, 0, 0.22],
  Onda_Laranja: [0, 0.04, 0.44],
  Onda_Verde: [0, 0.0, 0.48],
  Onda_Azul: [0, -0.04, 0.52],
}

// Estúdio de 4 softboxes (arquitetura da skill teardown: v8-shared/stage.js)
function criarAmbienteEstudio(renderer: THREE.WebGLRenderer): THREE.Texture {
  const env = new THREE.Scene()
  env.background = new THREE.Color('#282b33')

  const caixa = (w: number, h: number, pos: THREE.Vector3, cor: THREE.Color) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: cor, side: THREE.DoubleSide }),
    )
    m.position.copy(pos)
    m.lookAt(0, 1.0, 0)
    env.add(m)
  }

  // Softbox superior amplo (dá brilho suave no topo das ondas e espelho)
  caixa(12, 12, new THREE.Vector3(0, 14, 2), new THREE.Color(2.7, 2.7, 2.65))
  // Faixa vertical esquerda intensa (cria o reflexo especular clássico na gota black piano e no braço esquerdo)
  caixa(3.2, 14, new THREE.Vector3(-11, 4.5, 6), new THREE.Color(3.6, 3.7, 3.9))
  // Faixa vertical direita (ilumina os chanfros das 3 ondas coloridas e o braço direito)
  caixa(3.2, 14, new THREE.Vector3(11, 4.0, -3), new THREE.Color(2.6, 2.4, 2.3))
  // Preenchimento frontal de horizonte (uniformiza o brilho do aço escovado na placa 13º PDPetro)
  caixa(16, 2.8, new THREE.Vector3(0, 2.0, 13), new THREE.Color(1.9, 1.92, 1.96))
  // Rim light traseiro (destaca o contorno do acrílico cristal e da gota traseira)
  caixa(10, 10, new THREE.Vector3(0, 5.0, -12), new THREE.Color(2.0, 2.2, 2.5))

  const chao = new THREE.Mesh(
    new THREE.CircleGeometry(36, 32),
    new THREE.MeshBasicMaterial({ color: '#6b707c', side: THREE.DoubleSide }),
  )
  chao.rotation.x = -Math.PI / 2
  chao.position.y = -2
  env.add(chao)

  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  const tex = pmrem.fromScene(env, 0.025).texture
  pmrem.dispose()
  return tex
}

function criarFundoCiclorama(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const g = c.getContext('2d')!
  // Fundo de estúdio com halo suave atrás da gota preta (garante recorte nítido da ponta triangular!)
  const lin = g.createLinearGradient(0, 0, 0, 512)
  lin.addColorStop(0, '#23262e')
  lin.addColorStop(0.55, '#191b22')
  lin.addColorStop(1, '#101217')
  g.fillStyle = lin
  g.fillRect(0, 0, 512, 512)

  const rad = g.createRadialGradient(256, 200, 12, 256, 215, 235)
  rad.addColorStop(0, 'rgba(218, 226, 240, 0.26)')
  rad.addColorStop(0.45, 'rgba(130, 148, 178, 0.10)')
  rad.addColorStop(1, 'rgba(0, 0, 0, 0)')
  g.fillStyle = rad
  g.fillRect(0, 0, 512, 512)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function criarGeometriaRetanguloArredondado(w: number, h: number, r: number): THREE.ShapeGeometry {
  const s = new THREE.Shape()
  const hw = w / 2
  const hh = h / 2
  s.moveTo(-hw + r, -hh)
  s.lineTo(hw - r, -hh)
  s.absarc(hw - r, -hh + r, r, -Math.PI / 2, 0, false)
  s.lineTo(hw, hh - r)
  s.absarc(hw - r, hh - r, r, 0, Math.PI / 2, false)
  s.lineTo(-hw + r, hh)
  s.absarc(-hw + r, hh - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(-hw, -hh + r)
  s.absarc(-hw + r, -hh + r, r, Math.PI, Math.PI * 1.5, false)
  return new THREE.ShapeGeometry(s, 14)
}

export function criarCenaTrofeu(
  canvas: HTMLCanvasElement,
  urlGlb: string,
  opcoes: {
    aoInteragir?: () => void
    // Véu pontilhado (ver ditherTrofeu.ts): fundo transparente e revelação pelo toque
    pontilhado?: boolean
    aoCarregar?: () => void
    aoMudarExplodido?: (ativo: boolean) => void
  },
): CenaTrofeu {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !opcoes.pontilhado,
    alpha: !!opcoes.pontilhado,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  })
  // No modo pontilhado, 1,5× basta: o pontilhado esconde a diferença e o celular agradece
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opcoes.pontilhado ? 1.5 : 2))
  // NeutralToneMapping (padrão da skill teardown): preserva cores vivas das ondas sem estourar o aço escovado
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.08
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.VSMShadowMap

  const scene = new THREE.Scene()
  const fundoTex = criarFundoCiclorama()
  // Com o véu, o fundo é a própria página (canvas transparente)
  scene.background = opcoes.pontilhado ? null : fundoTex
  if (opcoes.pontilhado) renderer.setClearColor(0x000000, 0)

  const envTex = criarAmbienteEstudio(renderer)
  scene.environment = envTex
  scene.environmentIntensity = 1.05

  const ALVO = new THREE.Vector3(0, 1.06, 0)
  const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 40)

  // Luz principal de estúdio com sombra suave VSM
  const luzPrincipal = new THREE.DirectionalLight('#ffffff', 2.2)
  luzPrincipal.position.set(-1.8, 4.4, 3.6)
  luzPrincipal.castShadow = true
  luzPrincipal.shadow.mapSize.set(2048, 2048)
  Object.assign(luzPrincipal.shadow.camera, { left: -1.6, right: 1.6, top: 2.6, bottom: -0.6, near: 0.5, far: 12 })
  luzPrincipal.shadow.radius = 8
  luzPrincipal.shadow.blurSamples = 16
  luzPrincipal.shadow.bias = -0.0004
  luzPrincipal.shadow.normalBias = 0.004
  scene.add(luzPrincipal, luzPrincipal.target)
  luzPrincipal.target.position.copy(ALVO)

  // Preenchimento hemisférico + recorte lateral
  const hemi = new THREE.HemisphereLight('#f2f6ff', '#3a3e48', 0.85)
  scene.add(hemi)

  const luzRecorte = new THREE.DirectionalLight('#ff8c52', 0.95)
  luzRecorte.position.set(2.4, 2.2, -3.2)
  scene.add(luzRecorte)

  const luzFrente = new THREE.DirectionalLight('#eef4ff', 0.85)
  luzFrente.position.set(0.4, 1.4, 4.0)
  scene.add(luzFrente)

  // Chão receptor de sombra suave sob a base (y = 0, polygonOffset evita z-fighting)
  const chaoGeo = new THREE.PlaneGeometry(14, 14)
  const chaoMat = new THREE.ShadowMaterial({
    color: '#040508',
    opacity: 0.42,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
  })
  const chaoSombra = new THREE.Mesh(chaoGeo, chaoMat)
  chaoSombra.rotation.x = -Math.PI / 2
  chaoSombra.position.y = -0.002
  chaoSombra.receiveShadow = true
  // No modo pontilhado a sombra no chão viraria uma faixa de tinta solta na página
  if (!opcoes.pontilhado) scene.add(chaoSombra)

  // Anel técnico sutil no piso de estúdio
  const anelGeo = new THREE.RingGeometry(0.76, 0.775, 96)
  const anelMat = new THREE.MeshBasicMaterial({
    color: '#ff5500',
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
  })
  const anelBase = new THREE.Mesh(anelGeo, anelMat)
  anelBase.rotation.x = -Math.PI / 2
  anelBase.position.y = -0.001
  // No modo pontilhado o anel viraria pontos soltos no fundo da página
  if (!opcoes.pontilhado) scene.add(anelBase)

  const grupoTrofeu = new THREE.Group()
  scene.add(grupoTrofeu)

  // Espelho planar em tempo real na face superior da base (y = 12.0 mm = 0.1208 unidades)
  // Reflete ao vivo o texto "DESTAQUE CIENTÍFICO / MODALIDADE PÔSTER", a placa e os braços de acrílico!
  const espelhoGeo = criarGeometriaRetanguloArredondado(1.124, 0.464, 0.041)
  const espelhoLive = new Reflector(espelhoGeo, {
    clipBias: 0.0015,
    textureWidth: 1024,
    textureHeight: 1024,
    color: 0xeaf0f8,
  })
  espelhoLive.rotation.x = -Math.PI / 2
  espelhoLive.position.set(0, 0.1208, 0)
  ;(espelhoLive.material as THREE.Material).polygonOffset = true
  ;(espelhoLive.material as THREE.Material).polygonOffsetFactor = -2
  ;(espelhoLive.material as THREE.Material).polygonOffsetUnits = -4
  grupoTrofeu.add(espelhoLive)

  // Painel difusor de teto fora do campo direto da câmera para iluminar suavemente o espelho prata da base
  const tetoDifusorGeo = new THREE.PlaneGeometry(10, 10)
  const tetoDifusorMat = new THREE.MeshBasicMaterial({ color: '#8f98a8', side: THREE.DoubleSide })
  const tetoDifusor = new THREE.Mesh(tetoDifusorGeo, tetoDifusorMat)
  tetoDifusor.position.set(0, 6.2, 2.5)
  tetoDifusor.rotation.x = Math.PI / 2
  scene.add(tetoDifusor)

  const descartaveis: { dispose: () => void }[] = [
    fundoTex,
    envTex,
    chaoGeo,
    chaoMat,
    anelGeo,
    anelMat,
    espelhoGeo,
    espelhoLive,
    tetoDifusorGeo,
    tetoDifusorMat,
  ]
  const pecasExplodiveis: { obj: THREE.Object3D; basePos: THREE.Vector3; offset: THREE.Vector3 }[] = [
    { obj: espelhoLive, basePos: espelhoLive.position.clone(), offset: new THREE.Vector3(0, -0.14, 0) },
  ]

  // Quando o modelo chega: os pontos surgem do centro e, logo depois, uma onda mostra
  // uma vez que há cor por baixo (convite ao toque, já que no celular não existe hover)
  let ondaInicial = 0
  function aoFicarPronto() {
    if (!veu) return
    veu.comecar()
    ondaInicial = window.setTimeout(() => {
      const c = centroNaTela()
      veu?.onda(c.x, c.y)
    }, 1700)
  }

  const loader = new GLTFLoader()
  let pronto = false

  loader.load(
    urlGlb,
    (gltf) => {
      const raiz = gltf.scene
      const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy())

      raiz.traverse((obj) => {
        const m = obj as THREE.Mesh
        if (!m.isMesh) return
        const matOrig = m.material as THREE.MeshStandardMaterial
        const nome = m.name || matOrig?.name || ''

        const configurarTex = (tex: THREE.Texture | null, srgb: boolean) => {
          if (!tex) return null
          tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
          tex.anisotropy = maxAniso
          descartaveis.push(tex)
          return tex
        }

        const mapa = configurarTex(matOrig?.map ?? null, true)
        const mrMap = configurarTex(matOrig?.roughnessMap ?? null, false)
        const normMap = configurarTex(matOrig?.normalMap ?? null, false)

        let novoMat: THREE.Material
        let projetaSombra = true

        if (nome.includes('Gota')) {
          // Acrílico black piano ultra-brilhante
          novoMat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color('#090a0d'),
            roughness: 0.04,
            metalness: 0.08,
            clearcoat: 1.0,
            clearcoatRoughness: 0.02,
            reflectivity: 1.0,
            envMapIntensity: 1.75,
          })
        } else if (nome.includes('Onda_Laranja')) {
          // Acrílico cast laranja vibrante (4.6 mm) com brilho de borda limpa
          novoMat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color('#f74c00'),
            emissive: new THREE.Color('#d93800'),
            emissiveIntensity: 0.11,
            roughness: 0.06,
            metalness: 0.02,
            sheen: 0.45,
            sheenRoughness: 0.25,
            sheenColor: new THREE.Color('#ff8a47'),
            clearcoat: 1.0,
            clearcoatRoughness: 0.025,
            envMapIntensity: 1.55,
          })
        } else if (nome.includes('Onda_Verde')) {
          // Acrílico cast verde esmeralda (4.6 mm)
          novoMat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color('#00a03a'),
            emissive: new THREE.Color('#007026'),
            emissiveIntensity: 0.11,
            roughness: 0.06,
            metalness: 0.02,
            sheen: 0.45,
            sheenRoughness: 0.25,
            sheenColor: new THREE.Color('#4ade80'),
            clearcoat: 1.0,
            clearcoatRoughness: 0.025,
            envMapIntensity: 1.55,
          })
        } else if (nome.includes('Onda_Azul')) {
          // Acrílico cast azul cobalto (4.6 mm)
          novoMat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color('#0048f0'),
            emissive: new THREE.Color('#0030b8'),
            emissiveIntensity: 0.12,
            roughness: 0.06,
            metalness: 0.02,
            sheen: 0.45,
            sheenRoughness: 0.25,
            sheenColor: new THREE.Color('#60a5fa'),
            clearcoat: 1.0,
            clearcoatRoughness: 0.025,
            envMapIntensity: 1.55,
          })
        } else if (nome.includes('Placa_Frontal')) {
          // Aço escovado limpo + trapézio preto fosco com mapa metallicRoughness + normalMap suave (sem anisotropy NaN)
          novoMat = new THREE.MeshPhysicalMaterial({
            map: mapa,
            roughnessMap: mrMap,
            metalnessMap: mrMap,
            normalMap: normMap,
            normalScale: new THREE.Vector2(0.22, 0.22),
            color: new THREE.Color('#ffffff'),
            metalness: 1.0,
            roughness: 1.0,
            clearcoat: 0.2,
            clearcoatRoughness: 0.22,
            envMapIntensity: 1.15,
          })
        } else if (nome.includes('Placa_Traseira')) {
          novoMat = new THREE.MeshPhysicalMaterial({
            map: mapa,
            color: new THREE.Color('#edf1f6'),
            metalness: 0.86,
            roughness: 0.24,
            clearcoat: 0.2,
            clearcoatRoughness: 0.2,
            envMapIntensity: 1.15,
          })
        } else if (nome.includes('Base_Espelho')) {
          novoMat = new THREE.MeshPhysicalMaterial({
            map: mapa,
            color: new THREE.Color('#e6ebf2'),
            metalness: 0.94,
            roughness: 0.04,
            clearcoat: 1.0,
            clearcoatRoughness: 0.015,
            envMapIntensity: 1.4,
          })
        } else if (nome.includes('Encaixe_Base')) {
          // Espiga de encaixe interna visível através do acrílico cristal da base
          projetaSombra = false
          novoMat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color('#c8d8e8'),
            transparent: true,
            opacity: 0.26,
            roughness: 0.24,
            metalness: 0.04,
            ior: 1.49,
            depthWrite: false,
          })
        } else {
          // Acrílico cristal PMMA lapidado (sem linhas wireframe, apenas refração real + clearcoat!)
          projetaSombra = nome.includes('Base_Acrilico')
          novoMat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color('#f4f9ff'),
            transparent: true,
            opacity: 0.26,
            roughness: 0.03,
            metalness: 0.05,
            transmission: 0.88,
            ior: 1.49,
            thickness: 0.16,
            attenuationColor: new THREE.Color('#e2f2ff'),
            attenuationDistance: 1.6,
            clearcoat: 1.0,
            clearcoatRoughness: 0.015,
            envMapIntensity: 2.45,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        }

        m.material = novoMat
        m.castShadow = projetaSombra
        m.receiveShadow = true
        if (!projetaSombra && nome.includes('Acrilico')) {
          m.renderOrder = 3
        }
        descartaveis.push(m.geometry, novoMat)

        const off = EXPLODE_OFFSET[nome]
        if (off) {
          pecasExplodiveis.push({
            obj: m,
            basePos: m.position.clone(),
            offset: new THREE.Vector3(off[0], off[1], off[2]),
          })
        }
      })

      grupoTrofeu.add(raiz)
      pronto = true
      aoFicarPronto()
      opcoes.aoCarregar?.()
    },
    undefined,
    () => {
      pronto = true
      aoFicarPronto()
      opcoes.aoCarregar?.()
    },
  )

  // Estado interativo da câmera orbital + vista explodida (teardown)
  let az = VISTAS.frente.az
  let el = VISTAS.frente.el
  let dist = VISTAS.frente.d
  let alvoAz = az
  let alvoEl = el
  let alvoDist = dist
  let velAz = 0

  let explodidoAlvo = 0
  let explodidoAtual = 0
  let modoManual = false
  let ultimoGesto = 0
  let modoCaptura = false
  let pulsoT = -10
  let visivel = true
  let quadro = 0

  let arrastando = false
  let inicioX = 0
  let inicioY = 0
  let ultimoX = 0
  let ultimoY = 0
  let tempoToque = 0

  const raycaster = new THREE.Raycaster()
  const ponteiro = new THREE.Vector2()
  const relogio = new THREE.Timer()

  let veu: VeuTrofeu | null = null
  if (opcoes.pontilhado) {
    try {
      veu = criarVeuTrofeu(renderer, scene, camera)
    } catch {
      veu = null
    }
  }

  // Ponto da tela onde fica o centro do troféu (origem das ondas automáticas)
  const centroNaTela = () => {
    const v = ALVO.clone().project(camera)
    return { x: ((v.x + 1) / 2) * (canvas.clientWidth || 1), y: ((1 - v.y) / 2) * (canvas.clientHeight || 1) }
  }

  const ajustar = () => {
    const w = canvas.clientWidth || 380
    const h = canvas.clientHeight || 380
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    veu?.ajustar(w, h)
  }
  ajustar()
  window.addEventListener('resize', ajustar)

  const aoPointerDown = (e: PointerEvent) => {
    arrastando = true
    inicioX = ultimoX = e.clientX
    inicioY = ultimoY = e.clientY
    tempoToque = performance.now()
    velAz = 0
    canvas.setPointerCapture(e.pointerId)
    const r = canvas.getBoundingClientRect()
    veu?.apontar(e.clientX - r.left, e.clientY - r.top)
  }

  const aoPointerMove = (e: PointerEvent) => {
    if (!arrastando) return
    const rv = canvas.getBoundingClientRect()
    veu?.apontar(e.clientX - rv.left, e.clientY - rv.top)
    const dx = e.clientX - ultimoX
    const dy = e.clientY - ultimoY
    ultimoX = e.clientX
    ultimoY = e.clientY
    if (Math.hypot(e.clientX - inicioX, e.clientY - inicioY) > 6) {
      modoManual = true
      ultimoGesto = relogio.getElapsed()
    }
    const dAz = -dx * 0.011
    alvoAz += dAz
    velAz = dAz
    alvoEl = Math.max(-0.12, Math.min(0.88, alvoEl + dy * 0.008))
  }

  const aoPointerUp = (e: PointerEvent) => {
    if (!arrastando) return
    arrastando = false
    veu?.soltar()
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId)
    }
    const distPx = Math.hypot(e.clientX - inicioX, e.clientY - inicioY)
    const dur = performance.now() - tempoToque
    if (distPx < 9 && dur < 450) {
      const r = canvas.getBoundingClientRect()
      ponteiro.x = ((e.clientX - r.left) / r.width) * 2 - 1
      ponteiro.y = -((e.clientY - r.top) / r.height) * 2 + 1
      pulsoT = relogio.getElapsed()
      // Toque: uma onda a partir do dedo revela o troféu inteiro por um instante
      veu?.onda(e.clientX - r.left, e.clientY - r.top)
      // O raio sobre a malha do troféu é caro: só quando alguém precisa saber se o toque o acertou
      if (opcoes.aoInteragir) {
        raycaster.setFromCamera(ponteiro, camera)
        const hits = raycaster.intersectObjects(grupoTrofeu.children, true)
        if (hits.length > 0 || distPx < 6) opcoes.aoInteragir()
      }
    }
  }

  canvas.addEventListener('pointerdown', aoPointerDown)
  canvas.addEventListener('pointermove', aoPointerMove)
  canvas.addEventListener('pointerup', aoPointerUp)
  canvas.addEventListener('pointercancel', aoPointerUp)

  const reduzMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const aplicarExplodido = (k: number) => {
    // Curva suave quintic (teardown kit/engine smoother)
    const u = Math.max(0, Math.min(1, k))
    const e = u * u * u * (u * (u * 6 - 15) + 10)
    for (const p of pecasExplodiveis) {
      p.obj.position.copy(p.basePos).addScaledVector(p.offset, e)
    }
  }

  const posicionarCamera = () => {
    const fatorAspecto = camera.aspect < 0.95 ? 1.1 : 1.0
    const d = dist * fatorAspecto
    camera.position.set(
      ALVO.x + d * Math.cos(el) * Math.sin(az),
      ALVO.y + d * Math.sin(el),
      ALVO.z + d * Math.cos(el) * Math.cos(az),
    )
    camera.lookAt(ALVO)
  }

  const desenhar = () => {
    if (!visivel && !modoCaptura) {
      quadro = 0
      return
    }
    quadro = requestAnimationFrame(desenhar)
    relogio.update()
    const t = relogio.getElapsed()

    if (!modoCaptura) {
      if (!arrastando) {
        if (modoManual && t - ultimoGesto < 7.0) {
          alvoAz += velAz
          velAz *= 0.92
        } else if (!reduzMovimento) {
          // Oscilação elegante de vitrine exibindo frente, reflexo no espelho e relevo das 3 ondas
          if (explodidoAlvo > 0.5) {
            alvoAz = -0.68 + Math.sin(t * 0.45) * 0.25
            alvoEl = 0.22 + Math.cos(t * 0.35) * 0.04
          } else {
            alvoAz = Math.sin(t * 0.52) * 0.48
            alvoEl = 0.18 + Math.cos(t * 0.38) * 0.06
          }
        }
      }

      az += (alvoAz - az) * 0.11
      el += (alvoEl - el) * 0.11
      dist += (alvoDist - dist) * 0.11
      explodidoAtual += (explodidoAlvo - explodidoAtual) * 0.1
      aplicarExplodido(explodidoAtual)

      // Pulso tátil ao tocar no troféu
      const dtPulso = t - pulsoT
      if (dtPulso >= 0 && dtPulso < 0.7) {
        const k = Math.sin((dtPulso / 0.7) * Math.PI)
        grupoTrofeu.scale.setScalar(1 + k * 0.035)
        anelMat.opacity = 0.34 + k * 0.55
        anelBase.scale.setScalar(1 + k * 0.12)
      } else {
        grupoTrofeu.scale.setScalar(1)
        anelMat.opacity = 0.3 + 0.09 * Math.sin(t * 2.0)
        anelBase.scale.setScalar(1)
      }
    }

    posicionarCamera()
    if (veu) veu.desenhar()
    else renderer.render(scene, camera)
  }

  let obs: IntersectionObserver | undefined
  if ('IntersectionObserver' in window) {
    obs = new IntersectionObserver(
      ([e]) => {
        visivel = e.isIntersecting
        if (visivel && !quadro) quadro = requestAnimationFrame(desenhar)
      },
      { threshold: 0.05 },
    )
    obs.observe(canvas)
  }

  // Hook determinístico para a folha de revisão visual da skill teardown
  ;(window as unknown as Record<string, unknown>).__TROFEU_STAGE = {
    get ready() {
      return pronto
    },
    pose(azRad: number, elRad: number, dVal: number, explodeVal = 0) {
      modoCaptura = true
      az = alvoAz = azRad
      el = alvoEl = elRad
      dist = alvoDist = dVal
      explodidoAtual = explodidoAlvo = explodeVal
      aplicarExplodido(explodeVal)
      posicionarCamera()
      renderer.render(scene, camera)
    },
  }

  desenhar()

  return {
    girar360() {
      modoManual = true
      ultimoGesto = relogio.getElapsed()
      alvoAz += Math.PI * 2
      pulsoT = relogio.getElapsed()
    },
    irParaVista(vista: VistaTrofeu) {
      modoManual = true
      ultimoGesto = relogio.getElapsed()
      velAz = 0
      const p = VISTAS[vista]
      alvoAz = p.az
      alvoEl = p.el
      alvoDist = p.d
      pulsoT = relogio.getElapsed()
    },
    alternarExplodido(ativo?: boolean) {
      const proximo = ativo !== undefined ? ativo : explodidoAlvo < 0.5
      explodidoAlvo = proximo ? 1 : 0
      modoManual = true
      ultimoGesto = relogio.getElapsed()
      if (proximo) {
        alvoAz = -0.72
        alvoEl = 0.24
        alvoDist = 5.65
      } else {
        alvoAz = VISTAS.frente.az
        alvoEl = VISTAS.frente.el
        alvoDist = VISTAS.frente.d
      }
      opcoes.aoMudarExplodido?.(proximo)
      return proximo
    },
    pulsar() {
      pulsoT = relogio.getElapsed()
    },
    destruir() {
      cancelAnimationFrame(quadro)
      obs?.disconnect()
      window.removeEventListener('resize', ajustar)
      canvas.removeEventListener('pointerdown', aoPointerDown)
      canvas.removeEventListener('pointermove', aoPointerMove)
      canvas.removeEventListener('pointerup', aoPointerUp)
      canvas.removeEventListener('pointercancel', aoPointerUp)
      clearTimeout(ondaInicial)
      veu?.destruir()
      descartaveis.forEach((d) => d.dispose())
      renderer.dispose()
    },
  }
}
