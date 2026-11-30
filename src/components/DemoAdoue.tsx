import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Expand, Shrink } from 'lucide-react'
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
import { LegendaTour, RotulosCena } from './Palco3D'
import { Opcao, Painel } from './ui'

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
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={props.id} className="text-[0.86rem] text-muted">
          {props.rotulo}
        </label>
        <output htmlFor={props.id} className="tabular font-mono text-[0.84rem] text-ink">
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
  const tourPct = cenaEstado.tourTempo / cenaEstado.tourDuracao
  const escuro = tema === 'escuro'
  const nomeAlvo = ALVOS.find((a) => a.id === params.alvo)?.rotulo ?? ''

  const palco = (
    <div
      className={telaCheia ? 'fixed inset-0 z-[70] flex flex-col gap-3 bg-bg p-3 text-ink' : 'flex flex-col gap-4'}
      style={
        telaCheia
          ? { paddingTop: 'max(12px, env(safe-area-inset-top, 0px))', paddingBottom: 'max(14px, env(safe-area-inset-bottom, 0px))' }
          : undefined
      }
    >
      <div
        className={`relative w-full overflow-hidden rounded-2xl border border-line ${telaCheia ? 'min-h-[300px] flex-1' : 'h-[380px]'}`}
        style={{
          background: escuro
            ? 'radial-gradient(circle at 50% 42%, #1d1e23 0%, #131417 60%, #0d0d0f 100%)'
            : 'radial-gradient(circle at 50% 42%, #faf8f4 0%, #f0ebe2 60%, #e7e1d6 100%)',
        }}
      >
        <div ref={hostRef} className="relative z-[2] size-full" />
        {showLabels && <RotulosCena rotulos={cenaEstado.rotulos as RotuloAdoue[]} escuro={escuro} />}
        <button
          type="button"
          onClick={() => setTelaCheia((v) => !v)}
          aria-label={telaCheia ? 'Sair da tela cheia' : 'Ver o modelo em tela cheia'}
          className="absolute right-2.5 top-2.5 z-[6] grid size-10 place-items-center rounded-full bg-surface/80 text-ink backdrop-blur-sm transition active:scale-95"
        >
          {telaCheia ? <Shrink size={16} /> : <Expand size={16} />}
        </button>
        {carregando && (
          <div className="absolute inset-0 z-[8] grid place-items-center bg-bg/70 backdrop-blur-sm">
            <span className="text-[0.85rem] text-muted">Montando o poço em 3D…</span>
          </div>
        )}
        {erroWebGL && (
          <div className="absolute inset-0 z-[8] grid place-items-center bg-surface/95 p-6 text-center">
            <p className="text-[0.88rem] text-muted">O 3D não abriu neste aparelho. Os resultados e gráficos continuam disponíveis abaixo.</p>
          </div>
        )}
      </div>

      <LegendaTour
        legenda={cenaEstado.legendaTour}
        ativo={cenaEstado.tourAtivo}
        progresso={tourPct}
        etapas={BEATS_LABELS}
        etapaAtual={cenaEstado.beatIdx}
        aoAlternar={() => ctrlRef.current?.setTourAtivo(!cenaEstado.tourAtivo)}
        aoIrPara={(i) => ctrlRef.current?.irParaBeat(i)}
      />
    </div>
  )

  return (
    <div className="flex flex-col gap-6">
      <p className="text-[0.95rem] leading-relaxed text-muted">
        Como o trabalho premiado estima a riqueza orgânica da rocha (COT e S2) ao longo de todo o poço. O tour mostra as etapas na ordem do artigo.
      </p>

      {telaCheia ? createPortal(palco, document.body) : palco}

      {/* O achado principal, com uma única comparação ao alcance */}
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface px-4 py-3.5">
        <div className="flex items-end justify-between gap-3">
          <span className="flex min-w-0 flex-col">
            <span className="text-[0.92rem] font-medium">{params.usarXrf ? 'Perfis + ED-XRF' : 'Só perfis geofísicos'}</span>
            <span className="text-[0.78rem] text-muted">{nomeAlvo}, avaliado fora da amostra</span>
          </span>
          <span className="tabular shrink-0 text-right font-mono text-[1.15rem]">
            {fmtBR(met.r2, 2)}
            <span className="block text-[0.7rem] text-muted">R²</span>
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Fontes de dados do modelo">
          <Opcao ativo={params.usarXrf} onClick={() => setParams((p) => ({ ...p, usarXrf: true }))}>Com ED-XRF</Opcao>
          <Opcao ativo={!params.usarXrf} onClick={() => setParams((p) => ({ ...p, usarXrf: false }))}>Só perfis</Opcao>
        </div>
      </div>

      <div className="flex flex-col">
        <Painel titulo="Resultados do trabalho" resumo="Tabela 1 e conclusões">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[0.76rem]">
              <thead>
                <tr className="border-b border-line text-[0.74rem] text-muted">
                  <th className="py-2 pr-2 font-normal">Parâmetro</th>
                  <th className="py-2 pr-2 text-right font-normal">n</th>
                  <th className="py-2 pr-2 text-right font-normal">R²</th>
                  <th className="py-2 pr-2 text-right font-normal">MAE</th>
                  <th className="py-2 text-right font-normal">RMSE</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {TABELA_1_ARTIGO.map((row) => (
                  <tr key={row.id} className="border-b border-line/60">
                    <td className="py-2.5 pr-2 font-sans">{row.nome}</td>
                    <td className="tabular whitespace-nowrap py-2.5 pr-2 text-right text-muted">{row.n}</td>
                    <td className="tabular whitespace-nowrap py-2.5 pr-2 text-right">{row.r2}</td>
                    <td className="tabular whitespace-nowrap py-2.5 pr-2 text-right text-muted">{row.mae}</td>
                    <td className="tabular whitespace-nowrap py-2.5 text-right text-muted">{row.rmse}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="flex flex-col gap-2 text-[0.88rem] leading-relaxed text-muted">
            <li>
              Somar a química do testemunho (ED-XRF) aos perfis reduziu o erro do COT em cerca de 19%, captando variações de Si, Al, K, Ca e de
              elementos redox (U, Mo, V).
            </li>
            <li>Picos de riqueza (COT ≥ 6%) ficam suavizados: o perfil sintético orienta novas amostragens, sem substituir o laboratório.</li>
          </ul>
        </Painel>

        <Painel titulo="Testar a validação" resumo="Blocos de profundidade e faixa de exclusão">
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Propriedade avaliada">
            {ALVOS.map((a) => (
              <Opcao key={a.id} ativo={params.alvo === a.id} onClick={() => setParams((prev) => ({ ...prev, alvo: a.id }))} className="text-[0.76rem]">
                {a.rotulo}
              </Opcao>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between text-[0.86rem]">
              <span className="text-muted">Bloco reservado para teste</span>
              <span className="tabular font-mono text-[0.84rem]">
                {Math.round(blk.topoFt)}–{Math.round(blk.baseFt)} ft
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {[1, 2, 3, 4, 5, 6].map((b) => (
                <Opcao
                  key={b}
                  ativo={params.blocoAtivo === b}
                  onClick={() => {
                    setParams((p) => ({ ...p, blocoAtivo: b }))
                    ctrlRef.current?.setProgresso(0.72)
                    ctrlRef.current?.irParaVista('blocos')
                  }}
                  className="px-0 font-mono"
                >
                  {b}
                </Opcao>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-[0.86rem] text-muted">Faixa de exclusão entre treino e teste</span>
            <div className="grid grid-cols-4 gap-1.5">
              {EPS_OPCOES.map((e) => (
                <Opcao
                  key={e}
                  ativo={params.faixaExclusaoFt === e}
                  onClick={() => {
                    setParams((p) => ({ ...p, faixaExclusaoFt: e }))
                    ctrlRef.current?.setProgresso(0.72)
                  }}
                  className="font-mono"
                >
                  {e} ft
                </Opcao>
              ))}
            </div>
            <span className="text-[0.76rem] text-muted">O artigo usa 10 ft, próximo do alcance da autocorrelação.</span>
          </div>
          <SliderAdoue
            id="adoue-shift"
            rotulo="Deslocar os limites dos blocos"
            valorTexto={`${params.deslocamentoFt > 0 ? '+' : ''}${params.deslocamentoFt} ft`}
            valor={params.deslocamentoFt}
            min={-10}
            max={10}
            step={5}
            onChange={(deslocamentoFt) => setParams((p) => ({ ...p, deslocamentoFt }))}
          />
          <GraficoSensibilidade epsAtivo={params.faixaExclusaoFt} alvo={params.alvo} />
          <p className="text-[0.78rem] text-muted">
            Erro médio {fmtBR(met.mae, 2)} {met.unidade} · RMSE {fmtBR(met.rmse, 2)}
          </p>
        </Painel>

        <Painel titulo="Perfil ao longo do poço" resumo="Curva sintética contínua com faixa de incerteza">
          <PerfilSintetico2D alvo={params.alvo} cursorFt={cenaEstado.profundidadeCursorFt} aoClicarFt={(ft) => ctrlRef.current?.focarProfundidade(ft)} />
        </Painel>

        <Painel titulo="Explorar o modelo" resumo="Câmeras, etapas e vista explodida">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Câmeras">
            {VISTAS.map((v) => (
              <Opcao key={v.id} ativo={cenaEstado.vista === v.id} onClick={() => ctrlRef.current?.irParaVista(v.id)}>
                {v.rotulo}
              </Opcao>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <SliderAdoue id="adoue-prog" rotulo="Etapa do fluxo" valorTexto={`${progSlider}%`} valor={progSlider} min={0} max={100} step={1} onChange={(v) => { setProgSlider(v); ctrlRef.current?.setProgresso(v / 100) }} />
            <SliderAdoue id="adoue-exp" rotulo="Vista explodida" valorTexto={`${expSlider}%`} valor={expSlider} min={0} max={100} step={1} onChange={(v) => { setExpSlider(v); ctrlRef.current?.setExplodido(v / 100) }} />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Opcao ativo={showLabels} onClick={() => { setShowLabels(!showLabels); ctrlRef.current?.setRotulos(!showLabels) }}>Rótulos</Opcao>
            <Opcao ativo={turntable} onClick={() => { setTurntable(!turntable); ctrlRef.current?.setRotacao(!turntable) }}>Girar sozinho</Opcao>
          </div>
          <p className="font-mono text-[0.72rem] leading-relaxed text-muted">
            Adoue 1H, intervalo Cline (Bacia Midland) · 12 perfis + 30 elementos ED-XRF → 385 variáveis → Extra-Trees com 180 árvores · 1.600 níveis
          </p>
        </Painel>
      </div>
    </div>
  )
}
