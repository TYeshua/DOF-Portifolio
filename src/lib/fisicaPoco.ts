// Núcleo físico-hidráulico e volumétrico determinístico (sem Math.random)
// Fonte única de verdade (arquitetura teardown): alimenta simultaneamente
// a cena 3D (rotação, fluxo de lama, curso do top drive) e todos os painéis do HUD.

export const POCO_CONFIG = {
  LDA: 2100, // Lâmina d'água (m)
  COND_END: 2210, // Condutor 36"
  SURF_END: 2820, // Superfície 20"
  INT1_END: 3580, // Intermediário 13-3/8" (Topo do Sal)
  INT2_END: 4220, // Revestimento Sal 9-5/8" (Base do Sal)
  LINER_TOP: 4080, // Topo do Liner 7"
  TD_PADRAO: 4650, // Profundidade total padrão (m)
  PORE_TD_PPG: 10.6, // Pressão de poros no reservatório Pré-Sal (ppg)
  FRAC_TD_PPG: 13.6, // Gradiente de fratura no reservatório (ppg)
  BHST_C: 138.0, // Temperatura estática de fundo (°C)
  OD_TUBO_IN: 5.0, // Drill pipe 5 in
  M_PARA_FT: 3.28084,
} as const

export const FASES_BROCA = [
  { id: '8.5', d: 8.5, rotulo: '8½"', desc: 'Pré-Sal / Produção' },
  { id: '12.25', d: 12.25, rotulo: '12¼"', desc: 'Fase de Sal' },
  { id: '17.5', d: 17.5, rotulo: '17½"', desc: 'Superfície' },
] as const

export const REVESTIMENTOS = [
  { nome: 'Condutor 36"', trecho: '2.100–2.210 m', md0: 2100, md1: 2210, pct: 100, status: 'CBL 99%', vista: 'casings' as const },
  { nome: 'Superfície 20"', trecho: '2.100–2.820 m', md0: 2100, md1: 2820, pct: 98, status: 'CBL 98%', vista: 'casings' as const },
  { nome: 'Interm. 13⅜"', trecho: '2.100–3.580 m', md0: 2100, md1: 3580, pct: 96, status: 'CBL 96%', vista: 'casings' as const },
  { nome: 'Sal 9⅝"', trecho: '2.100–4.220 m', md0: 2100, md1: 4220, pct: 95, status: 'Selado', vista: 'linerSal' as const },
  { nome: 'Liner 7"', trecho: '4.080–4.650 m', md0: 4080, md1: 4650, pct: 94, status: 'Packer OK', vista: 'linerSal' as const },
] as const

// Perfil geomecânico de referência (2.100 m -> 4.650 m)
export const PERFIL_GEOMEC = {
  profundidades: [2100, 2500, 2820, 3200, 3580, 3900, 4220, 4450, 4650],
  poros: [8.8, 9.2, 9.6, 9.9, 10.2, 10.3, 10.4, 10.5, 10.6],
  fratura: [11.2, 11.9, 12.4, 12.8, 13.8, 14.3, 13.9, 13.7, 13.6],
} as const

export type EntradasPoco = {
  rpm: number
  wob: number // klbf
  gpm: number // gal/min
  mw: number // ppg
  tvdM: number // profundidade vertical (m)
  dPocoIn: number // diâmetro da broca/fase (in)
}

export type TelemetriaPoco = {
  // Volumétricos & Controle de Poço
  volAnularBbl: number
  volAnularM3: number
  bottomsUpMin: number
  velAnularMMin: number
  velAnularFtMin: number
  // Hidráulica & Geomecânica
  pHydroPsi: number
  pHydroBar: number
  dPAnnPsi: number
  bhpPsi: number
  sppPsi: number
  ecdPpg: number
  hsi: number
  bhctC: number
  windowPosNorm: number
  safetyPct: number
  windowStatus: 'JANELA SEGURA' | 'ALERTA FRATURA' | 'RISCO KICK'
  isAlarm: boolean
  // Dinâmica de Perfuração
  ropMH: number
  torqueKNm: number
  mseMpa: number
  vibG: number
  // Cinemática 3D derivada (fonte única)
  angularSpeed: number
  flowSpeed: number
  heave: number
}

export function calcularFisicaPoco(t: number, inp: EntradasPoco): TelemetriaPoco {
  const { rpm, wob, gpm, mw, tvdM, dPocoIn } = inp
  const tvdFt = tvdM * POCO_CONFIG.M_PARA_FT
  const areaAnular = Math.max(10, dPocoIn * dPocoIn - POCO_CONFIG.OD_TUBO_IN * POCO_CONFIG.OD_TUBO_IN)

  // 1. Cálculos volumétricos de campo (capacidade anular e bottoms-up)
  const capAnularBblFt = areaAnular / 1029.4
  const volAnularBbl = capAnularBblFt * tvdFt
  const volAnularM3 = volAnularBbl * 0.158987
  const vazaoBblMin = Math.max(1, gpm / 42.0)
  const bottomsUpMin = volAnularBbl / vazaoBblMin

  const velAnularFtMin = (24.5 * gpm) / areaAnular
  const velAnularMMin = velAnularFtMin * 0.3048

  // 2. Hidráulica de perfuração e Janela Geomecânica (ECD vs Poros/Fratura)
  const pHydroPsi = 0.052 * mw * tvdFt
  const pHydroBar = pHydroPsi * 0.0689476

  const fatorDiam = Math.pow(8.5 / dPocoIn, 1.45)
  const dPAnnPsi = 580.0 * Math.pow(gpm / 780.0, 1.75) * (mw / 11.4) * (tvdM / 4650.0) * fatorDiam
  const ecdPpg = mw + dPAnnPsi / (0.052 * tvdFt)
  const bhpPsi = pHydroPsi + dPAnnPsi

  const dPString = 1860.0 * Math.pow(gpm / 780.0, 1.8) * (mw / 11.4) * (tvdM / 4650.0)
  const dPBit = 1140.0 * Math.pow(gpm / 780.0, 2.0) * (mw / 11.4)
  const sppPsi = dPString + dPBit + dPAnnPsi + 26.0 * Math.sin(t * 2.7) + 10.0 * Math.cos(t * 5.6)

  const bitAreaSqIn = Math.PI * dPocoIn * dPocoIn * 0.25
  const hsi = (dPBit * gpm) / (1714.0 * bitAreaSqIn)
  const bhctC = POCO_CONFIG.BHST_C - 14.5 * Math.pow(gpm / 780.0, 0.65)

  // Janela operacional
  const span = POCO_CONFIG.FRAC_TD_PPG - POCO_CONFIG.PORE_TD_PPG
  const rawNorm = (ecdPpg - POCO_CONFIG.PORE_TD_PPG) / span
  const windowPosNorm = Math.max(0, Math.min(1, rawNorm))
  const margin = Math.min(ecdPpg - POCO_CONFIG.PORE_TD_PPG, POCO_CONFIG.FRAC_TD_PPG - ecdPpg)
  const safetyPct = Math.max(0, Math.min(100, Math.round((margin / (span * 0.5)) * 100)))

  let windowStatus: TelemetriaPoco['windowStatus'] = 'JANELA SEGURA'
  let isAlarm = false
  if (ecdPpg >= POCO_CONFIG.FRAC_TD_PPG - 0.18) {
    windowStatus = 'ALERTA FRATURA'
    isAlarm = true
  } else if (ecdPpg <= POCO_CONFIG.PORE_TD_PPG + 0.18 || mw < POCO_CONFIG.PORE_TD_PPG) {
    windowStatus = 'RISCO KICK'
    isAlarm = true
  }

  // 3. Dinâmica mecânica de perfuração
  const limpeza = Math.min(1.22, Math.max(0.55, 0.72 + 0.12 * hsi))
  let ropMH = 0
  let torqueKNm = 0
  let mseMpa = 0
  let vibG = 0.12

  if (rpm > 0) {
    ropMH = 22.8 * Math.pow(wob / 24.0, 0.78) * Math.pow(rpm / 125.0, 0.7) * limpeza * (1.0 + 0.024 * Math.sin(t * 1.6))
    torqueKNm = 10.8 + 0.074 * rpm + 0.265 * wob + 0.9 * Math.sin(t * 2.4) + 0.38 * Math.cos(t * 6.2)
    const wobN = wob * 4448.22
    const areaM2 = bitAreaSqIn * 0.00064516
    const ropMSec = Math.max(0.0005, ropMH / 3600.0)
    const rotTerm = (2.0 * Math.PI * (rpm / 60.0) * (torqueKNm * 1000.0)) / (areaM2 * ropMSec)
    mseMpa = Math.max(45, Math.min(480, (wobN / areaM2 + rotTerm * 0.16) / 1e6))
    vibG = 0.36 + 0.004 * rpm + 0.015 * wob + 0.22 * Math.sin(t * 7.8) + 0.11 * Math.cos(t * 13.4)
  }

  return {
    volAnularBbl,
    volAnularM3,
    bottomsUpMin,
    velAnularMMin,
    velAnularFtMin,
    pHydroPsi,
    pHydroBar,
    dPAnnPsi,
    bhpPsi,
    sppPsi,
    ecdPpg,
    hsi,
    bhctC,
    windowPosNorm,
    safetyPct,
    windowStatus,
    isAlarm,
    ropMH,
    torqueKNm,
    mseMpa,
    vibG,
    angularSpeed: (rpm / 60.0) * Math.PI * 0.92,
    flowSpeed: (gpm / 780.0) * 0.165,
    heave: rpm > 0 ? Math.sin(t * 0.9) * 0.22 : 0,
  }
}
