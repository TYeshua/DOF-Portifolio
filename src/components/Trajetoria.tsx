import { useCallback, useEffect, useRef, useState } from 'react'
import { trajetoria } from '../data'
import { Pontos, Regua, TituloRevelado } from './ui'

// Linha do tempo: os cartões deslizam com o dedo, em rolagem horizontal nativa com encaixe.
// A página nunca fica presa, então não há conflito entre rolar para baixo e para o lado.
const reduzMovimento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function Trajetoria() {
  const secao = useRef<HTMLElement>(null)
  const trilho = useRef<HTMLOListElement>(null)
  const centros = useRef<number[]>([])
  const [atual, setAtual] = useState(0)
  const n = trajetoria.length

  useEffect(() => {
    const s = secao.current
    const t = trilho.current
    if (!s || !t) return
    const itens = Array.from(t.children) as HTMLElement[]
    let largura = 1
    let quadro = 0

    // Lê o layout uma vez (e a cada redimensionamento), nunca durante a rolagem
    const medir = () => {
      largura = t.clientWidth || 1
      centros.current = itens.map((el) => el.offsetLeft + el.offsetWidth / 2)
    }

    const atualizar = () => {
      quadro = 0
      const max = t.scrollWidth - largura
      s.style.setProperty('--p', (max > 0 ? Math.min(1, t.scrollLeft / max) : 0).toFixed(4))
      let melhor = 0
      let menor = Infinity
      itens.forEach((el, i) => {
        const d = Math.abs(centros.current[i] - t.scrollLeft - largura / 2) / largura
        el.style.setProperty('--foco', Math.max(0, 1 - d * 1.6).toFixed(3))
        if (d < menor) {
          menor = d
          melhor = i
        }
      })
      itens.forEach((el, i) => (el.dataset.ativo = String(i === melhor)))
      setAtual(melhor)
    }
    const aoRolar = () => {
      if (!quadro) quadro = requestAnimationFrame(atualizar)
    }
    const aoRedimensionar = () => {
      medir()
      aoRolar()
    }

    medir()
    atualizar()
    t.addEventListener('scroll', aoRolar, { passive: true })
    window.addEventListener('resize', aoRedimensionar)
    document.fonts?.ready.then(aoRedimensionar)

    // Os cartões "espiam" para o lado uma vez, mostrando que deslizam
    let obs: IntersectionObserver | undefined
    if (!reduzMovimento()) {
      obs = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return
          obs?.disconnect()
          if (t.scrollLeft < 4) t.classList.add('espia')
        },
        { threshold: 0.6 },
      )
      obs.observe(t)
    }

    return () => {
      cancelAnimationFrame(quadro)
      t.removeEventListener('scroll', aoRolar)
      window.removeEventListener('resize', aoRedimensionar)
      obs?.disconnect()
      t.classList.remove('espia')
    }
  }, [])

  const ir = useCallback(
    (i: number) => {
      const t = trilho.current
      if (!t) return
      const k = Math.max(0, Math.min(n - 1, i))
      t.scrollTo({ left: centros.current[k] - t.clientWidth / 2, behavior: reduzMovimento() ? 'auto' : 'smooth' })
    },
    [n],
  )

  return (
    <section ref={secao} id="trajetoria" aria-labelledby="trajetoria-titulo" className="trajetoria gutter flex flex-col gap-5 py-14">
      <header className="revela revela-titulo flex flex-col gap-4">
        <Regua rotulo="Trajetória" nota="2022 – 2027" />
        <h2 id="trajetoria-titulo" className="display text-[2.15rem] leading-[1.05]">
          <TituloRevelado texto="Pesquisa, liderança e formação" />
        </h2>
      </header>

      {/* O cartão é o foco: sem dica nem régua de anos por cima (os anos já estão no cabeçalho),
          e só os pontos discretos por baixo */}
      <ol ref={trilho} className="trajetoria-trilho relative flex gap-3" aria-label="Linha do tempo">
        {trajetoria.map((t, i) => (
          <li key={t.cargo} className="trajetoria-cartao w-[80%] shrink-0 snap-center" data-ativo={i === 0}>
            <article className="flex h-full flex-col gap-2 rounded-[18px] border border-line bg-surface p-5">
              <span className="tabular font-mono text-[0.72rem] text-muted">{t.periodo}</span>
              <h3 className="display mt-1 text-[1.3rem] leading-[1.15]">{t.cargo}</h3>
              <p className="text-[0.9rem] text-ink/80">{t.local}</p>
              <p className="justo text-[0.92rem] leading-relaxed text-muted">{t.texto}</p>
            </article>
          </li>
        ))}
      </ol>

      <Pontos n={n} atual={atual} aoIr={ir} rotulo={(i) => `Etapa ${i + 1}: ${trajetoria[i].cargo}`} />
    </section>
  )
}
