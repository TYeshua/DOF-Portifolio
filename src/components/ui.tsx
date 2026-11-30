import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, Check, ChevronDown, Copy, Share2 } from 'lucide-react'
import { copiar, urlPortfolio } from '../lib/contato'

// Título que sobe palavra por palavra quando entra na tela
export function TituloRevelado({ texto, className = '' }: { texto: string; className?: string }) {
  const palavras = texto.split(' ')
  return (
    <span className={`titulo-revelado ${className}`} aria-label={texto}>
      {palavras.map((p, i) => (
        <span key={i} aria-hidden className="-mb-[0.18em] inline-block overflow-hidden pb-[0.18em] pt-[0.06em] -mt-[0.06em] align-top">
          <span className="palavra inline-block" style={{ ['--i' as string]: i }}>
            {p}
            {i < palavras.length - 1 ? '\u00a0' : ''}
          </span>
        </span>
      ))}
    </span>
  )
}

// Régua da seção: mesmo desenho da linha do topo (nome à esquerda, nota à direita),
// como o carimbo de uma folha de engenharia.
export function Regua({ rotulo, nota, className = '' }: { rotulo: string; nota?: string; className?: string }) {
  return (
    <p className={`regua flex items-baseline justify-between gap-3 border-b border-line pb-2.5 font-mono text-[0.72rem] text-muted ${className}`}>
      <span className="flex items-center gap-2">
        <span aria-hidden className="size-1.5 bg-accent" />
        {rotulo}
      </span>
      {nota && <span className="tabular">{nota}</span>}
    </p>
  )
}

export function Secao({ id, rotulo, nota, titulo, children, className = '' }: { id: string; rotulo: string; nota?: string; titulo: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-titulo`} className={`gutter flex flex-col gap-5 py-14 ${className}`}>
      <header className="revela revela-titulo flex flex-col gap-4">
        <Regua rotulo={rotulo} nota={nota} />
        <h2 id={`${id}-titulo`} className="display text-[2.15rem] leading-[1.05]">
          <TituloRevelado texto={titulo} />
        </h2>
      </header>
      {children}
    </section>
  )
}

// Conta de 0 até o número do texto (ex.: "8 %", "264") quando fica visível
export function Contador({ valor, ativo = true }: { valor: string; ativo?: boolean }) {
  const m = valor.match(/^([\d.,]+)(.*)$/)
  const alvo = m ? Number(m[1].replace(/\./g, '').replace(',', '.')) : NaN
  // Mantém as casas decimais do texto original ("0,84" conta como 0,00 → 0,84, não 0 → 1)
  const casas = m?.[1].includes(',') ? m[1].split(',')[1].length : 0
  const [mostra, setMostra] = useState(Number.isNaN(alvo) ? valor : `${(0).toLocaleString('pt-BR', { minimumFractionDigits: casas })}${m?.[2] ?? ''}`)
  const ref = useRef<HTMLSpanElement>(null)
  const feito = useRef(false)
  useEffect(() => {
    if (Number.isNaN(alvo) || feito.current || !ativo) return
    const el = ref.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setMostra(valor)
      return
    }
    const obs = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || feito.current) return
      feito.current = true
      obs.disconnect()
      const t0 = performance.now()
      const dur = 1100
      const passo = (agora: number) => {
        const k = Math.min(1, (agora - t0) / dur)
        const v = alvo * (1 - Math.pow(1 - k, 3))
        setMostra(`${v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}${m?.[2] ?? ''}`)
        if (k < 1) requestAnimationFrame(passo)
      }
      requestAnimationFrame(passo)
    }, { threshold: 0.6 })
    obs.observe(el)
    return () => obs.disconnect()
  }, [alvo, ativo, valor, m, casas])
  return <span ref={ref}>{mostra}</span>
}

// Camada de aprofundamento: recolhida por padrão, para que a tela mostre uma coisa por vez.
// Quem quer os detalhes abre; quem só quer entender a ideia não é soterrado por eles.
export function Painel({ titulo, resumo, children, aberto: inicial = false }: { titulo: string; resumo?: string; children: ReactNode; aberto?: boolean }) {
  const [aberto, setAberto] = useState(inicial)
  return (
    <div className="border-t border-line">
      <button
        type="button"
        aria-expanded={aberto}
        onClick={() => setAberto((v) => !v)}
        className="flex min-h-14 w-full items-center justify-between gap-3 py-3 text-left"
      >
        <span className="flex min-w-0 flex-col">
          <span className="text-[0.95rem] font-medium">{titulo}</span>
          {resumo && <span className="text-[0.8rem] leading-snug text-muted">{resumo}</span>}
        </span>
        <ChevronDown aria-hidden size={18} className={`shrink-0 text-muted transition-transform duration-300 ${aberto ? 'rotate-180' : ''}`} />
      </button>
      <div className="sanfona" data-aberta={aberto} inert={!aberto}>
        <div>
          <div className="flex flex-col gap-4 pb-5 pt-1">{children}</div>
        </div>
      </div>
    </div>
  )
}

// Paginação discreta sob um carrossel: um ponto por item, o atual um pouco mais longo.
// Substitui contador, barra de progresso e setas: o gesto principal é deslizar, e isto
// só complementa (cada ponto também leva ao item, com área de toque de 44px de altura).
export function Pontos({ n, atual, aoIr, rotulo }: { n: number; atual: number; aoIr: (i: number) => void; rotulo: (i: number) => string }) {
  return (
    <div className="-my-2 flex justify-center" role="group" aria-label="Itens">
      {Array.from({ length: n }, (_, i) => (
        <button
          key={i}
          type="button"
          onClick={() => aoIr(i)}
          aria-label={rotulo(i)}
          aria-current={i === atual ? 'true' : undefined}
          className="grid h-11 w-5 place-items-center"
        >
          <span
            aria-hidden
            className={`h-1.5 rounded-full transition-[width,background-color] duration-300 ${i === atual ? 'w-4 bg-ink/70' : 'w-1.5 bg-line'}`}
          />
        </button>
      ))}
    </div>
  )
}

// Botão de opção neutro (fase, bloco, vista…): o selecionado fica em tinta, não em laranja.
// O laranja fica reservado para a ação principal de cada tela.
export function Opcao({ ativo, onClick, children, className = '' }: { ativo: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      className={`rounded-lg border px-2.5 py-2 text-[0.82rem] transition active:scale-95 ${
        ativo ? 'border-ink bg-ink font-medium text-bg' : 'border-line bg-surface text-muted hover:text-ink'
      } ${className}`}
    >
      {children}
    </button>
  )
}

export function LinkExterno({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center gap-1 text-[0.95rem] font-medium underline decoration-line decoration-2 underline-offset-4 transition-colors hover:decoration-accent"
    >
      {children}
      <ArrowUpRight aria-hidden size={16} className="text-muted" />
    </a>
  )
}

// Abre o menu de compartilhar do celular; sem ele, copia o link.
export function BotaoCompartilhar({ className = '' }: { className?: string }) {
  const [copiado, setCopiado] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        const url = urlPortfolio()
        if (navigator.share) {
          try {
            await navigator.share({ title: 'Thiago Yeshua · Portfólio', text: 'Portfólio de Thiago Yeshua: Engenharia de Petróleo (UFPA), dados e software.', url })
          } catch {
            /* a pessoa fechou o menu */
          }
          return
        }
        if (await copiar(url)) {
          setCopiado(true)
          setTimeout(() => setCopiado(false), 2000)
        }
      }}
      className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line px-4 text-[0.92rem] font-medium transition active:scale-[0.98] ${className}`}
    >
      {copiado ? <Check aria-hidden size={17} /> : <Share2 aria-hidden size={17} />}
      <span aria-live="polite">{copiado ? 'Link copiado' : 'Compartilhar portfólio'}</span>
    </button>
  )
}

// compacto: só o ícone (o valor ao lado precisa do espaço); o aviso "Copiado" continua
// sendo lido pelo leitor de tela.
export function BotaoCopiar({ texto, rotulo, compacto = false }: { texto: string; rotulo: string; compacto?: boolean }) {
  const [ok, setOk] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        if (await copiar(texto)) {
          setOk(true)
          setTimeout(() => setOk(false), 2000)
        }
      }}
      className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg text-sm font-medium text-current transition active:scale-95 ${
        compacto ? 'min-w-11' : 'px-3'
      } ${ok ? 'opacity-100' : 'opacity-80 hover:opacity-100'}`}
      aria-label={`Copiar ${rotulo}`}
    >
      <span key={String(ok)} className={`grid place-items-center ${ok ? 'giro' : ''}`}>
        {ok ? <Check aria-hidden size={16} /> : <Copy aria-hidden size={16} />}
      </span>
      <span aria-live="polite" className={compacto ? 'sr-only' : undefined}>
        {ok ? 'Copiado' : compacto ? '' : 'Copiar'}
      </span>
    </button>
  )
}

// Disponibilidade em duas linhas: o essencial em destaque e as condições logo abaixo.
// Numa pílula de uma linha só o texto quebrava torto na coluna estreita.
export function Disponibilidade({ texto, className = '' }: { texto: string; className?: string }) {
  const [principal, ...resto] = texto.split(' · ')
  return (
    <p className={`flex w-fit items-start gap-2.5 rounded-xl border border-line bg-surface py-2 pl-3 pr-3.5 text-[0.88rem] leading-snug ${className}`}>
      <span aria-hidden className="mt-[0.45em] size-2 shrink-0 rounded-full bg-good" />
      <span className="flex flex-col">
        <span className="font-medium">{principal}</span>
        {resto.length > 0 && <span className="text-[0.82rem] text-muted">{resto.join(' · ')}</span>}
      </span>
    </p>
  )
}
