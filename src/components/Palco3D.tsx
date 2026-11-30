import { Pause, Play } from 'lucide-react'

// Peças comuns às demonstrações 3D (simulador do poço e Adoue 1H).
// O palco mostra uma coisa por vez: o modelo, uma legenda que diz o que se está vendo
// e passos discretos do tour. Controles e números ficam em painéis abaixo.

export type RotuloTela = { id: string; sx: number; sy: number; lx: number; ly: number; titulo: string; sub: string }

// Rótulos presos às peças do modelo: tinta sobre vidro fosco, sem laranja, para não
// competir com a legenda e com o próprio modelo.
export function RotulosCena({ rotulos, escuro }: { rotulos: RotuloTela[]; escuro: boolean }) {
  if (rotulos.length === 0) return null
  const traco = escuro ? 'rgba(241,237,230,0.32)' : 'rgba(17,17,19,0.28)'
  return (
    <div className="pointer-events-none absolute inset-0 z-[4] overflow-hidden">
      <svg className="absolute inset-0 size-full">
        {rotulos.map((r) => (
          <g key={r.id}>
            <polyline fill="none" stroke={traco} strokeWidth="1" points={`${r.sx},${r.sy} ${r.sx + (r.lx > r.sx ? 14 : -14)},${r.ly} ${r.lx},${r.ly}`} />
            <circle cx={r.sx} cy={r.sy} r="2.2" fill="var(--ink)" />
          </g>
        ))}
      </svg>
      {rotulos.map((r) => (
        <div
          key={r.id}
          style={{ left: `${r.lx}px`, top: `${r.ly}px` }}
          className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-md bg-surface/80 px-2 py-1 backdrop-blur-sm"
        >
          <span className="block text-[0.7rem] font-medium leading-tight text-ink">{normalizar(r.titulo)}</span>
          {r.sub && <span className="block text-[0.64rem] leading-tight text-muted">{r.sub}</span>}
        </div>
      ))}
    </div>
  )
}

// "12 PERFIS GEOFÍSICOS" → "12 perfis geofísicos": caixa alta em todo rótulo grita junto.
// Siglas e códigos (BOP, PDC, ED-XRF, 15K, DP-3) continuam como estão.
const SIGLAS = new Set(['BOP', 'BHA', 'PDC', 'PDM', 'XRF', 'ED-XRF', 'COT', 'S2', 'LDA', 'TVD', 'MD', 'ECD', 'OOF', 'CV', 'ML', 'API', 'GR', 'LAB', 'PRÉ-SAL'])
function normalizar(t: string) {
  if (t !== t.toUpperCase()) return t
  const partes = t.split(' ').map((p) => {
    const nucleo = p.replace(/[().,:;]/g, '')
    if (SIGLAS.has(nucleo) || /\d/.test(nucleo)) return p
    return p.toLowerCase()
  })
  const i = partes.findIndex((p) => /[a-zà-ú]/.test(p))
  if (i === 0) partes[0] = partes[0].charAt(0).toUpperCase() + partes[0].slice(1)
  return partes.join(' ')
}

// Legenda do tour: uma frase do que está na tela, tocar/pausar e um passo por etapa.
export function LegendaTour(props: {
  legenda: string
  ativo: boolean
  progresso: number // 0..1 do tour inteiro
  etapas: string[]
  etapaAtual: number
  aoAlternar: () => void
  aoIrPara: (i: number) => void
}) {
  const texto = props.legenda.replace(/^\d+\s+/, '')
  // Quanto da etapa atual já passou (as etapas do tour têm durações parecidas)
  const n = props.etapas.length
  const naEtapa = Math.max(0, Math.min(1, props.progresso * n - props.etapaAtual))
  return (
    <div className="flex items-start gap-3">
      <button
        type="button"
        onClick={props.aoAlternar}
        aria-label={props.ativo ? 'Pausar o tour' : 'Continuar o tour'}
        className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink transition active:scale-95"
      >
        {props.ativo ? <Pause size={14} /> : <Play size={14} className="ml-0.5" />}
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p key={texto} className="legenda min-h-[2.6em] text-[0.92rem] leading-snug" aria-live="polite">
          {texto}
        </p>
        <div className="flex items-center gap-1.5" role="group" aria-label="Etapas do tour">
          {props.etapas.map((rotulo, i) => {
            const feito = i < props.etapaAtual
            const atual = i === props.etapaAtual
            return (
              <button
                key={rotulo}
                type="button"
                onClick={() => props.aoIrPara(i)}
                aria-label={`Etapa ${i + 1}: ${rotulo}`}
                aria-current={atual ? 'step' : undefined}
                className="group relative flex h-6 flex-1 items-center"
              >
                <span className={`block h-[3px] w-full overflow-hidden rounded-full ${feito ? 'bg-ink/70' : 'bg-line'}`}>
                  {atual && (
                    <span
                      className="block h-full rounded-full bg-accent transition-[width] duration-200"
                      style={{ width: `${Math.round(naEtapa * 100)}%` }}
                    />
                  )}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
