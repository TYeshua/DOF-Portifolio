import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Images, Maximize2, RotateCcw } from 'lucide-react'
import { projetosPessoais, type ProjetoPessoal } from '../data'
import { montar, type Montagem } from '../lib/montagem'
import { Folha } from './Folha'
import { Galeria, Miniatura } from './Galeria'
import { Contador, Pontos, Secao } from './ui'

const corArea: Record<ProjetoPessoal['area'], string> = {
  'Óleo e gás': 'bg-accent',
  Energia: 'bg-good',
  Software: 'bg-steel',
}

function Meta({ p }: { p: ProjetoPessoal }) {
  return (
    <div className="flex items-center justify-between gap-3 font-mono text-[0.72rem] text-muted">
      <span className="inline-flex items-center gap-1.5 text-ink">
        <span aria-hidden className={`size-2 rounded-full ${corArea[p.area]}`} />
        {p.area}
      </span>
      <span className="tabular">{p.ano}</span>
    </div>
  )
}

// Cartão que vira. Frente: capa, título e subtítulo; tocar vira o cartão.
// Verso: um resumo do tamanho do cartão (tela reduzida, o essencial e os números);
// tocar no verso abre o projeto completo com a montagem (lib/montagem.ts).
function Cartao({
  p,
  virado,
  escondido,
  refRaiz,
  aoVirar,
  aoDesvirar,
  aoAbrir,
}: {
  p: ProjetoPessoal
  virado: boolean
  escondido: boolean
  refRaiz: (el: HTMLDivElement | null) => void
  aoVirar: () => void
  aoDesvirar: () => void
  aoAbrir: () => void
}) {
  return (
    <div ref={refRaiz} className="flip h-full" data-virado={virado} data-escondido={escondido}>
      <div className="flip-miolo h-full">
        {/* Frente */}
        <button
          type="button"
          onClick={aoVirar}
          inert={virado}
          aria-label={`${p.titulo}: virar o cartão para ver o resumo`}
          className="flip-face group flex h-full w-full flex-col gap-3 rounded-[22px] border border-line bg-surface p-3.5 text-left transition-[border-color,scale] duration-300 hover:border-steel active:scale-[0.985]"
        >
          <span className="relative flex h-[156px] items-center justify-center overflow-hidden rounded-2xl bg-sunken p-3">
            <Miniatura tela={p.telas[0]} altura={128} />
            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-panel/80 px-2 py-0.5 font-mono text-[0.7rem] text-on-panel backdrop-blur">
              <Images aria-hidden size={12} />
              {p.telas.length}
            </span>
          </span>
          <span className="flex flex-col gap-1.5 px-1">
            <Meta p={p} />
            <span className="display text-[1.3rem] leading-[1.12]">{p.titulo}</span>
            <span className="line-clamp-2 text-[0.88rem] leading-snug text-muted">{p.subtitulo}</span>
          </span>
          <span className="mx-1 mt-auto flex items-center justify-between border-t border-line pt-3 text-[0.9rem] font-medium">
            Ver o resumo
            <RotateCcw aria-hidden size={16} className="text-muted transition-transform duration-500 group-hover:-rotate-180" />
          </span>
        </button>

        {/* Verso */}
        <div inert={!virado} className="flip-face flip-verso flex flex-col gap-2 overflow-hidden rounded-[22px] border border-line bg-surface p-3.5">
          <button
            type="button"
            onClick={aoAbrir}
            aria-haspopup="dialog"
            aria-label={`Abrir o projeto completo: ${p.titulo}`}
            className="absolute inset-0 z-[1] rounded-[22px] transition-[scale] active:scale-[0.985]"
          />
          <div className="flex items-start justify-between gap-2 px-1">
            <span className="flex min-w-0 flex-col gap-1">
              <Meta p={p} />
              <span className="display line-clamp-2 text-[1.02rem] leading-[1.15]">{p.titulo}</span>
            </span>
            <button
              type="button"
              onClick={aoDesvirar}
              aria-label="Virar de volta"
              className="relative z-[2] -mr-1.5 -mt-1.5 grid size-10 shrink-0 place-items-center rounded-full text-muted transition active:scale-90"
            >
              <RotateCcw size={16} />
            </button>
          </div>
          <span className="pointer-events-none flex h-[78px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-sunken p-1.5">
            <Miniatura tela={p.telas[0]} altura={66} />
          </span>
          <ul className="pointer-events-none flex flex-col gap-1.5 px-1 text-[0.8rem] leading-snug">
            {p.pontos.slice(0, p.numeros ? 1 : 2).map((t) => (
              <li key={t} className="flex gap-2">
                <span aria-hidden className="mt-[0.5em] size-1 shrink-0 rounded-full bg-steel" />
                <span className="line-clamp-2">{t}</span>
              </li>
            ))}
          </ul>
          {p.numeros ? (
            <div className="pointer-events-none grid grid-cols-3 border-y border-line">
              {p.numeros.map((x, k) => (
                <span key={x.rotulo} className={`flex min-w-0 flex-col py-1.5 ${k > 0 ? 'border-l border-line pl-2' : 'pr-2'}`}>
                  <span className="tabular font-mono text-[0.84rem]">{x.valor}</span>
                  <span className="line-clamp-1 text-[0.66rem] text-muted">{x.rotulo}</span>
                </span>
              ))}
            </div>
          ) : (
            <ul className="pointer-events-none flex flex-wrap gap-1 px-1">
              {p.tags.slice(0, 4).map((t) => (
                <li key={t} className="rounded-md bg-sunken px-1.5 py-0.5 font-mono text-[0.68rem] text-muted">
                  {t}
                </li>
              ))}
            </ul>
          )}
          <span className="pointer-events-none mx-1 mt-auto flex items-center justify-between border-t border-line pt-2.5 text-[0.88rem] font-medium">
            Abrir o projeto
            <Maximize2 aria-hidden size={15} className="text-accent-ink" />
          </span>
        </div>
      </div>
    </div>
  )
}

// Conteúdo completo do projeto, dentro da folha que sobe da parte de baixo
function Detalhes({ p, aberto }: { p: ProjetoPessoal; aberto: boolean }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Meta p={p} />
        <p className="text-[0.95rem] leading-snug text-muted">{p.subtitulo}</p>
      </div>

      <Galeria titulo={p.titulo} telas={p.telas} ativo={aberto} altura={250} />

      <p className="justo text-[0.97rem] leading-relaxed">{p.resumo}</p>

      {p.numeros && (
        <div className="grid grid-cols-3 rounded-xl border border-line">
          {p.numeros.map((n, k) => (
            <div key={n.rotulo} className={`flex min-w-0 flex-col gap-1 px-3 py-3 ${k > 0 ? 'border-l border-line' : ''}`}>
              <span className="display tabular text-[1.3rem] leading-none text-accent-ink">
                <Contador valor={n.valor} ativo={aberto} />
              </span>
              <span className="text-[0.72rem] leading-snug text-muted">{n.rotulo}</span>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        <h3 className="text-[0.95rem] font-semibold">O que o projeto faz</h3>
        <ul className="flex flex-col gap-2 text-[0.92rem]">
          {p.pontos.map((t) => (
            <li key={t} className="flex gap-2.5">
              <span aria-hidden className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-accent" />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      </div>

      <ul className="flex flex-wrap gap-1.5" aria-label="Tecnologias">
        {p.tags.map((t) => (
          <li key={t} className="rounded-md bg-sunken px-2 py-0.5 font-mono text-[0.72rem] text-muted">
            {t}
          </li>
        ))}
      </ul>
      {p.nota && <p className="text-[0.76rem] leading-snug text-muted">{p.nota}</p>}
    </div>
  )
}

export function ProjetosPessoais() {
  const trilho = useRef<HTMLDivElement>(null)
  const conteudo = useRef<HTMLDivElement>(null)
  const [atual, setAtual] = useState(0)
  const [aberto, setAberto] = useState(false)
  // Projeto mostrado na folha; continua montado enquanto ela desce ao fechar
  const [sel, setSel] = useState(0)
  // Cartão virado (um por vez), montagem em curso e cartão escondido enquanto vira peças
  const [virado, setVirado] = useState<number | null>(null)
  const [montando, setMontando] = useState(false)
  const [escondido, setEscondido] = useState<number | null>(null)
  const cartoes = useRef<(HTMLDivElement | null)[]>([])
  const painel = useRef<HTMLDivElement | null>(null)
  const montagem = useRef<Montagem | null>(null)
  const n = projetosPessoais.length

  // Escala e brilho de cada cartão conforme a distância do centro
  useEffect(() => {
    const el = trilho.current
    if (!el) return
    let quadro = 0
    let anterior = -1
    const atualizar = () => {
      quadro = 0
      const itens = Array.from(el.children) as HTMLElement[]
      // Lê todas as medidas antes de escrever qualquer estilo, para não forçar o layout a cada cartão
      const centro = el.scrollLeft + el.clientWidth / 2
      const ds = itens.map((h) => (h.offsetLeft + h.offsetWidth / 2 - centro) / h.offsetWidth)
      let melhor = 0
      ds.forEach((d, i) => {
        itens[i].style.setProperty('--ad', Math.min(1, Math.abs(d)).toFixed(3))
        itens[i].style.setProperty('--d', Math.max(-1, Math.min(1, d)).toFixed(3))
        if (Math.abs(d) < Math.abs(ds[melhor])) melhor = i
      })
      setAtual(melhor)
      // Ao deslizar para outro projeto, o cartão virado volta para a frente
      if (melhor !== anterior) {
        anterior = melhor
        setVirado((v) => (v === melhor ? v : null))
      }
    }
    const aoRolar = () => {
      if (!quadro) quadro = requestAnimationFrame(atualizar)
    }
    atualizar()
    el.addEventListener('scroll', aoRolar, { passive: true })
    window.addEventListener('resize', aoRolar)
    return () => {
      el.removeEventListener('scroll', aoRolar)
      window.removeEventListener('resize', aoRolar)
    }
  }, [])

  const ir = useCallback(
    (i: number, comportamento: ScrollBehavior = 'smooth') => {
      const el = trilho.current
      const alvo = el?.children[Math.max(0, Math.min(n - 1, i))] as HTMLElement | undefined
      if (!el || !alvo) return
      el.scrollTo({ left: alvo.offsetLeft - (el.clientWidth - alvo.offsetWidth) / 2, behavior: comportamento })
    },
    [n],
  )

  const virar = (i: number) => {
    if (i !== atual) ir(i)
    setVirado(i)
  }

  const abrir = (i: number) => {
    setSel(i)
    const semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // A folha abre já no lugar final, invisível, para a montagem saber onde encaixar as peças
    if (!semMovimento && cartoes.current[i] && 'animate' in Element.prototype) setMontando(true)
    setAberto(true)
  }

  // Montagem: do retângulo do cartão ao retângulo da folha; depois a folha aparece
  useEffect(() => {
    if (!montando || !aberto) return
    let cancelado = false
    const quadro = requestAnimationFrame(() => {
      const origem = cartoes.current[sel]
      const destino = painel.current
      if (cancelado || !origem || !destino) {
        setMontando(false)
        return
      }
      const m = montar(origem.getBoundingClientRect(), destino.getBoundingClientRect())
      montagem.current = m
      setEscondido(sel)
      m.terminou.then(() => {
        if (cancelado) return
        setMontando(false)
        setEscondido(null)
        setVirado(null)
        montagem.current = null
        requestAnimationFrame(() => m.desfazer())
      })
    })
    return () => {
      cancelado = true
      cancelAnimationFrame(quadro)
    }
  }, [montando, aberto, sel])
  // Trocar de projeto dentro da folha: volta ao topo e alinha o carrossel por trás
  const trocar = (i: number) => {
    setSel(i)
    ir(i, 'auto')
    conteudo.current?.parentElement?.scrollTo({ top: 0 })
  }
  const fechar = useCallback(() => {
    // Fechar no meio da montagem desfaz as peças na hora
    montagem.current?.desfazer()
    montagem.current = null
    setMontando(false)
    setEscondido(null)
    setVirado(null)
    setAberto(false)
  }, [])
  const p = projetosPessoais[sel]

  return (
    <Secao id="projetos" rotulo="Projetos pessoais" titulo="Por conta própria">
      <div
        ref={trilho}
        className="carrossel -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-[7%] pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-roledescription="carrossel"
        aria-label="Projetos pessoais"
      >
        {projetosPessoais.map((q, i) => (
          <div key={q.id} className="carrossel-item w-[86%] shrink-0 snap-center" role="group" aria-roledescription="slide" aria-label={`${i + 1} de ${n}: ${q.titulo}`}>
            <Cartao
              p={q}
              virado={virado === i}
              escondido={escondido === i}
              refRaiz={(el) => {
                cartoes.current[i] = el
              }}
              aoVirar={() => virar(i)}
              aoDesvirar={() => setVirado(null)}
              aoAbrir={() => abrir(i)}
            />
          </div>
        ))}
      </div>

      <Pontos n={n} atual={atual} aoIr={(i) => ir(i)} rotulo={(i) => `Projeto ${i + 1}: ${projetosPessoais[i].titulo}`} />

      <Folha aberta={aberto} titulo={p.titulo} aoFechar={fechar} montando={montando} aoPainel={(el) => (painel.current = el)}>
        <div ref={conteudo}>
          <Detalhes key={p.id} p={p} aberto={aberto} />
          <nav aria-label="Outros projetos" className="mt-7 grid grid-cols-2 gap-2 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => trocar(sel - 1)}
              disabled={sel === 0}
              className="flex min-h-14 flex-col items-start justify-center gap-0.5 rounded-xl border border-line bg-surface px-3 text-left transition active:scale-[0.98] disabled:opacity-35"
            >
              <span className="inline-flex items-center gap-1 text-[0.72rem] text-muted">
                <ArrowLeft aria-hidden size={13} /> Anterior
              </span>
              <span className="line-clamp-1 text-[0.85rem] font-medium">{sel > 0 ? projetosPessoais[sel - 1].curto : '—'}</span>
            </button>
            <button
              type="button"
              onClick={() => trocar(sel + 1)}
              disabled={sel === n - 1}
              className="flex min-h-14 flex-col items-end justify-center gap-0.5 rounded-xl border border-line bg-surface px-3 text-right transition active:scale-[0.98] disabled:opacity-35"
            >
              <span className="inline-flex items-center gap-1 text-[0.72rem] text-muted">
                Próximo <ArrowRight aria-hidden size={13} />
              </span>
              <span className="line-clamp-1 text-[0.85rem] font-medium">{sel < n - 1 ? projetosPessoais[sel + 1].curto : '—'}</span>
            </button>
          </nav>
        </div>
      </Folha>
    </Secao>
  )
}
