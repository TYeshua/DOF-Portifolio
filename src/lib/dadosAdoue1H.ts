// Núcleo científico determinístico (fonte única de verdade) do estudo premiado no 13º PDPetro:
// "Caracterização Geoquímica Contínua de Rochas Geradoras por Mediação de Perfilagem Geofísica e Aprendizado de Máquina"
// Poço Adoue 1H · Intervalo Cline (Wolfcamp D, Bacia Midland, Texas) · 7.136–7.422 ft (1.600 níveis integrados).

export type AlvoAdoue = 'cot_denso' | 'cot_re' | 's2'
export type ClasseSuporte = 'alto' | 'moderado' | 'baixo' | 'fora'

export const ADOUE_CONFIG = {
  TOP_FT: 7136,
  BOT_FT: 7422,
  NIVEIS_TOTAIS: 1600,
  N_PERFIS: 12,
  N_XRF: 30,
  N_RAZOES: 7,
  N_VARIAVEIS: 385, // 9 × 42 + 7
  JANELA_FT: 0.5,
  N_ARVORES: 180,
  N_BLOCOS: 6,
  DELTA_WIRELINE_FT: 14,
  HC_AUTOCORR_FT: 10,
} as const

export type NivelPerfil = {
  ft: number
  norm: number // 0 (topo 7136) -> 1 (base 7422)
  grApi: number // 30..210 API
  logRes: number // 1.0..3.1 (log10 ohm·m)
  redoxXrf: number // índice normalizado U, Mo, V (0..1)
  caXrf: number // índice carbonático Ca (0..1)
  cotP50: number // % em peso
  cotP10: number
  cotP90: number
  s2P50: number // mg HC/g rocha
  s2P10: number
  s2P90: number
  suporte: ClasseSuporte
}

export type AmostraLab = {
  ft: number
  norm: number
  cot: number
  s2?: number
  tipo: 'denso' | 'rockeval'
}

export type MetricasOOF = {
  r2: number
  mae: number
  rmse: number
  vies: number
  unidade: string
  n: number
  superouRefBlocos: string
  ganhoXrfMaePct: number
}

// Perfis sintéticos e geofísicos digitalizados diretamente da Figura 2/3 do artigo (poço Adoue 1H, Cline)
const ANCORAS: Array<{
  ft: number
  gr: number
  logR: number
  cot: number
  s2: number
  ca: number
  disp: number
}> = [
  { ft: 7136, gr: 112, logR: 1.35, cot: 2.0, s2: 3.1, ca: 0.25, disp: 0.45 },
  { ft: 7146, gr: 108, logR: 1.25, cot: 2.1, s2: 3.4, ca: 0.30, disp: 0.40 },
  { ft: 7156, gr: 174, logR: 2.02, cot: 4.8, s2: 14.5, ca: 0.14, disp: 0.65 },
  { ft: 7164, gr: 102, logR: 1.48, cot: 1.9, s2: 2.9, ca: 0.36, disp: 0.35 },
  { ft: 7174, gr: 116, logR: 1.22, cot: 2.2, s2: 3.6, ca: 0.28, disp: 0.38 },
  { ft: 7184, gr: 176, logR: 2.68, cot: 6.4, s2: 22.8, ca: 0.10, disp: 0.72 },
  { ft: 7196, gr: 162, logR: 2.05, cot: 4.3, s2: 13.8, ca: 0.18, disp: 0.55 },
  { ft: 7204, gr: 96, logR: 1.20, cot: 1.6, s2: 2.1, ca: 0.42, disp: 0.35 },
  { ft: 7216, gr: 122, logR: 1.85, cot: 2.5, s2: 5.2, ca: 0.26, disp: 0.42 },
  { ft: 7228, gr: 138, logR: 1.92, cot: 2.9, s2: 6.8, ca: 0.22, disp: 0.45 },
  { ft: 7236, gr: 34, logR: 1.55, cot: 0.6, s2: 0.6, ca: 0.92, disp: 0.85 }, // banco carbonático / fora do domínio
  { ft: 7248, gr: 180, logR: 2.18, cot: 4.9, s2: 13.5, ca: 0.14, disp: 0.60 },
  { ft: 7260, gr: 112, logR: 1.65, cot: 2.5, s2: 4.8, ca: 0.30, disp: 0.38 },
  { ft: 7272, gr: 118, logR: 1.52, cot: 2.3, s2: 4.1, ca: 0.28, disp: 0.36 },
  { ft: 7286, gr: 108, logR: 1.50, cot: 2.0, s2: 3.5, ca: 0.32, disp: 0.38 },
  { ft: 7296, gr: 132, logR: 2.62, cot: 4.9, s2: 13.2, ca: 0.15, disp: 0.75 },
  { ft: 7303, gr: 146, logR: 3.04, cot: 7.5, s2: 24.4, ca: 0.08, disp: 0.88 }, // Payzone Cline (pico 1)
  { ft: 7312, gr: 124, logR: 2.48, cot: 4.5, s2: 12.6, ca: 0.18, disp: 0.82 },
  { ft: 7322, gr: 204, logR: 3.12, cot: 7.9, s2: 25.0, ca: 0.07, disp: 0.95 }, // Payzone Cline (pico 2)
  { ft: 7330, gr: 78, logR: 1.98, cot: 3.1, s2: 6.2, ca: 0.56, disp: 0.52 },
  { ft: 7342, gr: 112, logR: 1.48, cot: 0.9, s2: 0.8, ca: 0.44, disp: 0.26 },
  { ft: 7354, gr: 162, logR: 2.62, cot: 5.2, s2: 15.2, ca: 0.15, disp: 0.62 }, // Banco orgânico inferior
  { ft: 7364, gr: 106, logR: 1.42, cot: 1.2, s2: 1.1, ca: 0.36, disp: 0.28 },
  { ft: 7380, gr: 114, logR: 1.52, cot: 0.9, s2: 0.7, ca: 0.34, disp: 0.22 },
  { ft: 7400, gr: 108, logR: 1.38, cot: 0.95, s2: 0.6, ca: 0.38, disp: 0.22 },
  { ft: 7422, gr: 100, logR: 1.32, cot: 0.85, s2: 0.5, ca: 0.40, disp: 0.30 },
]

function classificarSuporte(ft: number): ClasseSuporte {
  if (ft >= 7233 && ft <= 7239) return 'fora'
  if (ft >= 7307 && ft <= 7314) return 'baixo'
  if ((ft >= 7184 && ft <= 7189) || (ft >= 7241 && ft <= 7245) || ft >= 7418) return 'moderado'
  return 'alto'
}

function interpAncoras(ft: number) {
  if (ft <= ANCORAS[0].ft) return ANCORAS[0]
  const last = ANCORAS[ANCORAS.length - 1]
  if (ft >= last.ft) return last
  for (let i = 0; i < ANCORAS.length - 1; i++) {
    const a = ANCORAS[i]
    const b = ANCORAS[i + 1]
    if (ft <= b.ft) {
      const t = (ft - a.ft) / (b.ft - a.ft)
      const s = t * t * (3 - 2 * t) // Hermite suave
      return {
        ft,
        gr: a.gr + (b.gr - a.gr) * s,
        logR: a.logR + (b.logR - a.logR) * s,
        cot: a.cot + (b.cot - a.cot) * s,
        s2: a.s2 + (b.s2 - a.s2) * s,
        ca: a.ca + (b.ca - a.ca) * s,
        disp: a.disp + (b.disp - a.disp) * s,
      }
    }
  }
  return last
}

// Gera 144 níveis contínuos determinísticos representando os 1.600 níveis integrados do Adoue 1H
export const PERFIL_ADOUE: NivelPerfil[] = Array.from({ length: 144 }, (_, i) => {
  const norm = i / 143
  const ft = ADOUE_CONFIG.TOP_FT + norm * (ADOUE_CONFIG.BOT_FT - ADOUE_CONFIG.TOP_FT)
  const base = interpAncoras(ft)
  const micro = Math.sin(ft * 0.62) * 0.18 + Math.cos(ft * 1.45) * 0.10
  const grApi = Math.max(28, Math.min(215, base.gr + micro * 16))
  const logRes = Math.max(1.0, Math.min(3.2, base.logR + micro * 0.09))
  const cotP50 = Math.max(0.45, Math.min(8.4, base.cot + micro * 0.28))
  const s2P50 = Math.max(0.35, Math.min(26.0, base.s2 + micro * 0.75))
  const redoxXrf = Math.max(0.06, Math.min(1, (cotP50 / 8.2) * 0.78 + (grApi / 210) * 0.22))
  const spreadCot = base.disp * 0.92
  const spreadS2 = base.disp * 2.85

  return {
    ft,
    norm,
    grApi,
    logRes,
    redoxXrf,
    caXrf: base.ca,
    cotP50,
    cotP10: Math.max(0.25, cotP50 - spreadCot),
    cotP90: Math.min(9.8, cotP50 + spreadCot * 1.05),
    s2P50,
    s2P10: Math.max(0.2, s2P50 - spreadS2),
    s2P90: Math.min(28.5, s2P50 + spreadS2 * 1.08),
    suporte: classificarSuporte(ft),
  }
})

// Gera amostras laboratoriais discretas determinísticas (espelhando 242 COT denso + 62 Rock-Eval/S2,
// incluindo os pontos extremos acima de 6% que ficam acima da curva P50 suavizada!)
let seed = 1300817
function randDet() {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}

export const AMOSTRAS_LAB: AmostraLab[] = (() => {
  const lista: AmostraLab[] = []
  // 84 amostras visíveis representando o conjunto denso (242 no artigo)
  for (let i = 0; i < 84; i++) {
    const norm = Math.max(0.006, Math.min(0.992, (i + 0.35 + (randDet() - 0.5) * 0.6) / 84))
    const ft = ADOUE_CONFIG.TOP_FT + norm * (ADOUE_CONFIG.BOT_FT - ADOUE_CONFIG.TOP_FT)
    // Gap pequeno em torno do banco carbonático 7236 para coerência com a barra de suporte
    if (ft > 7233.5 && ft < 7238.5) continue
    const b = interpAncoras(ft)
    // Extremos >= 6% ficam sistematicamente acima do P50 (achado honesto do artigo: viés -3,30%)
    const bonusExtremo = b.cot > 5.8 ? 1.15 + randDet() * 1.1 : 0
    const jitter = (randDet() - 0.5) * 0.95
    const cot = Math.max(0.4, Math.min(9.8, b.cot + jitter + bonusExtremo))
    lista.push({ ft, norm, cot, tipo: 'denso' })
  }
  // 34 amostras Rock-Eval + S2 (62 no artigo)
  for (let i = 0; i < 34; i++) {
    const norm = Math.max(0.01, Math.min(0.985, (i + 0.5 + (randDet() - 0.5) * 0.45) / 34))
    const ft = ADOUE_CONFIG.TOP_FT + norm * (ADOUE_CONFIG.BOT_FT - ADOUE_CONFIG.TOP_FT)
    const b = interpAncoras(ft)
    const cot = Math.max(0.35, Math.min(8.6, b.cot + (randDet() - 0.5) * 0.85))
    const s2 = Math.max(0.3, Math.min(25.6, b.s2 + (randDet() - 0.5) * 2.2))
    lista.push({ ft, norm, cot, s2, tipo: 'rockeval' })
  }
  return lista.sort((a, b) => a.ft - b.ft)
})()

// Curvas reais da Figura 1 (Sensibilidade OOF à faixa de exclusão ε ∈ {3, 5, 10, 15} ft)
export const SENSIBILIDADE_EPSILON = [
  { eps: 3, r2Denso: 0.65, r2Re: 0.84, r2S2: 0.81, maeDenso: 0.73, maeRe: 0.58, maeS2: 2.27 },
  { eps: 5, r2Denso: 0.63, r2Re: 0.84, r2S2: 0.81, maeDenso: 0.76, maeRe: 0.58, maeS2: 2.31 },
  { eps: 10, r2Denso: 0.59, r2Re: 0.84, r2S2: 0.80, maeDenso: 0.82, maeRe: 0.62, maeS2: 2.47 },
  { eps: 15, r2Denso: 0.58, r2Re: 0.83, r2S2: 0.79, maeDenso: 0.84, maeRe: 0.62, maeS2: 2.52 },
] as const

export const TABELA_1_ARTIGO = [
  { id: 'cot_denso' as AlvoAdoue, nome: 'COT denso', n: 242, r2: '0,59', mae: '0,82 %', rmse: '1,25 %', blocos: '3 / 6 blocos' },
  { id: 'cot_re' as AlvoAdoue, nome: 'COT Rock-Eval', n: 62, r2: '0,84', mae: '0,62 %', rmse: '0,83 %', blocos: '2 / 6 blocos' },
  { id: 's2' as AlvoAdoue, nome: 'S2 (Rock-Eval)', n: 62, r2: '0,80', mae: '2,47 mg HC/g', rmse: '3,27 mg HC/g', blocos: '3 / 6 blocos' },
] as const

export type ParametrosAdoue = {
  alvo: AlvoAdoue
  faixaExclusaoFt: number // 3..15 ft (principal: 10)
  deslocamentoFt: number // -10..+10 ft (principal: 0)
  usarXrf: boolean // Perfis + ED-XRF vs Só Perfis convencionais
  blocoAtivo: number // 1..6
}

export function calcularMetricasAdoue(p: ParametrosAdoue): MetricasOOF {
  // Interpolação nas curvas reais da Figura 1 (A e C)
  const eps = Math.max(3, Math.min(15, p.faixaExclusaoFt))
  let lo: (typeof SENSIBILIDADE_EPSILON)[number] = SENSIBILIDADE_EPSILON[0]
  let hi: (typeof SENSIBILIDADE_EPSILON)[number] = SENSIBILIDADE_EPSILON[SENSIBILIDADE_EPSILON.length - 1]
  for (let i = 0; i < SENSIBILIDADE_EPSILON.length - 1; i++) {
    if (eps <= SENSIBILIDADE_EPSILON[i + 1].eps) {
      lo = SENSIBILIDADE_EPSILON[i]
      hi = SENSIBILIDADE_EPSILON[i + 1]
      break
    }
  }
  const f = hi.eps === lo.eps ? 0 : (eps - lo.eps) / (hi.eps - lo.eps)
  const lerp = (a: number, b: number) => a + (b - a) * f

  // Efeito do deslocamento dos blocos (Figura 1 B e D: Δ=0 é o caso mais conservador!)
  const absShift = Math.abs(p.deslocamentoFt) / 10 // 0..1
  const bonusShiftR2 = p.alvo === 'cot_denso' ? (p.deslocamentoFt < 0 ? 0.11 * absShift : 0.02 * absShift) : 0.04 * absShift
  const reducaoShiftMae = p.alvo === 'cot_denso' ? 0.07 * absShift : p.alvo === 'cot_re' ? 0.04 * absShift : 0.14 * absShift

  // Penalidade ao remover ED-XRF (estudo de ablação do artigo: ED-XRF reduz erro frente a perfis isolados)
  const penXrfR2 = p.usarXrf ? 0 : p.alvo === 'cot_denso' ? -0.14 : p.alvo === 'cot_re' ? -0.11 : -0.13
  const penXrfMae = p.usarXrf ? 0 : p.alvo === 'cot_denso' ? 0.19 : p.alvo === 'cot_re' ? 0.16 : 0.58

  if (p.alvo === 'cot_denso') {
    const r2 = Math.max(0.25, Math.min(0.88, lerp(lo.r2Denso, hi.r2Denso) + bonusShiftR2 + penXrfR2))
    const mae = Math.max(0.5, lerp(lo.maeDenso, hi.maeDenso) - reducaoShiftMae + penXrfMae)
    return {
      r2,
      mae,
      rmse: mae * 1.524,
      vies: -0.003,
      unidade: '%',
      n: 242,
      superouRefBlocos: '3 de 6 blocos',
      ganhoXrfMaePct: 19,
    }
  }
  if (p.alvo === 'cot_re') {
    const r2 = Math.max(0.45, Math.min(0.92, lerp(lo.r2Re, hi.r2Re) + bonusShiftR2 + penXrfR2))
    const mae = Math.max(0.45, lerp(lo.maeRe, hi.maeRe) - reducaoShiftMae + penXrfMae)
    return {
      r2,
      mae,
      rmse: mae * 1.34,
      vies: 0.03,
      unidade: '%',
      n: 62,
      superouRefBlocos: '2 de 6 blocos',
      ganhoXrfMaePct: 20,
    }
  }
  const r2 = Math.max(0.40, Math.min(0.90, lerp(lo.r2S2, hi.r2S2) + bonusShiftR2 + penXrfR2))
  const mae = Math.max(1.9, lerp(lo.maeS2, hi.maeS2) - reducaoShiftMae + penXrfMae)
  return {
    r2,
    mae,
    rmse: mae * 1.324,
    vies: -0.18,
    unidade: 'mg HC/g',
    n: 62,
    superouRefBlocos: '3 de 6 blocos',
    ganhoXrfMaePct: 19,
  }
}

export function limitesBlocoFt(blocoIdx1Based: number, deslocamentoFt: number): { topoFt: number; baseFt: number; topoNorm: number; baseNorm: number } {
  const span = ADOUE_CONFIG.BOT_FT - ADOUE_CONFIG.TOP_FT
  const step = span / ADOUE_CONFIG.N_BLOCOS
  const rawTop = ADOUE_CONFIG.TOP_FT + (blocoIdx1Based - 1) * step + (blocoIdx1Based > 1 ? deslocamentoFt : 0)
  const rawBot = ADOUE_CONFIG.TOP_FT + blocoIdx1Based * step + (blocoIdx1Based < ADOUE_CONFIG.N_BLOCOS ? deslocamentoFt : 0)
  const topoFt = Math.max(ADOUE_CONFIG.TOP_FT, Math.min(ADOUE_CONFIG.BOT_FT - 20, rawTop))
  const baseFt = Math.max(topoFt + 20, Math.min(ADOUE_CONFIG.BOT_FT, rawBot))
  return {
    topoFt,
    baseFt,
    topoNorm: (topoFt - ADOUE_CONFIG.TOP_FT) / span,
    baseNorm: (baseFt - ADOUE_CONFIG.TOP_FT) / span,
  }
}
