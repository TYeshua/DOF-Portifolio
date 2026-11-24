import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Expand, Layers, Pause, Play, RotateCw, Shrink, Sparkles, Tag } from 'lucide-react'
import {
  ADOUE_CONFIG,
  AMOSTRAS_LAB,
  calcularMetricasAdoue,
  limitesBlocoFt,
  PERFIL_ADOUE,
  SENSIBILIDADE_EPSILON,
  TABELA_1_ARTIGO,
  type AlvoAdoue,
  type ClasseSuporte,
  type ParametrosAdoue,
} from '../lib/dadosAdoue1H'
import type { ControladorAdoue, EstadoCenaAdoue, RotuloAdoue, VistaAdoue } from '../lib/cenaAdoue1H'
import { useTema } from '../lib/tema'

type AbaAdoue = 'cv' | 'perfil' | 'tabela'

const PARAMS_INICIAIS: ParametrosAdoue = {
  alvo: 'cot_re',
  faixaExclusaoFt: 10,
  deslocamentoFt: 0,
  usarXrf: true,
  blocoAtivo: 4, // Bloco 4 cobre o intervalo rico principal do Cline (7.280–7.330 ft)
}

const VISTAS: Array<{ id: VistaAdoue; rotulo: string }> = [
  { id: 'fontes', rotulo: 'Fontes' },
  { id: 'fusao', rotulo: 'Fusão ±0,5ft' },
  { id: 'blocos', rotulo: 'Blocos CV' },
  { id: 'sintetico', rotulo: 'Sintético' },
  { id: 'payzone', rotulo: 'Pico Cline' },
  { id: 'geral', rotulo: 'Geral' },
]

const BEATS_LABELS = ['Fontes', 'Fusão', 'Blocos CV', 'Sintético', 'Explodida']
const ALVOS: Array<{ id: AlvoAdoue; rotulo: string }> = [
  { id: 'cot_re', rotulo: 'COT Rock-Eval' },
  { id: 'cot_denso', rotulo: 'COT denso' },
  { id: 's2', rotulo: 'S2 pirólise' },
]
const EPS_OPCOES = [3, 5, 10, 15] as const

const fmtBR = (v: number, casas = 2) => v.toFixed(casas).replace('.', ',')
const fmtMMSS = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s) % 60).padStart(2, '0')}`

function SliderAdoue(props: {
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

function GraficoSensibilidade({ epsAtivo, alvo }: { epsAtivo: number; alvo: AlvoAdoue }) {
  const mapX = (eps: number) => 28 + ((eps - 3) / 12) * 212
  const mapY = (r2: number) => 78 - ((r2 - 0.5) / 0.4) * 66

  const ptsDenso = SENSIBILIDADE_EPSILON.map((d) => `${mapX(d.eps).toFixed(1)},${mapY(d.r2Denso).toFixed(1)}`).join(' ')
  const ptsRe = SENSIBILIDADE_EPSILON.map((d) => `${mapX(d.eps).toFixed(1)},${mapY(d.r2Re).toFixed(1)}`).join(' ')
  const ptsS2 = SENSIBILIDADE_EPSILON.map((d) => `${mapX(d.eps).toFixed(1)},${mapY(d.r2S2).toFixed(1)}`).join(' ')

  return (
    <div className="rounded-xl border border-line bg-sunken/80 p-2.5">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5 font-mono text-[0.63rem] text-muted">
        <span className="font-semibold text-ink">R² OOF vs. Faixa de exclusão ε (Fig. 1A)</span>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-[2.5px] w-2 bg-[#10b981]" />
            RE
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-[2.5px] w-2 bg-[#f43f5e]" />
            S2
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-[2.5px] w-2 bg-[#38bdf8]" />
            Denso
          </span>
        </div>
      </div>
      <svg viewBox="0 0 256 92" className="h-[96px] w-full" role="img" aria-label="Sensibilidade do R² OOF à faixa de exclusão entre 3 e 15 pés">
        <g stroke="var(--line)" strokeWidth="0.7" opacity="0.8">
          {[12, 34, 56, 78].map((y) => (
            <line key={y} x1="28" y1={y} x2="242" y2={y} />
          ))}
          {EPS_OPCOES.map((e) => (
            <line key={e} x1={mapX(e)} y1="10" x2={mapX(e)} y2="78" strokeDasharray={e === 10 ? '3 2' : undefined} />
          ))}
        </g>
        {/* Linha da faixa ativa */}
        <line x1={mapX(epsAtivo)} y1="8" x2={mapX(epsAtivo)} y2="78" stroke="var(--accent)" strokeWidth="1.4" strokeDasharray="3 2" />
        <polyline points={ptsRe} fill="none" stroke="#10b981" strokeWidth={alvo === 'cot_re' ? '2.4' : '1.4'} opacity={alvo === 'cot_re' ? 1 : 0.6} />
        <polyline points={ptsS2} fill="none" stroke="#f43f5e" strokeWidth={alvo === 's2' ? '2.4' : '1.4'} opacity={alvo === 's2' ? 1 : 0.6} />
        <polyline points={ptsDenso} fill="none" stroke="#38bdf8" strokeWidth={alvo === 'cot_denso' ? '2.4' : '1.4'} opacity={alvo === 'cot_denso' ? 1 : 0.6} />
        {SENSIBILIDADE_EPSILON.map((d) => {
          const val = alvo === 'cot_re' ? d.r2Re : alvo === 's2' ? d.r2S2 : d.r2Denso
          const cor = alvo === 'cot_re' ? '#10b981' : alvo === 's2' ? '#f43f5e' : '#38bdf8'
          return <circle key={d.eps} cx={mapX(d.eps)} cy={mapY(val)} r={d.eps === epsAtivo ? 3.5 : 2.2} fill={cor} stroke="var(--surface)" strokeWidth="1" />
        })}
        <g fontFamily="var(--font-mono)" fontSize="6.5" fill="var(--muted)">
          <text x="24" y="14" textAnchor="end">0,9</text>
          <text x="24" y="36" textAnchor="end">0,77</text>
          <text x="24" y="58" textAnchor="end">0,63</text>
          <text x="24" y="80" textAnchor="end">0,5</text>
          {EPS_OPCOES.map((e) => (
            <text key={e} x={mapX(e)} y="89" textAnchor="middle" fill={e === epsAtivo ? 'var(--accent-ink)' : 'var(--muted)'} fontWeight={e === epsAtivo ? '700' : '400'}>
              {e} ft
            </text>
          ))}
        </g>
      </svg>
    </div>
  )
}

function PerfilSintetico2D({
  alvo,
  cursorFt,
  aoClicarFt,
}: {
  alvo: AlvoAdoue
  cursorFt: number
  aoClicarFt: (ft: number) => void
}) {
  const isS2 = alvo === 's2'
  const yOf = (ft: number) => 12 + ((ft - ADOUE_CONFIG.TOP_FT) / (ADOUE_CONFIG.BOT_FT - ADOUE_CONFIG.TOP_FT)) * 188

  const { grPts, resPts, p50Pts, bandPoly } = useMemo(() => {
    const gr = PERFIL_ADOUE.map((lv) => `${(32 + ((lv.grApi - 25) / 195) * 44).toFixed(1)},${yOf(lv.ft).toFixed(1)}`).join(' ')
    const res = PERFIL_ADOUE.map((lv) => `${(84 + ((lv.logRes - 1) / 2.2) * 44).toFixed(1)},${yOf(lv.ft).toFixed(1)}`).join(' ')
    const maxV = isS2 ? 27 : 10
    const xSyn = (v: number) => 136 + (Math.min(maxV, v) / maxV) * 94
    const p50 = PERFIL_ADOUE.map((lv) => `${xSyn(isS2 ? lv.s2P50 : lv.cotP50).toFixed(1)},${yOf(lv.ft).toFixed(1)}`).join(' ')
    const p10 = PERFIL_ADOUE.map((lv) => `${xSyn(isS2 ? lv.s2P10 : lv.cotP10).toFixed(1)},${yOf(lv.ft).toFixed(1)}`)
    const p90 = PERFIL_ADOUE.map((lv) => `${xSyn(isS2 ? lv.s2P90 : lv.cotP90).toFixed(1)},${yOf(lv.ft).toFixed(1)}`).reverse()
    return { grPts: gr, resPts: res, p50Pts: p50, bandPoly: [...p10, ...p90].join(' ') }
  }, [isS2])

  const corSup: Record<ClasseSuporte, string> = {
    alto: '#10b981',
    moderado: '#eab308',
    baixo: '#ff5500',
    fora: '#f43f5e',
  }

  const maxV = isS2 ? 27 : 10
  const xSyn = (v: number) => 136 + (Math.min(maxV, v) / maxV) * 94
  const labPts = isS2 ? AMOSTRAS_LAB.filter((a) => a.tipo === 'rockeval') : AMOSTRAS_LAB

  return (
    <div className="flex flex-col gap-2">
      <div className="rounded-xl border border-line bg-sunken/80 p-2">
        <div className="mb-1 flex items-center justify-between font-mono text-[0.62rem] text-muted">
          <span>GR (API)</span>
          <span>Res. (Ω·m)</span>
          <span className="font-semibold text-accent-ink">{isS2 ? 'S2 P50 (mg HC/g)' : 'COT P50 (%)'} + P10–P90</span>
          <span>Sup.</span>
        </div>
        <svg
          viewBox="0 0 256 208"
          className="h-[220px] w-full cursor-crosshair"
          role="img"
          aria-label="Perfis sintéticos contínuos do poço Adoue 1H com dispersão P10-P90 e suporte"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            const norm = Math.max(0, Math.min(1, ((e.clientY - rect.top) / rect.height - 12 / 208) / (188 / 208)))
            aoClicarFt(Math.round(ADOUE_CONFIG.TOP_FT + norm * (ADOUE_CONFIG.BOT_FT - ADOUE_CONFIG.TOP_FT)))
          }}
        >
          {/* Fundos dos trilhos */}
          <rect x="30" y="12" width="48" height="188" fill="var(--surface)" fillOpacity="0.45" stroke="var(--line)" strokeWidth="0.6" />
          <rect x="82" y="12" width="48" height="188" fill="var(--surface)" fillOpacity="0.45" stroke="var(--line)" strokeWidth="0.6" />
          <rect x="134" y="12" width="98" height="188" fill="var(--surface)" fillOpacity="0.45" stroke="var(--line)" strokeWidth="0.6" />
          <rect x="236" y="12" width="12" height="188" fill="var(--surface)" fillOpacity="0.45" stroke="var(--line)" strokeWidth="0.6" />

          {/* Linhas de profundidade */}
          {[7150, 7200, 7250, 7300, 7350, 7400].map((ft) => (
            <g key={ft}>
              <line x1="30" y1={yOf(ft)} x2="248" y2={yOf(ft)} stroke="var(--line)" strokeWidth="0.5" strokeDasharray="2 2" />
              <text x="27" y={yOf(ft) + 2} textAnchor="end" fontSize="6" fontFamily="var(--font-mono)" fill="var(--muted)">
                {ft}
              </text>
            </g>
          ))}

          {/* Curvas GR e Resistividade */}
          <polyline points={grPts} fill="none" stroke="#10b981" strokeWidth="1.05" />
          <polyline points={resPts} fill="none" stroke="#c97a38" strokeWidth="1.05" />

          {/* Envelope P10–P90 + P50 */}
          <polygon points={bandPoly} fill="#38bdf8" fillOpacity="0.28" />
          <polyline points={p50Pts} fill="none" stroke={isS2 ? '#f43f5e' : 'var(--accent)'} strokeWidth="1.5" />

          {/* Pontos laboratoriais reais */}
          {labPts.map((a, idx) => (
            <circle
              key={idx}
              cx={xSyn(isS2 ? a.s2 ?? 0 : a.cot)}
              cy={yOf(a.ft)}
              r={a.tipo === 'rockeval' ? 1.75 : 1.35}
              fill={a.tipo === 'rockeval' ? (isS2 ? '#f43f5e' : 'var(--ink)') : '#38bdf8'}
              fillOpacity="0.88"
            />
          ))}

          {/* Barra vertical de classe de suporte */}
          {PERFIL_ADOUE.map((lv, i) => (
            <rect
              key={i}
              x="237.5"
              y={yOf(lv.ft) - 0.8}
              width="9"
              height="1.8"
              fill={corSup[lv.suporte]}
            />
          ))}

          {/* Cursor horizontal sincronizado com a cena 3D */}
          <line x1="30" y1={yOf(cursorFt)} x2="248" y2={yOf(cursorFt)} stroke="var(--accent)" strokeWidth="1.2" strokeDasharray="3 2" />
        </svg>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1.5 font-mono text-[0.62rem] text-muted">
        <span>Toque no perfil para focar na cena 3D · Cursor: <strong className="text-accent-ink">{cursorFt} ft</strong></span>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1"><span className="size-2 rounded-xs bg-[#10b981]" />Alto</span>
          <span className="inline-flex items-center gap-1"><span className="size-2 rounded-xs bg-[#eab308]" />Mod.</span>
          <span className="inline-flex items-center gap-1"><span className="size-2 rounded-xs bg-[#ff5500]" />Baixo</span>
          <span className="inline-flex items-center gap-1"><span className="size-2 rounded-xs bg-[#f43f5e]" />Fora</span>
        </div>
      </div>
    </div>
  )
}

export function DemoAdoue() {
  const tema = useTema()
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasElRef = useRef<HTMLCanvasElement | null>(null)
  const ctrlRef = useRef<ControladorAdoue | null>(null)

  const [params, setParams] = useState<ParametrosAdoue>(PARAMS_INICIAIS)
  const [aba, setAba] = useState<AbaAdoue>('cv')
  const [telaCheia, setTelaCheia] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [erroWebGL, setErroWebGL] = useState(false)

  const [showLabels, setShowLabels] = useState(true)
  const [turntable, setTurntable] = useState(false)
  const [progSlider, setProgSlider] = useState(6)
  const [expSlider, setExpSlider] = useState(0)

  const [cenaEstado, setCenaEstado] = useState<EstadoCenaAdoue>(() => ({
    vista: 'fontes',
    tituloModo: 'FONTES SEPARADAS',
    subModo: '12 PERFIS GEOFÍSICOS × 30 ED-XRF + LAB',
    legendaTour: '01 Dados separados · perfis geofísicos × ED-XRF e testemunho',
    tourAtivo: true,
    tourTempo: 0,
    tourDuracao: 14,
    beatIdx: 0,
    progresso: 0.06,
    explode: 0,
    profundidadeCursorFt: 7312,
    metricas: calcularMetricasAdoue(PARAMS_INICIAIS),
    rotulos: [],
  }))

  useEffect(() => {
    let cancelado = false
    const host = hostRef.current
    if (!host) return

    const canvas = document.createElement('canvas')
    canvas.className = 'relative z-[2] block size-full cursor-grab touch-none active:cursor-grabbing'
    canvas.setAttribute('aria-label', 'Modelo 3D interativo da reconstrução geoquímica contínua do poço Adoue 1H')
    host.appendChild(canvas)
    canvasElRef.current = canvas

    import('../lib/cenaAdoue1H')
      .then(({ criarCenaAdoue1H }) => {
        if (cancelado || !canvasElRef.current) return
        try {
          const ctrl = criarCenaAdoue1H(canvasElRef.current, {
            parametrosIniciais: PARAMS_INICIAIS,
            temaInicial: tema,
            aoAtualizar: (st) => {
              setCenaEstado(st)
              setProgSlider(Math.round(st.progresso * 100))
              setExpSlider(Math.round(st.explode * 100))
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    ctrlRef.current?.setParametros(params)
    if (erroWebGL) {
      setCenaEstado((prev) => ({ ...prev, metricas: calcularMetricasAdoue(params) }))
    }
  }, [params, erroWebGL])

  useEffect(() => {
    ctrlRef.current?.setTema(tema)
  }, [tema])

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

  const met = cenaEstado.metricas
  const blk = limitesBlocoFt(params.blocoAtivo, params.deslocamentoFt)
  const tourPct = (cenaEstado.tourTempo / cenaEstado.tourDuracao) * 100

  const palco = (
    <div
      className={telaCheia ? 'fixed inset-0 z-[70] flex flex-col bg-bg p-3 text-ink sm:p-4' : 'flex flex-col gap-2.5'}
      style={
        telaCheia
          ? {
              paddingTop: 'max(12px, env(safe-area-inset-top, 0px))',
              paddingBottom: 'max(14px, env(safe-area-inset-bottom, 0px))',
            }
          : undefined
      }
    >
      {/* Barra superior compacta de métricas OOF ao vivo */}
      <div className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface px-3 py-2">
        <div className="flex items-center justify-between gap-2 font-mono text-[0.7rem]">
          <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold">
            <span aria-hidden className={`size-2 shrink-0 rounded-full ${params.usarXrf ? 'bg-good' : 'bg-warn'}`} />
            <span className="truncate text-ink">
              {params.usarXrf ? 'Perfis + ED-XRF (385 var.)' : 'Ablação · Só Perfis (12 curvas)'}
            </span>
          </span>
          <div className="flex items-center gap-2">
            <span className="tabular font-bold text-accent-ink">R² {fmtBR(met.r2, 2)}</span>
            <button
              type="button"
              onClick={() => setTelaCheia((v) => !v)}
              aria-label={telaCheia ? 'Sair da tela cheia' : 'Expandir reconstrução 3D em tela cheia'}
              className="grid size-7 place-items-center rounded-lg border border-line bg-sunken text-ink transition active:scale-95"
            >
              {telaCheia ? <Shrink size={14} /> : <Expand size={14} />}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1.5 font-mono text-[0.65rem]">
          <span className="rounded-md bg-sunken px-2 py-1 text-muted">
            MAE <strong className="tabular text-ink">{fmtBR(met.mae, 2)} {met.unidade}</strong>
          </span>
          <span className="rounded-md bg-sunken px-2 py-1 text-muted">
            RMSE <strong className="tabular text-ink">{fmtBR(met.rmse, 2)}</strong>
          </span>
          <span className="rounded-md bg-sunken px-2 py-1 text-muted">
            Buffer <strong className="tabular text-accent-ink">ε = {params.faixaExclusaoFt} ft</strong>
          </span>
        </div>
      </div>

      {/* Palco 3D Interativo (Teardown Adoue 1H) */}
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
        <svg viewBox="0 0 400 340" preserveAspectRatio="xMidYMid slice" aria-hidden className="pointer-events-none absolute inset-0 size-full">
          <defs>
            <pattern id="adoue-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke={tema === 'escuro' ? '#ffffff' : '#111113'}
                strokeOpacity={tema === 'escuro' ? '0.045' : '0.055'}
                strokeWidth="0.6"
              />
            </pattern>
          </defs>
          <rect width="400" height="340" fill="url(#adoue-grid)" />
          <line x1="200" y1="16" x2="200" y2="324" stroke="#ff5500" strokeOpacity="0.25" strokeDasharray="6 5" strokeWidth="1" />
          <circle cx="200" cy="170" r="108" fill="none" stroke={tema === 'escuro' ? '#ffffff' : '#111113'} strokeOpacity="0.08" strokeDasharray="3 5" />
        </svg>

        <div ref={hostRef} className="relative z-[2] size-full" />

        {/* Rótulos 3D projetados */}
        {showLabels && cenaEstado.rotulos.length > 0 && (
          <div className="pointer-events-none absolute inset-0 z-[4] overflow-hidden">
            <svg className="absolute inset-0 size-full">
              {cenaEstado.rotulos.map((r: RotuloAdoue) => {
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
            {cenaEstado.rotulos.map((r: RotuloAdoue) => (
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

        {/* Botões rápidos flutuantes */}
        <div className="absolute top-2.5 right-2.5 z-[6] flex gap-1.5">
          <button
            type="button"
            onClick={() => {
              const alvo = expSlider > 10 ? 0 : 95
              setExpSlider(alvo)
              ctrlRef.current?.setExplodido(alvo / 100)
            }}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[0.65rem] font-semibold backdrop-blur-md transition active:scale-95 ${
              expSlider > 10 ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface/85 text-ink'
            }`}
          >
            <Layers size={11} />
            Explodir
          </button>
          <button
            type="button"
            onClick={() => setParams((p) => ({ ...p, usarXrf: !p.usarXrf }))}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[0.65rem] font-semibold backdrop-blur-md transition active:scale-95 ${
              params.usarXrf ? 'border-ink bg-ink text-bg' : 'border-line bg-surface/85 text-muted'
            }`}
          >
            <Sparkles size={11} />
            {params.usarXrf ? '+ED-XRF' : 'Só perfis'}
          </button>
        </div>

        {/* Carimbo inferior esquerdo */}
        <div className="pointer-events-none absolute bottom-2 left-2 z-[5] max-w-[72%] rounded-lg border border-line/70 bg-surface/85 px-2 py-1 backdrop-blur-md">
          <p className="font-mono text-[0.64rem] font-bold leading-tight tracking-wide text-accent-ink">{cenaEstado.tituloModo}</p>
          <p className="truncate font-mono text-[0.55rem] text-muted">{cenaEstado.subModo}</p>
        </div>

        {carregando && (
          <div className="absolute inset-0 z-[8] grid place-items-center bg-bg/75 backdrop-blur-sm">
            <span className="font-mono text-[0.75rem] text-muted">Montando modelo 3D Adoue 1H…</span>
          </div>
        )}
        {erroWebGL && (
          <div className="absolute inset-0 z-[8] grid place-items-center bg-surface/95 p-5 text-center">
            <p className="font-mono text-[0.78rem] text-muted">
              Visualização 3D indisponível neste dispositivo. Os gráficos OOF, perfis 2D e tabela de resultados continuam ativos abaixo.
            </p>
          </div>
        )}
      </div>

      {/* Tour Guiado das 5 etapas do artigo */}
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
                aria-label="Linha do tempo da reconstrução 3D"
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

      {/* Câmeras rápidas */}
      <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]" role="group" aria-label="Câmeras do modelo Adoue 1H">
        {VISTAS.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => ctrlRef.current?.irParaVista(v.id)}
            className={`shrink-0 rounded-lg border px-2.5 py-1.5 font-mono text-[0.7rem] font-semibold transition active:scale-95 ${
              cenaEstado.vista === v.id ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface text-ink'
            }`}
          >
            {v.rotulo}
          </button>
        ))}
      </div>

      {/* Sliders contínuos de Fluxo e Vista Explodida */}
      {!telaCheia && (
        <div className="flex flex-col gap-2.5 rounded-xl border border-line bg-surface p-3">
          <div className="grid grid-cols-2 gap-3">
            <SliderAdoue
              id="adoue-prog"
              rotulo="Fluxo ML"
              valorTexto={`${progSlider}%`}
              valor={progSlider}
              min={0}
              max={100}
              step={1}
              onChange={(v) => {
                setProgSlider(v)
                ctrlRef.current?.setProgresso(v / 100)
              }}
            />
            <SliderAdoue
              id="adoue-exp"
              rotulo="Explodida"
              valorTexto={`${expSlider}%`}
              valor={expSlider}
              min={0}
              max={100}
              step={1}
              onChange={(v) => {
                setExpSlider(v)
                ctrlRef.current?.setExplodido(v / 100)
              }}
            />
          </div>
          <div className="grid grid-cols-3 gap-1.5 border-t border-line pt-2.5">
            {ALVOS.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setParams((prev) => ({ ...prev, alvo: a.id }))}
                className={`rounded-lg border py-1.5 font-mono text-[0.66rem] font-semibold transition active:scale-95 ${
                  params.alvo === a.id ? 'border-accent bg-accent text-on-accent' : 'border-line bg-sunken text-ink'
                }`}
              >
                {a.rotulo}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                const n = !showLabels
                setShowLabels(n)
                ctrlRef.current?.setRotulos(n)
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 font-mono text-[0.68rem] font-semibold transition active:scale-95 ${
                showLabels ? 'border-ink bg-ink text-bg' : 'border-line bg-sunken text-muted'
              }`}
            >
              <Tag size={12} />
              Rótulos 3D
            </button>
            <button
              type="button"
              onClick={() => {
                const n = !turntable
                setTurntable(n)
                ctrlRef.current?.setRotacao(n)
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 font-mono text-[0.68rem] font-semibold transition active:scale-95 ${
                turntable ? 'border-ink bg-ink text-bg' : 'border-line bg-sunken text-muted'
              }`}
            >
              <RotateCw size={12} />
              Girar cena
            </button>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="flex flex-col gap-3.5">
      {telaCheia ? createPortal(palco, document.body) : palco}

      {/* Abas científicas abaixo do palco 3D */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-sunken p-1" role="tablist" aria-label="Análises do artigo Adoue 1H">
        {(
          [
            { id: 'cv', rotulo: 'Blocos CV' },
            { id: 'perfil', rotulo: 'Perfil 2D' },
            { id: 'tabela', rotulo: 'Tabela 1' },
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

      {/* ABA 1 — VALIDAÇÃO ESPACIAL EM BLOCOS CONTÍGUOS & SENSIBILIDADE */}
      {aba === 'cv' && (
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3.5">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between font-mono text-[0.7rem]">
              <span className="text-muted">Bloco reservado para avaliação (OOF)</span>
              <span className="tabular font-semibold text-accent-ink">
                {Math.round(blk.topoFt)}–{Math.round(blk.baseFt)} ft
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {[1, 2, 3, 4, 5, 6].map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => {
                    setParams((p) => ({ ...p, blocoAtivo: b }))
                    ctrlRef.current?.setProgresso(0.72)
                    ctrlRef.current?.irParaVista('blocos')
                  }}
                  className={`rounded-lg border py-1.5 font-mono text-[0.72rem] font-bold transition active:scale-95 ${
                    params.blocoAtivo === b ? 'border-accent bg-accent text-on-accent' : 'border-line bg-sunken text-ink'
                  }`}
                >
                  B{b}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-[0.7rem] text-muted">Faixa de exclusão simétrica ε (autocorrelação h_c ≈ 10 ft)</span>
            <div className="grid grid-cols-4 gap-1.5">
              {EPS_OPCOES.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => {
                    setParams((p) => ({ ...p, faixaExclusaoFt: e }))
                    ctrlRef.current?.setProgresso(0.72)
                  }}
                  className={`rounded-lg border py-1.5 font-mono text-[0.72rem] font-semibold transition active:scale-95 ${
                    params.faixaExclusaoFt === e ? 'border-accent bg-accent text-on-accent' : 'border-line bg-sunken text-ink'
                  }`}
                >
                  {e} ft{e === 10 ? ' ★' : ''}
                </button>
              ))}
            </div>
          </div>

          <SliderAdoue
            id="adoue-shift"
            rotulo="Deslocamento dos limites dos blocos"
            valorTexto={`${params.deslocamentoFt > 0 ? '+' : ''}${params.deslocamentoFt} ft`}
            valor={params.deslocamentoFt}
            min={-10}
            max={10}
            step={5}
            onChange={(deslocamentoFt) => setParams((p) => ({ ...p, deslocamentoFt }))}
          />

          <GraficoSensibilidade epsAtivo={params.faixaExclusaoFt} alvo={params.alvo} />
        </div>
      )}

      {/* ABA 2 — PERFIL SINTÉTICO MULTI-TRILHO 2D (FIGURA 2 DO ARTIGO) */}
      {aba === 'perfil' && (
        <div className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface p-3.5">
          <PerfilSintetico2D
            alvo={params.alvo}
            cursorFt={cenaEstado.profundidadeCursorFt}
            aoClicarFt={(ft) => ctrlRef.current?.focarProfundidade(ft)}
          />
        </div>
      )}

      {/* ABA 3 — TABELA 1 & ACHADOS CIENTÍFICOS */}
      {aba === 'tabela' && (
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3.5 font-mono">
          <p className="text-[0.7rem] font-semibold text-ink">Tabela 1 · Desempenho OOF (6 blocos · ε = 10 ft)</p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[0.7rem]">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="py-1.5 pr-2 font-medium">Parâmetro</th>
                  <th className="py-1.5 pr-2 font-medium">n</th>
                  <th className="py-1.5 pr-2 font-medium">R²</th>
                  <th className="py-1.5 pr-2 font-medium">MAE</th>
                  <th className="py-1.5 font-medium">RMSE</th>
                </tr>
              </thead>
              <tbody>
                {TABELA_1_ARTIGO.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => setParams((p) => ({ ...p, alvo: row.id }))}
                    className={`cursor-pointer border-b border-line/60 transition ${
                      params.alvo === row.id ? 'bg-accent/10 text-ink' : 'text-muted'
                    }`}
                  >
                    <td className="py-2 pr-2 font-semibold text-ink">{row.nome}</td>
                    <td className="tabular py-2 pr-2">{row.n}</td>
                    <td className="tabular py-2 pr-2 font-bold text-accent-ink">{row.r2}</td>
                    <td className="tabular py-2 pr-2">{row.mae}</td>
                    <td className="tabular py-2">{row.rmse}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="rounded-xl border border-line bg-sunken/80 p-2.5 text-[0.68rem] leading-relaxed text-muted">
            <p className="mb-1 font-semibold text-ink">Conclusões-chave do artigo (13º PDPetro)</p>
            <p>
              • A integração <strong className="text-ink">Perfis + ED-XRF</strong> reduziu o MAE frente aos perfis convencionais isolados (~19% no
              COT), capturando variações siliciclásticas (Si, Al, K), carbonáticas (Ca) e redox (U, Mo, V).
            </p>
            <p className="mt-1">
              • Extremos de riqueza (<strong className="text-ink">COT ≥ 6%</strong>) são suavizados (viés de −3,30%): os perfis sintéticos orientam
              novas amostragens sem substituir o controle laboratorial.
            </p>
          </div>
        </div>
      )}

      <p className="font-mono text-[0.66rem] leading-relaxed text-muted">
        Poço Adoue 1H (intervalo Cline / Wolfcamp D, Bacia Midland) · 12 perfis + 30 ED-XRF → 385 variáveis (±0,50 ft) → Extra-Trees (180 árvores) · 1.600 níveis integrados.
      </p>
    </div>
  )
}
