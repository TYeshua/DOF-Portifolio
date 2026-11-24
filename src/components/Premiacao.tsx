import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Award, BookOpen, Download, ExternalLink, FileCheck2, Layers, RotateCw, Sparkles } from 'lucide-react'
import trofeuGlbUrl from '../assets/trofeu-13-pdpetro.glb?url'
import { premiacao } from '../data'
import type { CenaTrofeu, VistaTrofeu } from '../lib/cenaTrofeu'
import { Folha } from './Folha'
import { Galeria } from './Galeria'
import { BotaoCopiar, Contador, Secao } from './ui'

type AbaPremiacao = 'poster' | 'certificado'

const baseUrl = import.meta.env.BASE_URL
const urlDoc = (caminho: string) => `${baseUrl}${caminho.replace(/^\//, '')}`

const BOTOES_VISTA: { id: VistaTrofeu; rotulo: string }[] = [
  { id: 'frente', rotulo: 'Frente' },
  { id: 'tresQuartos', rotulo: '3/4' },
  { id: 'perfil', rotulo: 'Perfil' },
  { id: 'traseira', rotulo: 'Verso' },
]

export function Premiacao() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const cenaRef = useRef<CenaTrofeu | null>(null)
  const [carregado, setCarregado] = useState(false)
  const [explodido, setExplodido] = useState(false)
  const [vistaAtiva, setVistaAtiva] = useState<VistaTrofeu>('frente')
  const [menuTrofeu, setMenuTrofeu] = useState(false)
  const [abaAberta, setAbaAberta] = useState<AbaPremiacao | null>(null)

  const aoInteragirTrofeu = useCallback(() => {
    setMenuTrofeu((v) => !v)
  }, [])

  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    let vivo = true
    import('../lib/cenaTrofeu').then(({ criarCenaTrofeu }) => {
      if (!vivo || !canvasRef.current) return
      try {
        cenaRef.current = criarCenaTrofeu(canvasRef.current, trofeuGlbUrl, {
          aoInteragir: aoInteragirTrofeu,
          aoCarregar: () => setCarregado(true),
          aoMudarExplodido: (ativo) => setExplodido(ativo),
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
  }, [aoInteragirTrofeu])

  const abrirAba = (aba: AbaPremiacao) => {
    setMenuTrofeu(false)
    setAbaAberta(aba)
  }

  const fecharFolha = useCallback(() => setAbaAberta(null), [])

  return (
    <Secao id="premiacao" rotulo="Premiação · 13º PDPetro" nota={`Cód. ${premiacao.codigo} · 2026`} titulo="Destaque científico em pôster">
      <p className="justo revela -mt-1 text-[0.97rem] text-muted">
        Trabalho laureado com o troféu de <strong className="font-semibold text-ink">Destaque Científico (Modalidade Pôster)</strong> no{' '}
        {premiacao.congresso}, em {premiacao.local}. Interaja com o troféu 3D ou use os botões abaixo para ler o banner e ver o certificado.
      </p>

      {/* Palco 3D interativo do Troféu (.glb) + Cartão de Destaque */}
      <div className="revela flex flex-col overflow-hidden rounded-[24px] border border-line bg-surface shadow-[0_18px_40px_-28px_rgba(0,0,0,0.6)]">
        {/* Vitrine escura do modelo 3D .glb */}
        <div
          className="relative flex flex-col overflow-hidden bg-panel text-on-panel"
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 38%, rgba(255, 85, 0, 0.16), rgba(0, 168, 70, 0.06) 42%, rgba(0, 82, 255, 0.05) 68%, transparent 85%)',
          }}
        >
          {/* Barra superior da vitrine 3D */}
          <div className="z-10 flex items-center justify-between gap-2 px-3.5 pt-3">
            <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-accent/40 bg-accent/15 px-2.5 py-1 font-mono text-[0.66rem] font-medium uppercase tracking-wider text-[#ff945e]">
              <Award aria-hidden size={12} className="shrink-0 text-accent" />
              Premiado · {premiacao.edicao}
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                aria-pressed={explodido}
                onClick={() => cenaRef.current?.alternarExplodido()}
                className={`ripple inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 font-mono text-[0.66rem] backdrop-blur transition active:scale-95 ${
                  explodido
                    ? 'border-accent bg-accent font-semibold text-on-accent'
                    : 'border-white/15 bg-white/8 text-on-panel/90 hover:border-accent/60'
                }`}
                title="Separar as camadas de acrílico e aço escovado (vista explodida)"
              >
                <Layers aria-hidden size={12} />
                {explodido ? 'Montar' : 'Camadas'}
              </button>
              <button
                type="button"
                onClick={() => cenaRef.current?.girar360()}
                className="ripple inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/8 px-2.5 font-mono text-[0.66rem] text-on-panel/90 backdrop-blur transition hover:border-accent/60 active:scale-95"
                title="Dar um giro completo de 360° no troféu"
              >
                <RotateCw aria-hidden size={12} />
                360°
              </button>
            </div>
          </div>

          {/* Canvas 3D do Troféu GLB (enquadramento limpo sem sobreposição na base espelhada) */}
          <div className="relative h-[380px] w-full select-none">
            <canvas
              ref={canvasRef}
              aria-label="Modelo 3D realista do troféu de Destaque Científico do 13º PDPetro. Arraste para girar ou toque para abrir o banner e o certificado."
              role="img"
              className="block size-full cursor-grab touch-pan-y active:cursor-grabbing"
            />

            {!carregado && (
              <div className="pointer-events-none absolute inset-0 grid place-items-center font-mono text-[0.75rem] text-on-panel/60">
                Carregando modelo 3D (.glb)…
              </div>
            )}

            {/* Menu rápido que surge ao tocar/interagir diretamente com o troféu 3D */}
            <div
              aria-hidden={!menuTrofeu}
              className={`absolute inset-x-3 bottom-3 z-20 flex flex-col gap-2 rounded-2xl border border-accent/50 bg-[#121215]/95 p-3 shadow-2xl backdrop-blur-md transition-all duration-300 ${
                menuTrofeu ? 'translate-y-0 scale-100 opacity-100' : 'pointer-events-none translate-y-3 scale-95 opacity-0'
              }`}
            >
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="inline-flex items-center gap-1.5 font-mono text-[0.72rem] text-[#ff884d]">
                  <Sparkles aria-hidden size={13} />
                  Troféu selecionado · O que deseja abrir?
                </span>
                <button
                  type="button"
                  onClick={() => setMenuTrofeu(false)}
                  className="rounded-md px-1.5 py-0.5 font-mono text-[0.68rem] text-on-panel/60 hover:text-on-panel"
                >
                  Fechar
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => abrirAba('poster')}
                  className="ripple flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-3 py-2 text-[0.84rem] font-semibold text-on-accent transition active:scale-95"
                >
                  <BookOpen aria-hidden size={16} />
                  Ler o banner
                </button>
                <button
                  type="button"
                  onClick={() => abrirAba('certificado')}
                  className="ripple flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-[0.84rem] font-semibold text-on-panel transition active:scale-95"
                >
                  <Award aria-hidden size={16} />
                  Ver certificado
                </button>
              </div>
            </div>
          </div>

          {/* Barra de ângulos de câmera (teardown) fora do palco 3D para manter a base espelhada 100% visível */}
          <div className="flex flex-col items-center gap-2 border-t border-white/10 bg-black/30 px-3.5 py-2.5">
            <div className="flex items-center gap-1 rounded-full border border-white/12 bg-white/5 p-1">
              {BOTOES_VISTA.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setVistaAtiva(v.id)
                    cenaRef.current?.irParaVista(v.id)
                  }}
                  className={`rounded-full px-3 py-1 font-mono text-[0.68rem] transition ${
                    vistaAtiva === v.id ? 'bg-white/18 font-semibold text-on-panel' : 'text-on-panel/65 hover:text-on-panel'
                  }`}
                >
                  {v.rotulo}
                </button>
              ))}
            </div>
            <p className="text-center font-mono text-[0.66rem] text-on-panel/65">
              Arraste para girar · Toque no troféu para abrir o banner ou o certificado
            </p>
          </div>

          {/* Botões principais de ação sob o palco do troféu */}
          <div className="grid grid-cols-2 gap-2.5 border-t border-white/10 bg-black/35 p-3.5">
            <button
              type="button"
              onClick={() => abrirAba('poster')}
              className="ripple flex min-h-12 items-center justify-center gap-2 rounded-xl bg-accent px-3 py-2.5 text-[0.88rem] font-semibold text-on-accent transition active:scale-[0.98]"
            >
              <BookOpen aria-hidden size={17} className="shrink-0" />
              <span>Ler o banner</span>
            </button>
            <button
              type="button"
              onClick={() => abrirAba('certificado')}
              className="ripple flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/8 px-3 py-2.5 text-[0.88rem] font-semibold text-on-panel transition hover:border-accent/60 active:scale-[0.98]"
            >
              <Award aria-hidden size={17} className="shrink-0 text-accent" />
              <span>Ver certificado</span>
            </button>
          </div>
        </div>

        {/* Detalhes do trabalho premiado */}
        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-center justify-between gap-2 font-mono text-[0.72rem] text-muted">
            <span className="text-accent-ink">{premiacao.distincao}</span>
            <span className="tabular">{premiacao.local} · nov/2026</span>
          </div>

          <h3 className="display text-[1.32rem] leading-[1.15]">{premiacao.titulo}</h3>

          <p className="text-[0.84rem] leading-snug text-muted">{premiacao.autores}</p>

          <p className="justo text-[0.94rem] leading-relaxed">{premiacao.resumo}</p>

          {/* Números de destaque do pôster */}
          <div className="grid grid-cols-3 rounded-xl border border-line bg-sunken/50">
            {premiacao.poster.numeros.map((n, k) => (
              <div key={n.rotulo} className={`flex min-w-0 flex-col gap-1 px-3 py-2.5 ${k > 0 ? 'border-l border-line' : ''}`}>
                <span className="display tabular text-[1.25rem] leading-none text-accent-ink">
                  <Contador valor={n.valor} />
                </span>
                <span className="text-[0.7rem] leading-tight text-muted">{n.rotulo}</span>
              </div>
            ))}
          </div>

          {/* Atalhos diretos para os PDFs originais */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[0.82rem]">
            <a
              href={urlDoc(premiacao.poster.pdfUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1.5 font-medium text-muted transition-colors hover:text-ink"
            >
              <Download aria-hidden size={14} className="text-accent-ink" />
              Baixar pôster (PDF)
              <ArrowUpRight aria-hidden size={13} />
            </a>
            <a
              href={urlDoc(premiacao.certificado.pdfUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1.5 font-medium text-muted transition-colors hover:text-ink"
            >
              <FileCheck2 aria-hidden size={14} className="text-accent-ink" />
              Certificado premiado (PDF)
              <ArrowUpRight aria-hidden size={13} />
            </a>
          </div>
        </div>
      </div>

      {/* Folha inferior com leitura completa do Banner (Pôster) e do Certificado de Premiação */}
      <Folha
        aberta={abaAberta !== null}
        titulo={abaAberta === 'certificado' ? 'Certificado de Premiação' : 'Banner Científico · 13º PDPetro'}
        aoFechar={fecharFolha}
      >
        <div className="flex flex-col gap-5">
          {/* Seletor de abas dentro da Folha para alternar entre o Banner e o Certificado */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-line bg-sunken p-1" role="tablist" aria-label="Visualizar premiação">
            <button
              type="button"
              role="tab"
              aria-selected={abaAberta === 'poster'}
              onClick={() => setAbaAberta('poster')}
              className={`flex min-h-10 items-center justify-center gap-2 rounded-lg text-[0.86rem] font-semibold transition ${
                abaAberta === 'poster' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              <BookOpen aria-hidden size={15} className={abaAberta === 'poster' ? 'text-accent-ink' : ''} />
              Pôster (Banner)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={abaAberta === 'certificado'}
              onClick={() => setAbaAberta('certificado')}
              className={`flex min-h-10 items-center justify-center gap-2 rounded-lg text-[0.86rem] font-semibold transition ${
                abaAberta === 'certificado' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              <Award aria-hidden size={15} className={abaAberta === 'certificado' ? 'text-accent-ink' : ''} />
              Certificado
            </button>
          </div>

          {abaAberta === 'poster' && (
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <span className="label text-accent-ink">
                  {premiacao.edicao} · Cód. {premiacao.codigo} · {premiacao.distincao}
                </span>
                <p className="text-[0.92rem] font-medium leading-snug">{premiacao.titulo}</p>
                <p className="text-[0.8rem] text-muted">{premiacao.afiliacao}</p>
              </div>

              {/* Galeria com o Banner completo e as Figuras 2 e 3 em alta resolução (toque para ampliar com zoom) */}
              <Galeria titulo="Pôster · 13º PDPetro" telas={premiacao.poster.telas} ativo={abaAberta === 'poster'} altura={300} />

              <a
                href={urlDoc(premiacao.poster.pdfUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="ripple flex min-h-12 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-[0.92rem] font-semibold text-on-accent transition active:scale-[0.98]"
              >
                <ExternalLink aria-hidden size={17} />
                Abrir PDF original do pôster em tela cheia
              </a>

              {/* Tabela de desempenho fora da amostra (OOF) extraída do pôster */}
              <div className="flex flex-col gap-2">
                <h3 className="text-[0.95rem] font-semibold">Desempenho fora da amostra (faixa de exclusão de 10 ft)</h3>
                <div className="overflow-hidden rounded-xl border border-line bg-surface">
                  <table className="w-full text-left text-[0.82rem]">
                    <thead className="border-b border-line bg-sunken font-mono text-[0.72rem] text-muted">
                      <tr>
                        <th className="px-3 py-2">Parâmetro</th>
                        <th className="px-2 py-2 text-right">n</th>
                        <th className="px-2 py-2 text-right">R²</th>
                        <th className="px-2 py-2 text-right">MAE</th>
                        <th className="px-3 py-2 text-right">RMSE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line font-mono text-[0.78rem]">
                      {premiacao.poster.tabela.map((lin) => (
                        <tr key={lin.parametro}>
                          <td className="px-3 py-2 font-sans font-medium text-ink">{lin.parametro}</td>
                          <td className="tabular px-2 py-2 text-right text-muted">{lin.n}</td>
                          <td className="tabular px-2 py-2 text-right font-semibold text-accent-ink">{lin.r2}</td>
                          <td className="tabular px-2 py-2 text-right">{lin.mae}</td>
                          <td className="tabular px-3 py-2 text-right text-muted">{lin.rmse}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Etapas da metodologia do pôster */}
              <div className="flex flex-col gap-2.5">
                <h3 className="text-[0.95rem] font-semibold">Material e métodos (poço Adoue 1H)</h3>
                <ul className="flex flex-col gap-2 text-[0.88rem]">
                  {premiacao.poster.etapas.map((item) => (
                    <li key={item.etapa} className="rounded-xl border border-line bg-surface px-3.5 py-2.5">
                      <span className="font-mono text-[0.75rem] font-semibold text-accent-ink">{item.etapa}</span>
                      <p className="mt-0.5 leading-snug text-muted">{item.detalhe}</p>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col gap-1.5 rounded-xl bg-sunken p-3.5">
                <h3 className="text-[0.88rem] font-semibold">Conclusão principal</h3>
                <p className="justo text-[0.86rem] leading-relaxed text-muted">{premiacao.poster.conclusao}</p>
              </div>
            </div>
          )}

          {abaAberta === 'certificado' && (
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <span className="label text-accent-ink">Premiação Científica · ABPG · {premiacao.edicao}</span>
                <p className="text-[0.95rem] font-medium leading-snug">{premiacao.certificado.titulo}</p>
                <p className="text-[0.82rem] text-muted">
                  Código do trabalho: <span className="font-mono text-ink">{premiacao.codigo}</span> · Período: {premiacao.periodo}
                </p>
              </div>

              {/* Imagem do Certificado com ampliação em tela cheia */}
              <Galeria
                titulo="Certificado de Trabalho Premiado"
                telas={[premiacao.certificado.tela]}
                ativo={abaAberta === 'certificado'}
                altura={240}
              />

              {/* Caixa de verificação de autenticidade ABPG */}
              <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="font-mono text-[0.7rem] uppercase tracking-wider text-muted">Token de validação ABPG</span>
                    <span className="select-all font-mono text-[0.95rem] font-semibold text-accent-ink">{premiacao.certificado.token}</span>
                  </div>
                  <BotaoCopiar texto={premiacao.certificado.token} rotulo="token de validação" />
                </div>
                <div className="flex items-center justify-between border-t border-line pt-2 text-[0.76rem] text-muted">
                  <span>Emissão: {premiacao.certificado.emissao}</span>
                  <a
                    href={premiacao.certificado.validadorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-accent"
                  >
                    Validar na ABPG
                    <ArrowUpRight aria-hidden size={13} />
                  </a>
                </div>
              </div>

              <a
                href={urlDoc(premiacao.certificado.pdfUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="ripple flex min-h-12 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-[0.92rem] font-semibold text-on-accent transition active:scale-[0.98]"
              >
                <ExternalLink aria-hidden size={17} />
                Abrir PDF do certificado de premiação
              </a>
            </div>
          )}
        </div>
      </Folha>
    </Secao>
  )
}
