import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Box, FlaskConical } from 'lucide-react'
import { projetos, type Demo, type Projeto } from '../data'
import { DemoAdoue } from './DemoAdoue'
import { DemoGeoquimica } from './DemoGeoquimica'
import { DemoPoco } from './DemoPoco'
import { Folha } from './Folha'
import { Secao } from './ui'

const corStatus: Record<Projeto['status'], string> = {
  'Em andamento': 'bg-accent',
  Concluído: 'bg-good',
  Registrado: 'bg-good',
  'Em preparação': 'bg-steel',
}

const TITULO_DEMO: Record<Demo, string> = {
  poco: 'Simulador do poço em 3D',
  geoquimica: 'Classificar uma rocha geradora',
  adoue: 'Poço Adoue 1H em 3D',
}

const CTA_DEMO: Record<Demo, { titulo: string; subtitulo: string }> = {
  poco: { titulo: 'Abrir o simulador em 3D', subtitulo: 'Poço offshore, da sonda à broca' },
  adoue: { titulo: 'Ver o método em 3D', subtitulo: 'Do perfil do poço ao resultado premiado' },
  geoquimica: { titulo: 'Classificar uma rocha geradora', subtitulo: 'Amostra simples · não é o produto final' },
}

// Cartões empilhados: cada um fica preso no topo e o seguinte desliza por cima,
// enquanto o de baixo recua um pouco.
function usePilha(n: number) {
  const refs = useRef<(HTMLElement | null)[]>([])
  useEffect(() => {
    // Em tela baixa (ex.: iPhone SE), um cartão alto preso a 72px do topo teria o fim
    // coberto pelo próximo antes de ser lido. Nesse caso ele prende mais acima,
    // com a base visível, e só então o seguinte passa por cima.
    // clientHeight usa a altura menor da tela (com a barra do navegador visível), que não
    // muda enquanto a barra some e volta na rolagem; assim os cartões não pulam.
    const posicionar = () => {
      const livre = document.documentElement.clientHeight - 16
      refs.current.forEach((li, i) => {
        if (!li) return
        const topo = Math.min(72 + i * 12, livre - li.offsetHeight)
        li.style.top = `calc(env(safe-area-inset-top, 0px) + ${Math.round(topo)}px)`
      })
    }
    posicionar()
    window.addEventListener('resize', posicionar)
    document.fonts?.ready.then(posicionar)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => window.removeEventListener('resize', posicionar)
    let quadro = 0
    const atualizar = () => {
      quadro = 0
      // Lê todas as posições antes de escrever, para não forçar o layout a cada cartão
      const rs = refs.current.map((el) => el?.getBoundingClientRect())
      for (let i = 0; i < n - 1; i++) {
        const ra = rs[i]
        const rb = rs[i + 1]
        if (!ra || !rb) continue
        const cobre = Math.min(1, Math.max(0, (ra.bottom - rb.top) / ra.height))
        refs.current[i]!.style.setProperty('--cobre', cobre.toFixed(3))
      }
    }
    const aoRolar = () => {
      if (!quadro) quadro = requestAnimationFrame(atualizar)
    }
    atualizar()
    window.addEventListener('scroll', aoRolar, { passive: true })
    window.addEventListener('resize', aoRolar)
    return () => {
      window.removeEventListener('resize', posicionar)
      window.removeEventListener('scroll', aoRolar)
      window.removeEventListener('resize', aoRolar)
    }
  }, [n])
  return refs
}

export function Projetos() {
  const refs = usePilha(projetos.length)
  const [demo, setDemo] = useState<Demo | null>(null)
  const fechar = useCallback(() => setDemo(null), [])

  return (
    <Secao id="pesquisa" rotulo="Pesquisa e bolsas" titulo="Na universidade">
      <ol className="flex flex-col gap-5">
        {projetos.map((p, i) => (
          <li
            key={p.id}
            ref={(el) => {
              refs.current[i] = el
            }}
            className="pilha-item sticky"
            style={{ top: `calc(env(safe-area-inset-top, 0px) + ${72 + i * 12}px)`, zIndex: i + 1 }}
          >
            <article className="pilha-cartao relative flex flex-col gap-3 overflow-hidden rounded-[22px] border border-line bg-surface p-5">
              <div className="flex items-center justify-between gap-3 font-mono text-[0.72rem] text-muted">
                <span className="inline-flex items-center gap-1.5 text-ink">
                  <span aria-hidden className={`size-2 rounded-full ${corStatus[p.status]}`} />
                  {p.status}
                </span>
                <span className="tabular">{p.periodo}</span>
              </div>
              <h3 className="display text-[1.32rem] leading-[1.15]">{p.titulo}</h3>
              <p className="text-[0.88rem] text-muted">{p.papel}</p>
              <p className="justo text-[0.95rem] leading-relaxed">{p.resumo}</p>
              {p.extra && <p className="font-mono text-[0.75rem] text-accent-ink">{p.extra}</p>}
              <ul className="flex flex-wrap gap-1.5" aria-label="Tecnologias">
                {p.tags.map((t) => (
                  <li key={t} className="rounded-md bg-sunken px-2 py-0.5 font-mono text-[0.72rem] text-muted">
                    {t}
                  </li>
                ))}
              </ul>
              {p.demo && (
                <button
                  type="button"
                  onClick={() => setDemo(p.demo!)}
                  aria-haspopup="dialog"
                  className="ripple group mt-1 flex min-h-14 items-center justify-between gap-3 rounded-xl bg-ink px-4 py-2.5 text-left text-bg transition active:scale-[0.98]"
                >
                  <span className="flex items-center gap-3">
                    {p.demo === 'geoquimica' ? (
                      <FlaskConical aria-hidden size={18} className="shrink-0 text-accent" />
                    ) : (
                      <Box aria-hidden size={18} className="shrink-0 text-accent" />
                    )}
                    <span className="flex flex-col">
                      <span className="text-[0.92rem] font-medium leading-snug">{CTA_DEMO[p.demo].titulo}</span>
                      <span className="text-[0.76rem] leading-snug opacity-70">{CTA_DEMO[p.demo].subtitulo}</span>
                    </span>
                  </span>
                  <ArrowUpRight aria-hidden size={17} className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </button>
              )}
              <span aria-hidden className="pilha-sombra pointer-events-none absolute inset-0 rounded-[22px] bg-panel" />
            </article>
          </li>
        ))}
      </ol>
      <Folha aberta={demo !== null} titulo={demo ? TITULO_DEMO[demo] : ''} aoFechar={fechar}>
        {demo === 'poco' && <DemoPoco />}
        {demo === 'adoue' && <DemoAdoue />}
        {demo === 'geoquimica' && (
          <>
            <p className="mb-5 text-[0.88rem] leading-relaxed text-muted">
              Uma amostra simplificada da ideia do SIGMA, com cálculos básicos. Não usa o código nem os dados da pesquisa.
            </p>
            <DemoGeoquimica />
          </>
        )}
      </Folha>
    </Secao>
  )
}
