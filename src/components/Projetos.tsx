import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Award, Box, FlaskConical, Info, Layers } from 'lucide-react'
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
  poco: 'Simulador 3D hidráulico-volumétrico',
  geoquimica: 'Classificar uma rocha geradora',
  adoue: 'Reconstrução 3D · Poço Adoue 1H',
}

const CTA_DEMO: Record<Demo, { titulo: string; subtitulo: string }> = {
  poco: {
    titulo: 'Explorar simulador 3D',
    subtitulo: 'Poço offshore · BOP 15K, BHA e hidráulica',
  },
  adoue: {
    titulo: 'Explorar reconstrução 3D',
    subtitulo: 'Perfis + ED-XRF → Blocos CV → COT & S2',
  },
  geoquimica: {
    titulo: 'Classificar uma rocha geradora',
    subtitulo: 'Amostra simples · não é o produto final',
  },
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
    <Secao id="pesquisa" rotulo="Pesquisa e bolsas" nota={`${projetos.length} projetos`} titulo="Na universidade">
      <p className="justo revela -mt-1 text-[0.97rem] text-muted">Trabalhos de iniciação científica e produtos de pesquisa na UFPA.</p>
      <ol className="flex flex-col gap-5">
        {projetos.map((p, i) => {
          const destaque3d = p.demo === 'poco' || p.demo === 'adoue'
          const premiado = p.demo === 'adoue'
          return (
            <li
              key={p.id}
              ref={(el) => {
                refs.current[i] = el
              }}
              className="pilha-item sticky"
              style={{ top: `calc(env(safe-area-inset-top, 0px) + ${72 + i * 12}px)`, zIndex: i + 1 }}
            >
              <article
                className={`pilha-cartao relative flex flex-col gap-3 overflow-hidden rounded-[22px] border bg-surface p-5 ${
                  destaque3d
                    ? 'border-accent/45 shadow-[0_20px_44px_-26px_rgba(255,85,0,0.42)]'
                    : 'border-line'
                }`}
                style={
                  destaque3d
                    ? {
                        backgroundImage:
                          'radial-gradient(125% 85% at 100% 0%, color-mix(in oklab, var(--accent) 13%, transparent), transparent 60%)',
                      }
                    : undefined
                }
              >
                {destaque3d && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-x-6 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-accent/80 to-transparent"
                  />
                )}
                <div className="flex items-center justify-between gap-2 font-mono text-[0.72rem] text-muted">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-ink">
                      <span
                        aria-hidden
                        className={`size-2 rounded-full ${corStatus[p.status]} ${p.demo === 'poco' ? 'animate-pulse shadow-[0_0_8px_var(--accent)]' : ''}`}
                      />
                      {p.status}
                    </span>
                    {destaque3d && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-accent/35 bg-accent/12 px-2 py-0.5 text-[0.64rem] font-semibold tracking-wider text-accent-ink uppercase">
                        {premiado ? <Award aria-hidden size={10} /> : <Box aria-hidden size={10} />}
                        {premiado ? 'Premiado · 3D' : '3D ao vivo'}
                      </span>
                    )}
                  </div>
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
                {p.demo &&
                  (destaque3d ? (
                    <button
                      type="button"
                      onClick={() => setDemo(p.demo!)}
                      className="ripple cta-destaque group mt-1.5 flex min-h-14 items-center justify-between gap-3 rounded-xl bg-accent px-3.5 py-2.5 text-left text-on-accent shadow-[0_12px_28px_-12px_rgba(255,85,0,0.72)] transition duration-200 hover:brightness-105 active:scale-[0.98]"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden
                          className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#111113]/14 text-[#111113] ring-1 ring-[#111113]/12"
                        >
                          {premiado ? <Layers size={18} strokeWidth={2.1} /> : <Box size={18} strokeWidth={2.1} />}
                        </span>
                        <span className="flex min-w-0 flex-col">
                          <span className="text-[0.94rem] font-semibold leading-snug tracking-[-0.01em]">{CTA_DEMO[p.demo].titulo}</span>
                          <span className="truncate text-[0.74rem] leading-snug text-[#111113]/78">{CTA_DEMO[p.demo].subtitulo}</span>
                        </span>
                      </span>
                      <span
                        aria-hidden
                        className="grid size-8 shrink-0 place-items-center rounded-full bg-[#111113] text-[#f4f1ea] transition-transform duration-300 group-hover:scale-105"
                      >
                        <ArrowUpRight size={15} className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDemo(p.demo!)}
                      className="ripple group mt-1 flex min-h-14 items-center justify-between gap-3 rounded-xl bg-ink px-4 py-2.5 text-left text-bg transition active:scale-[0.98]"
                    >
                      <span className="flex items-center gap-3">
                        <FlaskConical aria-hidden size={18} className="shrink-0 text-accent" />
                        <span className="flex flex-col">
                          <span className="text-[0.92rem] font-medium leading-snug">{CTA_DEMO[p.demo].titulo}</span>
                          <span className="text-[0.76rem] leading-snug opacity-70">{CTA_DEMO[p.demo].subtitulo}</span>
                        </span>
                      </span>
                      <ArrowUpRight aria-hidden size={17} className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                    </button>
                  ))}
                <span aria-hidden className="pilha-sombra pointer-events-none absolute inset-0 rounded-[22px] bg-panel" />
              </article>
            </li>
          )
        })}
      </ol>
      <Folha aberta={demo !== null} titulo={demo ? TITULO_DEMO[demo] : ''} aoFechar={fechar}>
        <p className="mb-3.5 flex gap-2 rounded-xl bg-sunken px-3 py-2.5 text-[0.78rem] leading-snug text-muted">
          <Info aria-hidden size={15} className="mt-0.5 shrink-0 text-accent-ink" />
          <span>
            {demo === 'poco' ? (
              <>
                <strong className="font-semibold text-ink">Demonstração interativa 3D</strong> — poço offshore vertical de 4.650 m (LDA 2.100 m), com
                física hidráulico-volumétrica de referência e sem dados proprietários da pesquisa.
              </>
            ) : demo === 'adoue' ? (
              <>
                <strong className="font-semibold text-ink">Teardown 3D do artigo premiado (13º PDPetro)</strong> — poço Adoue 1H (intervalo Cline,
                7.136–7.422 ft), reproduzindo as etapas metodológicas, curvas e métricas OOF publicadas.
              </>
            ) : (
              <>
                <strong className="font-semibold text-ink">Isto é só uma amostra.</strong> Um exemplo simplificado para mostrar a ideia do projeto,
                com cálculos básicos. Não é o produto final e não usa o código nem os dados da pesquisa.
              </>
            )}
          </span>
        </p>
        {demo === 'poco' && <DemoPoco />}
        {demo === 'adoue' && <DemoAdoue />}
        {demo === 'geoquimica' && <DemoGeoquimica />}
      </Folha>
    </Secao>
  )
}
