import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'

// Véu pontilhado do troféu (adaptado do DitherVeil, do React Bits).
// O troféu aparece impresso em pontos, como numa folha técnica: tinta do site sobre fundo
// transparente, então a grade da página continua por trás e não há caixa nenhuma.
// Onde o dedo passa, o render real aparece com uma borda laranja fina e some aos poucos.
// Um toque solta uma onda que revela o troféu inteiro por um instante.
//
// Diferenças do original: roda dentro da cena three.js (um contexto WebGL só, importante no
// celular), lê a cena 3D ao vivo em vez de uma foto e usa pontilhado ordenado (Bayer 8×8)
// na placa de vídeo, porque a difusão de erro (Floyd) é feita na CPU e não acompanha o 3D girando.

const ESCALA_MASCARA = 0.5
const MAX_ONDAS = 4
const DURACAO_ONDA = 1.2 // s
const SEGURA = 1.6
const INTRO_MS = 1100

const vertice = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

// Rastro do dedo: um traço do ponto anterior ao atual, somado ao que já havia e desbotando
const fragMascara = /* glsl */ `
uniform sampler2D tAnterior;
uniform vec2 uTamanho;
uniform vec2 uDe;
uniform vec2 uPara;
uniform float uRaio;
uniform float uSuavidade;
uniform float uForca;
uniform float uDesbota;
varying vec2 vUv;

float distanciaTraco(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float h = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0);
  return length(p - a - ab * h);
}

void main() {
  vec2 p = vUv * uTamanho;
  float rastro = max(texture2D(tAnterior, vUv).r - uDesbota, 0.0);
  float faixa = max(uRaio * uSuavidade, 1.0) * ${SEGURA.toFixed(2)};
  float d = distanciaTraco(p, uDe, uPara);
  rastro = max(rastro, clamp((uRaio - d) / faixa, 0.0, 1.0) * uForca);
  gl_FragColor = vec4(rastro, 0.0, 0.0, 1.0);
}
`

// Composição final: pontilhado nas células, render real onde a máscara revela, borda laranja
// entre os dois. Saída com alfa pré-multiplicado (o fundo é a própria página).
const fragVeu = /* glsl */ `
uniform sampler2D tDiffuse;
uniform sampler2D tMascara;
uniform vec2 uResolucao;
uniform vec2 uTamanho;
uniform float uCelula;
uniform vec3 uTinta;
uniform vec3 uBorda;
uniform float uLarguraBorda;
uniform float uInverter;
uniform float uContraste;
uniform float uIntro;
uniform vec4 uOndas[${MAX_ONDAS}];
uniform float uLarguraOnda;
varying vec2 vUv;

float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }

float onda(vec2 p) {
  float v = 0.0;
  for (int i = 0; i < ${MAX_ONDAS}; i++) {
    vec4 o = uOndas[i];
    if (o.w <= 0.0) continue;
    float desvio = distance(p, o.xy) - o.z;
    float borda = desvio > 0.0 ? desvio / (uLarguraOnda * 0.35) : -desvio / uLarguraOnda;
    v = max(v, clamp(1.0 - borda, 0.0, 1.0) * o.w);
  }
  return v;
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 celula = floor(px / uCelula);
  vec2 uvCelula = ((celula + 0.5) * uCelula) / uResolucao;

  // Tom da célula: o canal rgb vem pré-multiplicado pelo alfa (fundo transparente)
  vec4 amostra = texture2D(tDiffuse, uvCelula);
  float a = amostra.a;
  float lum = dot(amostra.rgb, vec3(0.2126, 0.7152, 0.0722)) / max(a, 0.0001);
  // Escuro: pontos claros onde o troféu brilha. Claro: tinta onde ele é escuro (como impressão).
  // No claro, o preto não vira bloco sólido: no máximo ~80% de tinta, para manter a trama
  // e o acrílico claro guarda uma trama mínima (senão a silhueta some no papel)
  float tom = mix(lum, max((1.0 - lum) * 0.82, 0.3), uInverter);
  tom = pow(clamp((tom - 0.5) * uContraste + 0.5, 0.0, 1.0), 1.25) * a;
  // O limiar nunca é zero: sem troféu (tom 0) não sai ponto nenhum
  float ponto = step(bayer8(celula) + 0.5 / 64.0, tom);
  vec4 pontilhado = vec4(uTinta, 1.0) * ponto;

  vec4 real = texture2D(tDiffuse, vUv);

  vec2 p = uvCelula * uTamanho;
  float mascara = max(clamp(texture2D(tMascara, uvCelula).r * ${SEGURA.toFixed(2)}, 0.0, 1.0), onda(p));
  float ordem = bayer8(celula.yx);
  float baixo = ordem * (1.0 - uLarguraBorda);
  vec4 cor = mix(pontilhado, vec4(uBorda, 1.0) * a, step(baixo, mascara) * step(0.001, uLarguraBorda) * step(0.002, mascara));
  cor = mix(cor, real, step(baixo + uLarguraBorda, mascara) * step(0.002, mascara));

  // Entrada: os pontos surgem do centro para fora
  vec2 aspecto = vec2(uResolucao.x / uResolucao.y, 1.0);
  float alcance = length((uvCelula - 0.5) * aspecto) / length(aspecto * 0.5);
  float aparece = step(alcance * 0.72 + bayer8(celula + vec2(3.0, 5.0)) * 0.28, uIntro * 1.001);
  gl_FragColor = cor * aparece;
}
`

const hexParaCor = (hex: string) => {
  const c = new THREE.Color()
  try {
    c.set(hex.trim() || '#f1ede6')
  } catch {
    c.set('#f1ede6')
  }
  // As cores do CSS já estão em sRGB e a saída deste passe não é convertida: usa os valores crus
  return new THREE.Vector3(c.r, c.g, c.b)
}

export type VeuTrofeu = {
  desenhar: () => void
  ajustar: (w: number, h: number) => void
  // x, y em px CSS a partir do canto superior esquerdo do canvas
  apontar: (x: number, y: number) => void
  soltar: () => void
  onda: (x: number, y: number) => void
  comecar: () => void
  destruir: () => void
}

export function criarVeuTrofeu(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): VeuTrofeu {
  const reduzMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const dpr = renderer.getPixelRatio()

  const composer = new EffectComposer(
    renderer,
    // Sem antisserrilhado: o pontilhado já quantiza as bordas e economiza memória de vídeo no celular
    new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }),
  )
  composer.addPass(new RenderPass(scene, camera, undefined, new THREE.Color(0x000000), 0))
  composer.addPass(new OutputPass())

  const veu = new ShaderPass(
    new THREE.ShaderMaterial({
      vertexShader: vertice,
      fragmentShader: fragVeu,
      uniforms: {
        tDiffuse: { value: null },
        tMascara: { value: null },
        uResolucao: { value: new THREE.Vector2(1, 1) },
        uTamanho: { value: new THREE.Vector2(1, 1) },
        uCelula: { value: 2 * dpr },
        uTinta: { value: new THREE.Vector3(1, 1, 1) },
        uBorda: { value: new THREE.Vector3(1, 0.33, 0) },
        uLarguraBorda: { value: 0.16 },
        uInverter: { value: 0 },
        uContraste: { value: 1.25 },
        uIntro: { value: 0 },
        uOndas: { value: Array.from({ length: MAX_ONDAS }, () => new THREE.Vector4()) },
        uLarguraOnda: { value: 120 },
      },
      depthTest: false,
      depthWrite: false,
    }),
  )
  composer.addPass(veu)
  const u = veu.uniforms

  // Máscara do rastro em meia resolução, alternando entre dois alvos (lê um, escreve no outro)
  const criarAlvo = (w: number, h: number) =>
    new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
  let mascaras = [criarAlvo(2, 2), criarAlvo(2, 2)]
  const matMascara = new THREE.ShaderMaterial({
    vertexShader: vertice,
    fragmentShader: fragMascara,
    uniforms: {
      tAnterior: { value: mascaras[0].texture },
      uTamanho: { value: new THREE.Vector2(1, 1) },
      uDe: { value: new THREE.Vector2() },
      uPara: { value: new THREE.Vector2() },
      uRaio: { value: 90 },
      uSuavidade: { value: 0.6 },
      uForca: { value: 0 },
      uDesbota: { value: 1 },
    },
    depthTest: false,
    depthWrite: false,
  })
  const cenaMascara = new THREE.Scene()
  const quadMascara = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), matMascara)
  quadMascara.frustumCulled = false
  cenaMascara.add(quadMascara)
  const camMascara = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  // Cores do tema atual, lidas das variáveis do CSS
  const lerTema = () => {
    const css = getComputedStyle(document.documentElement)
    u.uTinta.value = hexParaCor(css.getPropertyValue('--ink'))
    u.uBorda.value = hexParaCor(css.getPropertyValue('--accent'))
    u.uInverter.value = document.documentElement.dataset.theme === 'light' ? 1 : 0
  }
  lerTema()
  const obsTema = new MutationObserver(lerTema)
  obsTema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

  let largura = 1
  let altura = 1
  let inicioIntro = -1
  let ultimo = performance.now()
  let presenca = 0
  const dedo = { x: 0, y: 0, dentro: false, novo: true }
  const pincel = { x: 0, y: 0, px: 0, py: 0 }
  const ondas: { x: number; y: number; t0: number }[] = []
  const RAIO = 78 // px CSS: do tamanho de uma ponta de dedo com folga
  const PERMANENCIA = 1.0 // s até o rastro sumir

  const ajustar = (w: number, h: number) => {
    largura = Math.max(1, w)
    altura = Math.max(1, h)
    composer.setPixelRatio(dpr)
    composer.setSize(largura, altura)
    u.uResolucao.value.set(largura * dpr, altura * dpr)
    u.uTamanho.value.set(largura, altura)
    matMascara.uniforms.uTamanho.value.set(largura, altura)
    u.uLarguraOnda.value = Math.max(90, Math.min(largura, altura) * 0.32)
    const mw = Math.max(2, Math.round(largura * ESCALA_MASCARA))
    const mh = Math.max(2, Math.round(altura * ESCALA_MASCARA))
    if (mw !== mascaras[0].width || mh !== mascaras[0].height) {
      mascaras.forEach((m) => m.dispose())
      mascaras = [criarAlvo(mw, mh), criarAlvo(mw, mh)]
    }
  }

  const desenhar = () => {
    const agora = performance.now()
    const dt = Math.min(0.05, Math.max(0, (agora - ultimo) / 1000))
    ultimo = agora

    presenca += ((dedo.dentro ? 1 : 0) - presenca) * (1 - Math.exp(-dt / 0.16))
    if (dedo.novo) {
      pincel.x = pincel.px = dedo.x
      pincel.y = pincel.py = dedo.y
      dedo.novo = false
    } else {
      const segue = 1 - Math.exp(-dt / 0.035)
      pincel.x += (dedo.x - pincel.x) * segue
      pincel.y += (dedo.y - pincel.y) * segue
    }

    // Rastro: coordenadas com origem embaixo, como o gl_FragCoord
    const mu = matMascara.uniforms
    mu.tAnterior.value = mascaras[0].texture
    mu.uDe.value.set(pincel.px, altura - pincel.py)
    mu.uPara.value.set(pincel.x, altura - pincel.y)
    mu.uRaio.value = RAIO * (0.45 + 0.55 * presenca)
    mu.uForca.value = presenca
    mu.uDesbota.value = Math.max(dt / PERMANENCIA, 0.002)
    renderer.setRenderTarget(mascaras[1])
    renderer.render(cenaMascara, camMascara)
    renderer.setRenderTarget(null)
    mascaras.reverse()
    pincel.px = pincel.x
    pincel.py = pincel.y

    for (let i = ondas.length - 1; i >= 0; i--) if ((agora - ondas[i].t0) / 1000 >= DURACAO_ONDA) ondas.splice(i, 1)
    u.uOndas.value.forEach((v: THREE.Vector4) => v.set(0, 0, 0, 0))
    ondas.forEach((o, i) => {
      const k = (agora - o.t0) / 1000 / DURACAO_ONDA
      const alcance = Math.hypot(Math.max(o.x, largura - o.x), Math.max(o.y, altura - o.y)) + u.uLarguraOnda.value
      u.uOndas.value[i].set(o.x, altura - o.y, alcance * Math.sin((k * Math.PI) / 2), 1 - k * k * k)
    })

    u.tMascara.value = mascaras[0].texture
    const intro = inicioIntro < 0 ? 0 : reduzMovimento ? 1 : Math.min(1, (agora - inicioIntro) / INTRO_MS)
    u.uIntro.value = 1 - Math.pow(1 - intro, 2)
    composer.render()
  }

  return {
    desenhar,
    ajustar,
    apontar(x, y) {
      dedo.x = x
      dedo.y = y
      if (!dedo.dentro) {
        dedo.dentro = true
        dedo.novo = true
      }
    },
    soltar() {
      dedo.dentro = false
    },
    onda(x, y) {
      if (reduzMovimento) return
      ondas.push({ x, y, t0: performance.now() })
      if (ondas.length > MAX_ONDAS) ondas.shift()
    },
    comecar() {
      if (inicioIntro < 0) inicioIntro = performance.now()
    },
    destruir() {
      obsTema.disconnect()
      mascaras.forEach((m) => m.dispose())
      matMascara.dispose()
      quadMascara.geometry.dispose()
      ;(veu.material as THREE.Material).dispose()
      composer.dispose()
    },
  }
}
