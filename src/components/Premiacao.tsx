import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ExternalLink } from 'lucide-react'
import trofeuGlbUrl from '../assets/trofeu-13-pdpetro.glb?url'
import { premiacao } from '../data'
import type { CenaTrofeu } from '../lib/cenaTrofeu'
import { Folha } from './Folha'
import { Galeria } from './Galeria'
import { BotaoCopiar, Contador, Opcao, Painel, Secao } from './ui'

type AbaPremiacao = 'poster' | 'certificado'

const baseUrl = import.meta.env.BASE_URL
const urlDoc = (caminho: string) => `${baseUrl}${caminho.replace(/^\//, '')}`

// O troféu é a seção inteira: sem cartão, sem fundo, ocupando a largura da tela.
// Ele aparece pontilhado (ver lib/ditherTrofeu.ts) e ganha cor onde o dedo passa.
// Abaixo, um único botão discreto para quem quiser ler sobre o trabalho.
export function Premiacao() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const cenaRef = useRef<CenaTrofeu | null>(null)
  const [carregado, setCarregado] = useState(false)
  const [aba, setAba] = useState<AbaPremiacao | null>(null)

  const fechar = useCallback(() => setAba(null), [])

  useEffect(() => {
    let vivo = true
    import('../lib/cenaTrofeu').then(({ criarCenaTrofeu }) => {
      if (!vivo || !canvasRef.current) return
      try {
        cenaRef.current = criarCenaTrofeu(canvasRef.current, trofeuGlbUrl, {
          pontilhado: true,
          aoCarregar: () => setCarregado(true),
        })
      } catch {
        setCarregado(true)
      }
    })
    return () => {
      vivo = false
      cenaRef.current?.destruir()
      cenaRef.current = null
    }
  }, [])

  return (
    <Secao id="premiacao" rotulo="Premiação · 13º PDPetro" nota="São Luís · nov/2026" titulo="Destaque científico em pôster">
      <div className="revela relative -mx-4 -mt-2">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label="Troféu de Destaque Científico do 13º PDPetro em 3D, desenhado em pontos. Arraste para girar e revelar as cores; toque para uma onda de cor."
          className="block h-[min(72svh,600px)] min-h-[420px] w-full cursor-grab touch-pan-y select-none [image-rendering:pixelated] active:cursor-grabbing"
        />
        {!carregado && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-[0.85rem] text-muted">Carregando o troféu…</div>
        )}
      </div>

      <button
        type="button"
        onClick={() => setAba('poster')}
        aria-haspopup="dialog"
        className="group -mt-3 inline-flex min-h-11 items-center gap-1.5 self-center rounded-full px-3 text-[0.84rem] text-muted transition-colors hover:text-ink active:text-ink"
      >
        Sobre o trabalho premiado
        <ArrowUpRight aria-hidden size={15} className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </button>

      <Folha aberta={aba !== null} titulo={aba === 'certificado' ? 'Certificado de premiação' : 'Pôster premiado'} aoFechar={fechar}>
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Escolher documento">
            <Opcao ativo={aba === 'poster'} onClick={() => setAba('poster')}>
              Pôster
            </Opcao>
            <Opcao ativo={aba === 'certificado'} onClick={() => setAba('certificado')}>
              Certificado
            </Opcao>
          </div>

          {aba === 'poster' && (
            <>
              <div className="flex flex-col gap-2">
                <p className="font-mono text-[0.72rem] text-muted">
                  1º autor · {premiacao.edicao} · {premiacao.local} · nov/2026
                </p>
                <h3 className="display text-[1.2rem] leading-[1.2]">{premiacao.titulo}</h3>
                <p className="text-[0.92rem] leading-relaxed text-muted">{premiacao.resumo}</p>
                <p className="text-[0.86rem] leading-relaxed text-muted">Troféu de Destaque Científico (modalidade pôster) no {premiacao.congresso}.</p>
              </div>

              <div className="grid grid-cols-3 border-y border-line">
                {premiacao.poster.numeros.map((n, k) => (
                  <div key={n.rotulo} className={`flex min-w-0 flex-col gap-1 py-3 ${k > 0 ? 'border-l border-line pl-3' : 'pr-3'}`}>
                    <span className="display tabular text-[1.3rem] leading-none">
                      <Contador valor={n.valor} ativo={aba === 'poster'} />
                    </span>
                    <span className="text-[0.72rem] leading-snug text-muted">{n.rotulo}</span>
                  </div>
                ))}
              </div>

              <Galeria titulo="Pôster · 13º PDPetro" telas={premiacao.poster.telas} ativo={aba === 'poster'} altura={300} />

              <a
                href={urlDoc(premiacao.poster.pdfUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-[0.92rem] font-medium transition active:scale-[0.98]"
              >
                <ExternalLink aria-hidden size={16} />
                Abrir o pôster em PDF
              </a>

              <div className="flex flex-col">
                <Painel titulo="Como foi feito" resumo="Seis etapas, do testemunho ao perfil contínuo">
                  <ol className="flex flex-col">
                    {premiacao.poster.etapas.map((item) => (
                      <li key={item.etapa} className="flex flex-col gap-0.5 border-t border-line py-2.5 first:border-t-0 first:pt-0">
                        <span className="text-[0.88rem] font-medium">{item.etapa}</span>
                        <span className="text-[0.84rem] leading-snug text-muted">{item.detalhe}</span>
                      </li>
                    ))}
                  </ol>
                </Painel>
                <Painel titulo="Desempenho fora da amostra" resumo="R², MAE e RMSE com faixa de exclusão de 10 ft">
                  <table className="w-full text-left text-[0.76rem]">
                    <thead className="border-b border-line text-[0.74rem] text-muted">
                      <tr>
                        <th className="py-2 pr-2 font-normal">Parâmetro</th>
                        <th className="py-2 pr-2 text-right font-normal">n</th>
                        <th className="py-2 pr-2 text-right font-normal">R²</th>
                        <th className="py-2 pr-2 text-right font-normal">MAE</th>
                        <th className="py-2 text-right font-normal">RMSE</th>
                      </tr>
                    </thead>
                    <tbody className="font-mono">
                      {premiacao.poster.tabela.map((lin) => (
                        <tr key={lin.parametro} className="border-b border-line/60">
                          <td className="py-2.5 pr-2 font-sans">{lin.parametro}</td>
                          <td className="tabular whitespace-nowrap py-2.5 pr-2 text-right text-muted">{lin.n}</td>
                          <td className="tabular whitespace-nowrap py-2.5 pr-2 text-right">{lin.r2}</td>
                          <td className="tabular whitespace-nowrap py-2.5 pr-2 text-right text-muted">{lin.mae}</td>
                          <td className="tabular whitespace-nowrap py-2.5 text-right text-muted">{lin.rmse}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="text-[0.86rem] leading-relaxed text-muted">{premiacao.poster.conclusao}</p>
                </Painel>
                <Painel titulo="Autores e afiliação">
                  <p className="text-[0.88rem] leading-relaxed">{premiacao.autores}</p>
                  <p className="text-[0.82rem] leading-relaxed text-muted">{premiacao.afiliacao}</p>
                </Painel>
              </div>
            </>
          )}

          {aba === 'certificado' && (
            <>
              <div className="flex flex-col gap-2">
                <p className="font-mono text-[0.72rem] text-muted">
                  ABPG · {premiacao.edicao} · {premiacao.periodo}
                </p>
                <h3 className="text-[1rem] font-medium leading-snug">{premiacao.certificado.titulo}</h3>
              </div>

              <Galeria titulo="Certificado de trabalho premiado" telas={[premiacao.certificado.tela]} ativo={aba === 'certificado'} altura={240} />

              <div className="flex flex-col gap-1 border-y border-line py-3">
                <span className="text-[0.8rem] text-muted">Código de validação na ABPG</span>
                <div className="flex items-center justify-between gap-2">
                  <span className="select-all font-mono text-[0.95rem]">{premiacao.certificado.token}</span>
                  <BotaoCopiar texto={premiacao.certificado.token} rotulo="código de validação" />
                </div>
                <a
                  href={premiacao.certificado.validadorUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 w-fit items-center gap-1 text-[0.86rem] font-medium underline decoration-line underline-offset-4 hover:decoration-accent"
                >
                  Validar no site da ABPG
                  <ArrowUpRight aria-hidden size={14} />
                </a>
              </div>

              <a
                href={urlDoc(premiacao.certificado.pdfUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-[0.92rem] font-medium transition active:scale-[0.98]"
              >
                <ExternalLink aria-hidden size={16} />
                Abrir o certificado em PDF
              </a>
            </>
          )}
        </div>
      </Folha>
    </Secao>
  )
}
