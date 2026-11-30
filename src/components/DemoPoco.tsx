import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Expand, Shrink } from 'lucide-react'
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
import { LegendaTour, RotulosCena } from './Palco3D'
import { Opcao, Painel } from './ui'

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
const OSC_N = 48

const fmtBR = (v: number, casas = 1) => v.toFixed(casas).replace('.', ',')
const fmtInt = (v: number) => Math.round(v).toLocaleString('pt-BR')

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
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[0.74rem] text-muted">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-[2.5px] w-2.5 rounded-sm bg-[#38bdf8]" />
            Poros
          </span>
          <span className="inline-flex items-center gap-1 text-ink">
            <span className="inline-block h-[2.5px] w-2.5 rounded-sm bg-accent" />
            ECD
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
          Sal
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
      <div className="mb-1 flex items-center justify-between text-[0.76rem]">
        <span className="text-ink">Torque no fundo (kN·m)</span>
        <span className="text-muted">Vibração axial (G)</span>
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
  const tourPct = cenaEstado.tourTempo / cenaEstado.tourDuracao
  const escuro = tema === 'escuro'

  const palco = (
    <div
      className={telaCheia ? 'fixed inset-0 z-[70] flex flex-col gap-3 bg-bg p-3 text-ink' : 'flex flex-col gap-4'}
      style={
        telaCheia
          ? { paddingTop: 'max(12px, env(safe-area-inset-top, 0px))', paddingBottom: 'max(14px, env(safe-area-inset-bottom, 0px))' }
          : undefined
      }
    >
      {/* O modelo: fundo calmo, rótulos discretos e só o botão de tela cheia por cima */}
      <div
        className={`relative w-full overflow-hidden rounded-2xl border border-line ${telaCheia ? 'min-h-[300px] flex-1' : 'h-[380px]'}`}
        style={{
          background: escuro
            ? 'radial-gradient(circle at 50% 42%, #1d1e23 0%, #131417 60%, #0d0d0f 100%)'
            : 'radial-gradient(circle at 50% 42%, #faf8f4 0%, #f0ebe2 60%, #e7e1d6 100%)',
        }}
      >
        <div ref={hostRef} className="relative z-[2] size-full" />
        {showLabels && <RotulosCena rotulos={cenaEstado.rotulos as RotuloProjetado[]} escuro={escuro} />}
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
            <p className="text-[0.88rem] text-muted">O 3D não abriu neste aparelho. Os cálculos e gráficos continuam disponíveis abaixo.</p>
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
        Um poço offshore de 4.650 m, da sonda até a broca. Assista ao tour ou arraste para girar o modelo; abaixo dá para mudar a perfuração e ver
        a hidráulica responder.
      </p>

      {telaCheia ? createPortal(palco, document.body) : palco}

      {/* Uma leitura só, em linguagem simples: o resto fica nos painéis */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
        <span className="flex min-w-0 items-center gap-2.5">
          <span aria-hidden className={`size-2 shrink-0 rounded-full ${tel.isAlarm ? 'bg-[#f43f5e]' : 'bg-good'}`} />
          <span className="flex min-w-0 flex-col">
            <span className="text-[0.92rem] font-medium">{tel.isAlarm ? 'Fora da janela operacional' : 'Dentro da janela operacional'}</span>
            <span className="text-[0.78rem] text-muted">Entre poros (10,6) e fratura (13,6 ppg)</span>
          </span>
        </span>
        <span className="tabular shrink-0 text-right font-mono text-[0.95rem]">
          {fmtBR(tel.ecdPpg, 2)}
          <span className="block text-[0.7rem] text-muted">ECD, ppg</span>
        </span>
      </div>

      <div className="flex flex-col">
        <Painel titulo="Ajustar a perfuração" resumo="Fase, vazão, peso da lama e profundidade">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[0.82rem] text-muted">Diâmetro da fase (broca, com tubo de 5″)</legend>
            <div className="grid grid-cols-3 gap-1.5">
              {FASES_BROCA.map((f) => (
                <Opcao key={f.id} ativo={entradas.dPocoIn === f.d} onClick={() => setEntradas((prev) => ({ ...prev, dPocoIn: f.d }))} className="flex flex-col items-center">
                  <span className="font-mono">{f.rotulo}</span>
                  <span className="text-[0.7rem] opacity-75">{f.desc}</span>
                </Opcao>
              ))}
            </div>
          </fieldset>
          <SliderCompacto id="sim-gpm" rotulo="Vazão da bomba" valorTexto={`${entradas.gpm} gpm`} valor={entradas.gpm} min={300} max={1200} step={10} onChange={(gpm) => setEntradas((prev) => ({ ...prev, gpm }))} />
          <SliderCompacto id="sim-mw" rotulo="Peso da lama" valorTexto={`${fmtBR(entradas.mw, 1)} ppg`} valor={entradas.mw} min={9.5} max={13.5} step={0.1} onChange={(mw) => setEntradas((prev) => ({ ...prev, mw }))} />
          <SliderCompacto id="sim-tvd" rotulo="Profundidade vertical" valorTexto={`${fmtInt(entradas.tvdM)} m`} valor={entradas.tvdM} min={2500} max={5200} step={50} onChange={(tvdM) => setEntradas((prev) => ({ ...prev, tvdM }))} />
          <SliderCompacto id="sim-rpm" rotulo="Rotação da coluna" valorTexto={`${entradas.rpm} rpm`} valor={entradas.rpm} min={0} max={220} step={1} onChange={(rpm) => setEntradas((prev) => ({ ...prev, rpm }))} />
          <SliderCompacto id="sim-wob" rotulo="Peso sobre a broca" valorTexto={`${fmtBR(entradas.wob, 1)} klbf`} valor={entradas.wob} min={5} max={45} step={0.5} onChange={(wob) => setEntradas((prev) => ({ ...prev, wob }))} />
          <p className="font-mono text-[0.72rem] leading-relaxed text-muted">
            Cap. anular = (D² − d²) / 1029,4 bbl/ft · Ph = 0,052 × MW × TVD · ECD = MW + ΔP / (0,052 × TVD)
          </p>
        </Painel>

        <Painel titulo="Leituras ao vivo" resumo="Volumes, pressões, janela geomecânica e vibração">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            <Leitura rotulo="Volume anular" valor={fmtInt(tel.volAnularBbl)} unidade="bbl" />
            <Leitura rotulo="Bottoms-up" valor={fmtBR(tel.bottomsUpMin, 1)} unidade="min" />
            <Leitura rotulo="Pressão no fundo" valor={fmtInt(tel.bhpPsi)} unidade="psi" />
            <Leitura rotulo="Pressão de bombeio" valor={fmtInt(tel.sppPsi)} unidade="psi" />
            <Leitura rotulo="Taxa de penetração" valor={fmtBR(tel.ropMH, 1)} unidade="m/h" />
            <Leitura rotulo="Torque no fundo" valor={fmtBR(tel.torqueKNm, 1)} unidade="kN·m" />
          </div>
          <GraficoGeomecanico tel={tel} mw={entradas.mw} />
          <Oscilograma histTrq={osc.trq} histVib={osc.vib} />
        </Painel>

        <Painel titulo="Explorar o modelo" resumo="Câmeras, corte, vista explodida e camadas">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Câmeras">
            {VISTAS.map((v) => (
              <Opcao key={v.id} ativo={cenaEstado.vista === v.id} onClick={() => ctrlRef.current?.irParaVista(v.id)}>
                {v.rotulo}
              </Opcao>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <SliderCompacto id="sim-explode" rotulo="Vista explodida" valorTexto={`${explodeSlider}%`} valor={explodeSlider} min={0} max={100} step={1} onChange={(v) => { setExplodeSlider(v); ctrlRef.current?.setExplodido(v / 100) }} />
            <SliderCompacto id="sim-cut" rotulo="Corte 180°" valorTexto={`${cutSlider}%`} valor={cutSlider} min={0} max={100} step={1} onChange={(v) => { setCutSlider(v); ctrlRef.current?.setCorte(v / 100) }} />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Opcao ativo={showFlow} onClick={() => { setShowFlow(!showFlow); ctrlRef.current?.setFluxo(!showFlow) }}>Fluxo da lama</Opcao>
            <Opcao ativo={showGeology} onClick={() => { setShowGeology(!showGeology); ctrlRef.current?.setGeologia(!showGeology) }}>Camadas de rocha</Opcao>
            <Opcao ativo={showLabels} onClick={() => { setShowLabels(!showLabels); ctrlRef.current?.setRotulos(!showLabels) }}>Rótulos</Opcao>
            <Opcao ativo={turntable} onClick={() => { setTurntable(!turntable); ctrlRef.current?.setRotacao(!turntable) }}>Girar sozinho</Opcao>
          </div>
          <div className="flex flex-col">
            <p className="mb-1 text-[0.82rem] text-muted">Revestimentos (toque para focar no 3D)</p>
            {REVESTIMENTOS.map((rev) => (
              <button
                key={rev.nome}
                type="button"
                onClick={() => ctrlRef.current?.irParaVista(rev.vista)}
                className="flex min-h-11 items-center justify-between gap-3 border-t border-line py-2 text-left transition active:opacity-70"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[0.88rem]">{rev.nome}</span>
                  <span className="font-mono text-[0.72rem] text-muted">{rev.trecho}</span>
                </span>
                <span className="shrink-0 text-[0.78rem] text-muted">{rev.status}</span>
              </button>
            ))}
          </div>
        </Painel>
      </div>
    </div>
  )
}

function Leitura({ rotulo, valor, unidade }: { rotulo: string; valor: string; unidade: string }) {
  return (
    <div className="flex flex-col border-t border-line pt-2">
      <span className="text-[0.76rem] text-muted">{rotulo}</span>
      <span className="tabular font-mono text-[1rem]">
        {valor} <span className="text-[0.72rem] text-muted">{unidade}</span>
      </span>
    </div>
  )
}
