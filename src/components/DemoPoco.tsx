import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Expand, Layers, Pause, Play, RotateCw, Scissors, Shrink, Tag, Waves } from 'lucide-react'
import {
  calcularFisicaPoco,
  FASES_BROCA,
  PERFIL_GEOMEC,
  POCO_CONFIG,
  REVESTIMENTOS,
  type EntradasPoco,
  type TelemetriaPoco,
} from '../lib/fisicaPoco'
import type { ControladorSimuladorPoco, EstadoCenaSimulador, RotuloProjetado, VistaSimulador } from '../lib/cenaSimuladorPoco'
import { useTema } from '../lib/tema'

type AbaSim = 'hidraulica' | 'perfuracao' | 'revestimentos'

const ENTRADAS_INICIAIS: EntradasPoco = {
  rpm: 125,
  wob: 24,
  gpm: 780,
  mw: 11.4,
  tvdM: POCO_CONFIG.TD_PADRAO,
  dPocoIn: 8.5,
}

const VISTAS: Array<{ id: VistaSimulador; rotulo: string }> = [
  { id: 'hero', rotulo: 'Geral' },
  { id: 'rigRiser', rotulo: 'Rig/Riser' },
  { id: 'bopStack', rotulo: 'BOP 15K' },
  { id: 'casings', rotulo: 'Revest.' },
  { id: 'linerSal', rotulo: 'Liner/Sal' },
  { id: 'bha', rotulo: 'BHA/PDC' },
  { id: 'geology', rotulo: 'Geologia' },
]

const BEATS_LABELS = ['Geral', 'Riser', 'BOP 15K', 'Corte', 'Liner 7"', 'BHA/PDC']
const TOTAL_TICKS = 22
const OSC_N = 48

const fmtBR = (v: number, casas = 1) => v.toFixed(casas).replace('.', ',')
const fmtInt = (v: number) => Math.round(v).toLocaleString('pt-BR')
const fmtMMSS = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s) % 60).padStart(2, '0')}`

function SliderCompacto(props: {
  id: string
  rotulo: string
  valorTexto: string
  valor: number
  min: number
  max: number
  step: number
  onChange: (v: number) => void
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-baseline justify-between gap-2 font-mono text-[0.72rem]">
        <label htmlFor={props.id} className="text-muted">
          {props.rotulo}
        </label>
        <output htmlFor={props.id} className="tabular font-semibold text-accent-ink">
          {props.valorTexto}
        </output>
      </div>
      <input
        id={props.id}
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.valor}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </div>
  )
}

function GraficoGeomecanico({ tel, mw }: { tel: TelemetriaPoco; mw: number }) {
  const geoX = (ppg: number) => 30 + ((Math.max(8, Math.min(16, ppg)) - 8) / 8) * 218
  const geoY = (md: number) => 8 + ((md - 2100) / (4650 - 2100)) * 80

  const { porePts, fracPts, safePoly } = useMemo(() => {
    const p = PERFIL_GEOMEC.profundidades.map((d, i) => `${geoX(PERFIL_GEOMEC.poros[i]).toFixed(1)},${geoY(d).toFixed(1)}`)
    const f = PERFIL_GEOMEC.profundidades.map((d, i) => `${geoX(PERFIL_GEOMEC.fratura[i]).toFixed(1)},${geoY(d).toFixed(1)}`)
    return { porePts: p.join(' '), fracPts: f.join(' '), safePoly: [...p, ...f.slice().reverse()].join(' ') }
  }, [])

  const deltaEcd = tel.ecdPpg - mw
  const ecdPts = PERFIL_GEOMEC.profundidades
    .map((d) => {
      const fracDepth = (d - 2100) / (4650 - 2100)
      const localEcd = mw + deltaEcd * (0.35 + 0.65 * fracDepth)
      return `${geoX(localEcd).toFixed(1)},${geoY(d).toFixed(1)}`
    })
    .join(' ')

  const corEcd = tel.isAlarm ? '#f43f5e' : 'var(--accent)'

  return (
    <div className="rounded-xl border border-line bg-sunken/80 p-2.5">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[0.65rem] text-muted">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-[2.5px] w-2.5 rounded-sm bg-[#38bdf8]" />
            Poros
          </span>
          <span className="inline-flex items-center gap-1 text-ink">
            <span className="inline-block h-[2.5px] w-2.5 rounded-sm bg-accent" />
            ECD live
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-[2.5px] w-2.5 rounded-sm bg-[#f43f5e]" />
            Fratura
          </span>
        </div>
        <span>8–16 ppg</span>
      </div>
      <svg viewBox="0 0 256 102" className="h-[108px] w-full" role="img" aria-label="Janela operacional geomecânica de 2.100 a 4.650 metros">
        <g stroke="var(--line)" strokeWidth="0.7" opacity="0.85">
          {[30, 84.5, 139, 193.5, 248].map((x) => (
            <line key={x} x1={x} y1="8" x2={x} y2="88" />
          ))}
          {[8, 35, 61, 88].map((y) => (
            <line key={y} x1="30" y1={y} x2="248" y2={y} />
          ))}
        </g>
        {/* Faixa de sal evaporítico 3.580–4.220 m */}
        <rect x="30" y="54.4" width="218" height="20.1" fill="#38bdf8" fillOpacity="0.12" />
        <text x="244" y="66.5" textAnchor="end" fontSize="6.4" fill="#38bdf8" fontFamily="var(--font-mono)" fontWeight="700">
          SAL EVAPORÍTICO
        </text>
        <polygon points={safePoly} fill="var(--accent)" fillOpacity="0.09" />
        <polyline points={porePts} fill="none" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="3 2" />
        <polyline points={fracPts} fill="none" stroke="#f43f5e" strokeWidth="1.5" />
        <line x1={geoX(mw)} y1="8" x2={geoX(mw)} y2="88" stroke="var(--muted)" strokeWidth="1" strokeDasharray="2 2" />
        <polyline points={ecdPts} fill="none" stroke={corEcd} strokeWidth="2.2" />
        <circle cx={geoX(tel.ecdPpg)} cy={geoY(4650)} r="3.4" fill={corEcd} stroke="var(--surface)" strokeWidth="1.3" />
        <g fontFamily="var(--font-mono)" fontSize="6.8" fill="var(--muted)">
          <text x="27" y="11" textAnchor="end">2,1k</text>
          <text x="27" y="38" textAnchor="end">2,9k</text>
          <text x="27" y="64" textAnchor="end">3,8k</text>
          <text x="27" y="90" textAnchor="end">4,65k</text>
          <text x="30" y="99" textAnchor="middle">8</text>
          <text x="84.5" y="99" textAnchor="middle">10</text>
          <text x="139" y="99" textAnchor="middle">12</text>
          <text x="193.5" y="99" textAnchor="middle">14</text>
          <text x="248" y="99" textAnchor="middle">16</text>
        </g>
      </svg>
    </div>
  )
}

function Oscilograma({ histTrq, histVib }: { histTrq: number[]; histVib: number[] }) {
  const trqPts = histTrq
    .map((v, i) => `${((i / (OSC_N - 1)) * 260).toFixed(1)},${(44 - Math.max(0, Math.min(1, v / 46)) * 32).toFixed(1)}`)
    .join(' ')
  const vibPts = histVib
    .map((v, i) => `${((i / (OSC_N - 1)) * 260).toFixed(1)},${(44 - Math.max(0, Math.min(1, v / 3.0)) * 32).toFixed(1)}`)
    .join(' ')

  return (
    <div className="relative overflow-hidden rounded-xl border border-line bg-sunken/80 p-2">
      <div className="mb-1 flex items-center justify-between font-mono text-[0.65rem] font-semibold">
        <span className="text-accent-ink">TORQUE FUNDO (kN·m)</span>
        <span className="text-[#38bdf8]">VIBRAÇÃO AXIAL (G)</span>
      </div>
      <svg viewBox="0 0 260 48" className="h-[52px] w-full" preserveAspectRatio="none" role="img" aria-label="Oscilógrafo em tempo real de torque e vibração">
        <line x1="0" y1="16" x2="260" y2="16" stroke="var(--line)" strokeWidth="0.8" />
        <line x1="0" y1="32" x2="260" y2="32" stroke="var(--line)" strokeWidth="0.8" />
        <polyline fill="none" stroke="#38bdf8" strokeWidth="1.4" strokeDasharray="3 2" points={vibPts} />
        <polyline fill="none" stroke="var(--accent)" strokeWidth="1.9" points={trqPts} />
      </svg>
    </div>
  )
}

export function DemoPoco() {
  const tema = useTema()
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasElRef = useRef<HTMLCanvasElement | null>(null)
  const ctrlRef = useRef<ControladorSimuladorPoco | null>(null)
  const [entradas, setEntradas] = useState<EntradasPoco>(ENTRADAS_INICIAIS)
  const [aba, setAba] = useState<AbaSim>('hidraulica')
  const [telaCheia, setTelaCheia] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [erroWebGL, setErroWebGL] = useState(false)

  // Toggles visuais
  const [showLabels, setShowLabels] = useState(true)
  const [showFlow, setShowFlow] = useState(true)
  const [showGeology, setShowGeology] = useState(true)
  const [turntable, setTurntable] = useState(false)
  const [explodeSlider, setExplodeSlider] = useState(0)
  const [cutSlider, setCutSlider] = useState(100)

  // Estado sincronizado da cena 3D (fonte única de verdade)
  const [cenaEstado, setCenaEstado] = useState<EstadoCenaSimulador>(() => ({
    vista: 'hero',
    tituloModo: 'PERFURANDO VERTICAL',
    subModo: '4.650 M TVD · PRUMO 0,04° · PRÉ-SAL',
    legendaTour: '01 Visão geral · poço vertical Pré-Sal',
    tourAtivo: true,
    tourTempo: 0,
    tourDuracao: 28.8,
    beatIdx: 0,
    explode: 0,
    cutaway: 1,
    telemetria: calcularFisicaPoco(0, ENTRADAS_INICIAIS),
    rotulos: [],
  }))

  // Buffer do oscilógrafo (atualizado a cada tick de telemetria)
  const [osc, setOsc] = useState(() => ({
    trq: new Array<number>(OSC_N).fill(26.4),
    vib: new Array<number>(OSC_N).fill(1.1),
  }))

  // Monta a cena Three.js em um canvas persistente (preserva contexto WebGL ao alternar tela cheia)
  useEffect(() => {
    let cancelado = false
    const host = hostRef.current
    if (!host) return

    const canvas = document.createElement('canvas')
    canvas.className = 'relative z-[2] block size-full cursor-grab touch-none active:cursor-grabbing'
    canvas.setAttribute('aria-label', 'Modelo 3D interativo do poço offshore vertical de 4.650 metros')
    host.appendChild(canvas)
    canvasElRef.current = canvas

    import('../lib/cenaSimuladorPoco')
      .then(({ criarCenaSimuladorPoco }) => {
        if (cancelado || !canvasElRef.current) return
        try {
          const ctrl = criarCenaSimuladorPoco(canvasElRef.current, {
            entradasIniciais: ENTRADAS_INICIAIS,
            temaInicial: tema,
            aoAtualizar: (st) => {
              setCenaEstado(st)
              setExplodeSlider(Math.round(st.explode * 100))
              setCutSlider(Math.round(st.cutaway * 100))
              setOsc((prev) => ({
                trq: [...prev.trq.slice(1), st.telemetria.torqueKNm],
                vib: [...prev.vib.slice(1), st.telemetria.vibG],
              }))
            },
          })
          ctrlRef.current = ctrl
          setCarregando(false)
        } catch {
          setErroWebGL(true)
          setCarregando(false)
        }
      })
      .catch(() => {
        if (!cancelado) {
          setErroWebGL(true)
          setCarregando(false)
        }
      })

    return () => {
      cancelado = true
      ctrlRef.current?.destruir()
      ctrlRef.current = null
      canvasElRef.current?.remove()
      canvasElRef.current = null
    }
    // Monta uma vez; tema e entradas são sincronizados pelos efeitos abaixo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Sincroniza entradas físicas com a cena 3D
  useEffect(() => {
    ctrlRef.current?.setEntradas(entradas)
    if (erroWebGL) {
      setCenaEstado((prev) => ({ ...prev, telemetria: calcularFisicaPoco(0, entradas) }))
    }
  }, [entradas, erroWebGL])

  // Sincroniza tema escuro / claro
  useEffect(() => {
    ctrlRef.current?.setTema(tema)
  }, [tema])

  // Move o mesmo canvas WebGL para o host ativo ao alternar tela cheia (sem recriar contexto)
  useEffect(() => {
    const host = hostRef.current
    const canvas = canvasElRef.current
    if (host && canvas && canvas.parentElement !== host) {
      host.appendChild(canvas)
    }
    const id = requestAnimationFrame(() => ctrlRef.current?.redimensionar())
    if (!telaCheia) return () => cancelAnimationFrame(id)
    const aoTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setTelaCheia(false)
      }
    }
    window.addEventListener('keydown', aoTecla, { capture: true })
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('keydown', aoTecla, { capture: true })
    }
  }, [telaCheia])

  const tel = cenaEstado.telemetria
  const litTicks = Math.round(tel.windowPosNorm * TOTAL_TICKS)
  const tourPct = (cenaEstado.tourTempo / cenaEstado.tourDuracao) * 100

  const palco = (
    <div
      className={
        telaCheia
          ? 'fixed inset-0 z-[70] flex flex-col bg-bg p-3 text-ink sm:p-4'
          : 'flex flex-col gap-2.5'
      }
      style={
        telaCheia
          ? {
              paddingTop: 'max(12px, env(safe-area-inset-top, 0px))',
              paddingBottom: 'max(14px, env(safe-area-inset-bottom, 0px))',
            }
          : undefined
      }
    >
      {/* Barra superior compacta: Janela Operacional ECD + Tela cheia */}
      <div
        className={`flex flex-col gap-1.5 rounded-xl border px-3 py-2 transition-colors ${
          tel.isAlarm ? 'border-[#f43f5e]/60 bg-[#f43f5e]/10' : 'border-line bg-surface'
        }`}
      >
        <div className="flex items-center justify-between gap-2 font-mono text-[0.7rem]">
          <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold">
            <span
              aria-hidden
              className={`size-2 shrink-0 rounded-full ${
                tel.isAlarm ? 'animate-pulse bg-[#f43f5e]' : 'bg-good'
              }`}
            />
            <span className={`truncate ${tel.isAlarm ? 'text-[#f43f5e]' : 'text-ink'}`}>{tel.windowStatus}</span>
          </span>
          <div className="flex items-center gap-2">
            <span className={`tabular font-bold ${tel.isAlarm ? 'text-[#f43f5e]' : 'text-accent-ink'}`}>
              ECD {fmtBR(tel.ecdPpg, 2)} ppg
            </span>
            <button
              type="button"
              onClick={() => setTelaCheia((v) => !v)}
              aria-label={telaCheia ? 'Sair da tela cheia' : 'Expandir simulador 3D em tela cheia'}
              className="grid size-7 place-items-center rounded-lg border border-line bg-sunken text-ink transition active:scale-95"
            >
              {telaCheia ? <Shrink size={14} /> : <Expand size={14} />}
            </button>
          </div>
        </div>
        <div className="flex h-2 gap-[2px]" role="meter" aria-label="Margem da janela operacional ECD" aria-valuenow={tel.safetyPct} aria-valuemin={0} aria-valuemax={100}>
          {Array.from({ length: TOTAL_TICKS }, (_, i) => {
            let cor = 'bg-line/70'
            if (i < litTicks) {
              if (tel.isAlarm || i >= 19) cor = 'bg-[#f43f5e]'
              else if (i >= 14) cor = 'bg-[#38bdf8]'
              else cor = 'bg-accent'
            }
            return <span key={i} className={`h-full flex-1 rounded-[1.5px] transition-colors ${cor}`} />
          })}
        </div>
        <div className="flex items-center justify-between font-mono text-[0.62rem] text-muted">
          <span>Poros 10,6</span>
          <span>Margem {tel.safetyPct}%</span>
          <span>Fratura 13,6 ppg</span>
        </div>
      </div>

      {/* Palco 3D Interativo (Teardown Estúdio Adaptável ao Tema) */}
      <div
        className={`relative w-full overflow-hidden rounded-2xl border border-line ${
          telaCheia ? 'min-h-[300px] flex-1' : 'h-[340px]'
        }`}
        style={{
          background:
            tema === 'escuro'
              ? 'radial-gradient(circle at 50% 45%, #202229 0%, #141519 58%, #0c0c0e 100%)'
              : 'radial-gradient(circle at 50% 45%, #faf7f2 0%, #efeae0 58%, #e4ddd0 100%)',
        }}
      >
        {/* Retícula arquitetônica SVG de prumo 0,0° */}
        <svg viewBox="0 0 400 340" preserveAspectRatio="xMidYMid slice" aria-hidden className="pointer-events-none absolute inset-0 size-full">
          <defs>
            <pattern id="poco-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke={tema === 'escuro' ? '#ffffff' : '#111113'}
                strokeOpacity={tema === 'escuro' ? '0.045' : '0.055'}
                strokeWidth="0.6"
              />
            </pattern>
          </defs>
          <rect width="400" height="340" fill="url(#poco-grid)" />
          <circle
            cx="200"
            cy="170"
            r="105"
            fill="none"
            stroke={tema === 'escuro' ? '#ffffff' : '#111113'}
            strokeOpacity="0.09"
            strokeDasharray="3 5"
          />
          <line x1="200" y1="16" x2="200" y2="324" stroke="#ff5500" strokeOpacity="0.28" strokeDasharray="6 5" strokeWidth="1" />
          {[56, 114, 170, 226, 284].map((y) => (
            <line key={y} x1="195" y1={y} x2="205" y2={y} stroke="#ff5500" strokeOpacity="0.45" strokeWidth="1" />
          ))}
        </svg>

        {/* Container que hospeda o canvas WebGL persistente */}
        <div ref={hostRef} className="relative z-[2] size-full" />

        {/* Camada de rótulos 3D projetados */}
        {showLabels && cenaEstado.rotulos.length > 0 && (
          <div className="pointer-events-none absolute inset-0 z-[4] overflow-hidden">
            <svg className="absolute inset-0 size-full">
              {cenaEstado.rotulos.map((r: RotuloProjetado) => {
                const elbowX = r.sx + (r.lx > r.sx ? 14 : -14)
                return (
                  <g key={r.id}>
                    <polyline
                      fill="none"
                      stroke={tema === 'escuro' ? 'rgba(241,237,230,0.42)' : 'rgba(17,17,19,0.36)'}
                      strokeWidth="1"
                      points={`${r.sx},${r.sy} ${elbowX},${r.ly} ${r.lx},${r.ly}`}
                    />
                    <circle cx={r.sx} cy={r.sy} r="2.6" fill="#ff5500" />
                  </g>
                )
              })}
            </svg>
            {cenaEstado.rotulos.map((r: RotuloProjetado) => (
              <div
                key={r.id}
                style={{ left: `${r.lx}px`, top: `${r.ly}px` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded border border-line border-l-[3px] border-l-accent bg-surface/90 px-1.5 py-0.5 font-mono shadow-sm backdrop-blur-md"
              >
                <span className="block text-[0.58rem] font-bold leading-tight tracking-wider text-ink">{r.titulo}</span>
                <span className="block text-[0.52rem] leading-tight text-muted">{r.sub}</span>
              </div>
            ))}
          </div>
        )}

        {/* Ações rápidas flutuantes no canto superior direito */}
        <div className="absolute top-2.5 right-2.5 z-[6] flex gap-1.5">
          <button
            type="button"
            onClick={() => {
              const alvo = explodeSlider > 10 ? 0 : 100
              setExplodeSlider(alvo)
              ctrlRef.current?.setExplodido(alvo / 100)
            }}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[0.65rem] font-semibold backdrop-blur-md transition active:scale-95 ${
              explodeSlider > 10
                ? 'border-accent bg-accent text-on-accent'
                : 'border-line bg-surface/85 text-ink'
            }`}
          >
            <Layers size={11} />
            Explodir
          </button>
          <button
            type="button"
            onClick={() => {
              const alvo = cutSlider > 10 ? 0 : 100
              setCutSlider(alvo)
              ctrlRef.current?.setCorte(alvo / 100)
            }}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[0.65rem] font-semibold backdrop-blur-md transition active:scale-95 ${
              cutSlider > 10
                ? 'border-ink bg-ink text-bg'
                : 'border-line bg-surface/85 text-ink'
            }`}
          >
            <Scissors size={11} />
            Corte
          </button>
        </div>

        {/* Carimbo inferior esquerdo do modo ativo */}
        <div className="pointer-events-none absolute bottom-2 left-2 z-[5] max-w-[70%] rounded-lg border border-line/70 bg-surface/85 px-2 py-1 backdrop-blur-md">
          <p className="font-mono text-[0.64rem] font-bold leading-tight tracking-wide text-accent-ink">{cenaEstado.tituloModo}</p>
          <p className="truncate font-mono text-[0.55rem] text-muted">{cenaEstado.subModo}</p>
        </div>

        {/* Estados de carregamento ou fallback sem WebGL */}
        {carregando && (
          <div className="absolute inset-0 z-[8] grid place-items-center bg-bg/75 backdrop-blur-sm">
            <span className="font-mono text-[0.75rem] text-muted">Inicializando cena 3D offshore…</span>
          </div>
        )}
        {erroWebGL && (
          <div className="absolute inset-0 z-[8] grid place-items-center bg-surface/95 p-5 text-center">
            <p className="font-mono text-[0.78rem] text-muted">
              Visualização 3D indisponível neste dispositivo. Os cálculos hidráulicos e gráficos ao vivo continuam ativos abaixo.
            </p>
          </div>
        )}
      </div>

      {/* Barra de Tour Guiado (scrubber + play/pause + 6 marcos) */}
      <div className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface px-3 py-2">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => ctrlRef.current?.setTourAtivo(!cenaEstado.tourAtivo)}
            aria-label={cenaEstado.tourAtivo ? 'Pausar tour guiado' : 'Iniciar tour guiado'}
            className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-on-accent transition active:scale-95"
          >
            {cenaEstado.tourAtivo ? <Pause size={14} /> : <Play size={14} className="ml-0.5" />}
          </button>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex items-baseline justify-between gap-2 font-mono text-[0.65rem]">
              <span className="truncate font-semibold text-ink">{cenaEstado.legendaTour}</span>
              <span className="tabular shrink-0 text-muted">
                {fmtMMSS(cenaEstado.tourTempo)} / {fmtMMSS(cenaEstado.tourDuracao)}
              </span>
            </div>
            <div className="relative flex h-5 items-center">
              <div className="pointer-events-none absolute inset-x-0 h-1 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-accent" style={{ width: `${tourPct}%` }} />
              </div>
              <input
                type="range"
                aria-label="Linha do tempo do tour guiado"
                min={0}
                max={cenaEstado.tourDuracao}
                step={0.1}
                value={cenaEstado.tourTempo}
                onChange={(e) => ctrlRef.current?.setTourTempo(Number(e.target.value))}
                className="slider-limpo relative z-[1] !h-5"
              />
            </div>
          </div>
        </div>
        <div className="flex gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          {BEATS_LABELS.map((rotulo, i) => (
            <button
              key={rotulo}
              type="button"
              onClick={() => ctrlRef.current?.irParaBeat(i)}
              className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[0.62rem] font-semibold transition ${
                cenaEstado.beatIdx === i ? 'bg-accent/15 text-accent-ink' : 'text-muted hover:text-ink'
              }`}
            >
              0{i + 1} {rotulo}
            </button>
          ))}
        </div>
      </div>

      {/* Seletor horizontal de câmeras / subconjuntos */}
      <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]" role="group" aria-label="Câmeras dos subconjuntos">
        {VISTAS.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => ctrlRef.current?.irParaVista(v.id)}
            className={`shrink-0 rounded-lg border px-2.5 py-1.5 font-mono text-[0.7rem] font-semibold transition active:scale-95 ${
              cenaEstado.vista === v.id
                ? 'border-accent bg-accent text-on-accent'
                : 'border-line bg-surface text-ink'
            }`}
          >
            {v.rotulo}
          </button>
        ))}
      </div>

      {/* Sliders contínuos de Explodida e Corte + Toggles rápidos */}
      {!telaCheia && (
        <div className="flex flex-col gap-2.5 rounded-xl border border-line bg-surface p-3">
          <div className="grid grid-cols-2 gap-3">
            <SliderCompacto
              id="sim-explode"
              rotulo="Vista explodida"
              valorTexto={`${explodeSlider}%`}
              valor={explodeSlider}
              min={0}
              max={100}
              step={1}
              onChange={(v) => {
                setExplodeSlider(v)
                ctrlRef.current?.setExplodido(v / 100)
              }}
            />
            <SliderCompacto
              id="sim-cut"
              rotulo="Corte 180°"
              valorTexto={`${cutSlider}%`}
              valor={cutSlider}
              min={0}
              max={100}
              step={1}
              onChange={(v) => {
                setCutSlider(v)
                ctrlRef.current?.setCorte(v / 100)
              }}
            />
          </div>
          <div className="grid grid-cols-4 gap-1.5 border-t border-line pt-2.5">
            {[
              {
                ativo: showFlow,
                rotulo: 'Lama',
                icone: Waves,
                click: () => {
                  const n = !showFlow
                  setShowFlow(n)
                  ctrlRef.current?.setFluxo(n)
                },
              },
              {
                ativo: showGeology,
                rotulo: 'Estratos',
                icone: Layers,
                click: () => {
                  const n = !showGeology
                  setShowGeology(n)
                  ctrlRef.current?.setGeologia(n)
                },
              },
              {
                ativo: showLabels,
                rotulo: 'Rótulos',
                icone: Tag,
                click: () => {
                  const n = !showLabels
                  setShowLabels(n)
                  ctrlRef.current?.setRotulos(n)
                },
              },
              {
                ativo: turntable,
                rotulo: 'Girar',
                icone: RotateCw,
                click: () => {
                  const n = !turntable
                  setTurntable(n)
                  ctrlRef.current?.setRotacao(n)
                },
              },
            ].map((item) => {
              const Icone = item.icone
              return (
                <button
                  key={item.rotulo}
                  type="button"
                  onClick={item.click}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 font-mono text-[0.68rem] font-semibold transition active:scale-95 ${
                    item.ativo ? 'border-ink bg-ink text-bg' : 'border-line bg-sunken text-muted'
                  }`}
                >
                  <Icone size={12} />
                  {item.rotulo}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="flex flex-col gap-3.5">
      {telaCheia ? createPortal(palco, document.body) : palco}

      {/* Abas de Telemetria e Controles Físicos (otimizado para coluna mobile 440px) */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-sunken p-1" role="tablist" aria-label="Painéis do simulador">
        {(
          [
            { id: 'hidraulica', rotulo: 'Hidráulica' },
            { id: 'perfuracao', rotulo: 'Perfuração' },
            { id: 'revestimentos', rotulo: 'Revestimentos' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={aba === t.id}
            onClick={() => setAba(t.id)}
            className={`rounded-lg py-2 font-mono text-[0.72rem] font-semibold transition ${
              aba === t.id ? 'bg-surface text-ink shadow-xs' : 'text-muted'
            }`}
          >
            {t.rotulo}
          </button>
        ))}
      </div>

      {/* ABA 1 — HIDRÁULICA, VOLUMES & JANELA GEOMECÂNICA */}
      {aba === 'hidraulica' && (
        <div className="flex flex-col gap-3.5 rounded-2xl border border-line bg-surface p-3.5">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-line/70 bg-sunken/70 px-2.5 py-2">
              <span className="block font-mono text-[0.64rem] uppercase tracking-wider text-muted">Volume anular</span>
              <span className="tabular font-mono text-[1rem] font-bold text-ink">
                {fmtInt(tel.volAnularBbl)} <span className="text-[0.7rem] font-normal text-muted">bbl</span>
              </span>
              <span className="block font-mono text-[0.64rem] text-muted">{fmtBR(tel.volAnularM3, 1)} m³</span>
            </div>
            <div className="rounded-xl border border-line/70 bg-sunken/70 px-2.5 py-2">
              <span className="block font-mono text-[0.64rem] uppercase tracking-wider text-muted">Bottoms-up</span>
              <span className="tabular font-mono text-[1rem] font-bold text-accent-ink">
                {fmtBR(tel.bottomsUpMin, 1)} <span className="text-[0.7rem] font-normal text-muted">min</span>
              </span>
              <span className="block font-mono text-[0.64rem] text-muted">V. anular {fmtBR(tel.velAnularMMin, 1)} m/min</span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 text-center font-mono">
            {[
              { lbl: 'BHP psi', val: fmtInt(tel.bhpPsi), destaque: false },
              { lbl: 'SPP psi', val: fmtInt(tel.sppPsi), destaque: false },
              { lbl: 'HSI', val: fmtBR(tel.hsi, 2), destaque: true },
              { lbl: 'BHCT °C', val: fmtBR(tel.bhctC, 1), destaque: false },
            ].map((c) => (
              <div key={c.lbl} className="rounded-lg border border-line/70 bg-sunken/60 px-1.5 py-1.5">
                <span className="block text-[0.58rem] text-muted">{c.lbl}</span>
                <span className={`tabular block text-[0.78rem] font-bold ${c.destaque ? 'text-accent-ink' : 'text-ink'}`}>{c.val}</span>
              </div>
            ))}
          </div>

          <GraficoGeomecanico tel={tel} mw={entradas.mw} />

          {/* Seletor de Fase / Diâmetro da Broca */}
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1 font-mono text-[0.7rem] text-muted">Diâmetro da fase (broca · tubo 5&quot;)</legend>
            <div className="grid grid-cols-3 gap-1.5" role="radiogroup">
              {FASES_BROCA.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={entradas.dPocoIn === f.d}
                  onClick={() => setEntradas((prev) => ({ ...prev, dPocoIn: f.d }))}
                  className={`flex flex-col items-center rounded-lg border px-2 py-1.5 font-mono transition active:scale-95 ${
                    entradas.dPocoIn === f.d ? 'border-accent bg-accent text-on-accent' : 'border-line bg-sunken text-ink'
                  }`}
                >
                  <span className="text-[0.8rem] font-bold leading-tight">{f.rotulo}</span>
                  <span className={`text-[0.58rem] leading-tight ${entradas.dPocoIn === f.d ? 'opacity-80' : 'text-muted'}`}>{f.desc}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-col gap-2">
            <SliderCompacto
              id="sim-gpm"
              rotulo="Vazão da bomba (GPM)"
              valorTexto={`${entradas.gpm} gpm`}
              valor={entradas.gpm}
              min={300}
              max={1200}
              step={10}
              onChange={(gpm) => setEntradas((prev) => ({ ...prev, gpm }))}
            />
            <SliderCompacto
              id="sim-mw"
              rotulo="Peso da lama MW (ppg)"
              valorTexto={`${fmtBR(entradas.mw, 1)} ppg`}
              valor={entradas.mw}
              min={9.5}
              max={13.5}
              step={0.1}
              onChange={(mw) => setEntradas((prev) => ({ ...prev, mw }))}
            />
            <SliderCompacto
              id="sim-tvd"
              rotulo="Profundidade vertical (TVD)"
              valorTexto={`${fmtInt(entradas.tvdM)} m`}
              valor={entradas.tvdM}
              min={2500}
              max={5200}
              step={50}
              onChange={(tvdM) => setEntradas((prev) => ({ ...prev, tvdM }))}
            />
          </div>
        </div>
      )}

      {/* ABA 2 — DINÂMICA DE PERFURAÇÃO & OSCILÓGRAFO */}
      {aba === 'perfuracao' && (
        <div className="flex flex-col gap-3.5 rounded-2xl border border-line bg-surface p-3.5">
          <div className="grid grid-cols-3 gap-2 text-center font-mono">
            <div className="rounded-xl border border-line/70 bg-sunken/70 p-2">
              <span className="block text-[0.6rem] uppercase text-muted">ROP live</span>
              <span className="tabular block text-[1rem] font-bold text-accent-ink">{fmtBR(tel.ropMH, 1)}</span>
              <span className="text-[0.62rem] text-muted">m/h</span>
            </div>
            <div className="rounded-xl border border-line/70 bg-sunken/70 p-2">
              <span className="block text-[0.6rem] uppercase text-muted">Torque</span>
              <span className="tabular block text-[1rem] font-bold text-ink">{fmtBR(tel.torqueKNm, 1)}</span>
              <span className="text-[0.62rem] text-muted">kN·m</span>
            </div>
            <div className="rounded-xl border border-line/70 bg-sunken/70 p-2">
              <span className="block text-[0.6rem] uppercase text-muted">MSE broca</span>
              <span className="tabular block text-[1rem] font-bold text-ink">{Math.round(tel.mseMpa)}</span>
              <span className="text-[0.62rem] text-muted">MPa</span>
            </div>
          </div>

          <Oscilograma histTrq={osc.trq} histVib={osc.vib} />

          <div className="flex flex-col gap-2">
            <SliderCompacto
              id="sim-rpm"
              rotulo="Rotação da coluna (RPM)"
              valorTexto={`${entradas.rpm} rpm`}
              valor={entradas.rpm}
              min={0}
              max={220}
              step={1}
              onChange={(rpm) => setEntradas((prev) => ({ ...prev, rpm }))}
            />
            <SliderCompacto
              id="sim-wob"
              rotulo="Peso sobre a broca (WOB)"
              valorTexto={`${fmtBR(entradas.wob, 1)} klbf`}
              valor={entradas.wob}
              min={5}
              max={45}
              step={0.5}
              onChange={(wob) => setEntradas((prev) => ({ ...prev, wob }))}
            />
          </div>
        </div>
      )}

      {/* ABA 3 — INTEGRIDADE TELESCÓPICA & VERTICALIDADE */}
      {aba === 'revestimentos' && (
        <div className="flex flex-col gap-3.5 rounded-2xl border border-line bg-surface p-3.5">
          <div className="flex items-center gap-3.5">
            <svg viewBox="0 0 86 86" className="size-[78px] shrink-0" role="img" aria-label="Alvo de verticalidade 0,04 graus">
              <circle cx="43" cy="43" r="39" fill="var(--sunken)" stroke="var(--line)" strokeWidth="1" />
              <circle cx="43" cy="43" r="26" fill="none" stroke="var(--line)" strokeDasharray="2 2" strokeWidth="0.9" />
              <circle cx="43" cy="43" r="13" fill="none" stroke="var(--accent)" strokeOpacity="0.45" strokeWidth="1" />
              <line x1="43" y1="4" x2="43" y2="82" stroke="var(--line)" strokeWidth="0.8" />
              <line x1="4" y1="43" x2="82" y2="43" stroke="var(--line)" strokeWidth="0.8" />
              <text x="43" y="12" textAnchor="middle" fontSize="6.5" fill="var(--muted)" fontFamily="var(--font-mono)" fontWeight="700">N</text>
              <circle cx="44.2" cy="42.1" r="6" fill="var(--accent)" fillOpacity="0.22" />
              <circle cx="44.2" cy="42.1" r="2.8" fill="var(--accent)" />
            </svg>
            <div className="grid flex-1 grid-cols-2 gap-1.5 font-mono">
              {[
                { l: 'Inclinação', v: '0,04°', hi: true },
                { l: 'LDA', v: '2.100 m', hi: false },
                { l: 'TVD = MD', v: `${fmtInt(entradas.tvdM)} m`, hi: false },
                { l: 'BHST / BHCT', v: `138 / ${fmtBR(tel.bhctC, 0)}°C`, hi: true },
              ].map((k) => (
                <div key={k.l} className="rounded-lg border border-line/70 bg-sunken/70 px-2 py-1.5">
                  <span className="block text-[0.58rem] uppercase text-muted">{k.l}</span>
                  <span className={`tabular block text-[0.76rem] font-bold ${k.hi ? 'text-accent-ink' : 'text-ink'}`}>{k.v}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 border-t border-line pt-3">
            <p className="font-mono text-[0.66rem] text-muted">Toque em um revestimento para focar na cena 3D:</p>
            {REVESTIMENTOS.map((rev) => (
              <button
                key={rev.nome}
                type="button"
                onClick={() => ctrlRef.current?.irParaVista(rev.vista)}
                className="grid grid-cols-[106px_1fr_62px] items-center gap-2 rounded-lg border border-line/60 bg-sunken/60 px-2.5 py-2 text-left font-mono transition hover:border-accent/60 active:scale-[0.99]"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[0.72rem] font-bold text-ink">{rev.nome}</span>
                  <span className="block text-[0.6rem] text-muted">{rev.trecho}</span>
                </span>
                <span className="block h-1.5 overflow-hidden rounded-full bg-line/70">
                  <span className="block h-full rounded-full bg-gradient-to-r from-accent to-[#38bdf8]" style={{ width: `${rev.pct}%` }} />
                </span>
                <span className="text-right text-[0.65rem] font-bold text-good">{rev.status}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <p className="font-mono text-[0.68rem] leading-relaxed text-muted">
        Núcleo determinístico (API): Cap. anular = (D² − d²) / 1029,4 bbl/ft · Ph = 0,052 × MW × TVD · ECD = MW + ΔP_an / (0,052 × TVD). Arraste para orbitar o modelo 3D.
      </p>
    </div>
  )
}
