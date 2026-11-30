import { useCallback, useState } from 'react'
import { ArrowUpRight, ChevronDown, ExternalLink, FileCheck2 } from 'lucide-react'
import { certificadosAutoria, coautorias, competencias, idiomas, producao, type CertificadoAutoria } from '../data'
import { Folha } from './Folha'
import { Galeria } from './Galeria'
import { BotaoCopiar, Secao } from './ui'

const baseUrl = import.meta.env.BASE_URL
const urlDoc = (caminho: string) => `${baseUrl}${caminho.replace(/^\//, '')}`

export function Producao() {
  const [certAtivo, setCertAtivo] = useState<CertificadoAutoria | null>(null)
  const fechar = useCallback(() => setCertAtivo(null), [])

  const abrirPorId = (id: string) => {
    const c = certificadosAutoria.find((x) => x.id === id)
    if (c) setCertAtivo(c)
  }

  return (
    <Secao id="producao" rotulo="Produção e certificados" titulo="Registro, publicações e certificados">
      <ul className="flex flex-col">
        {producao.map((p) => (
          <li key={p.titulo} className="revela flex flex-col gap-1.5 border-t border-line py-5">
            <div className="flex items-baseline justify-between gap-3">
              <span className={`font-mono text-[0.72rem] ${p.tipo.startsWith('Trabalho premiado') ? 'text-accent-ink' : 'text-muted'}`}>{p.tipo}</span>
              <span className="tabular font-mono text-[0.78rem] text-muted">{p.ano}</span>
            </div>
            <h3 className="text-[1rem] font-semibold leading-snug">{p.titulo}</h3>
            <p className="text-[0.85rem] text-muted">{p.autores}</p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <p className="text-[0.85rem] text-muted">{p.onde}</p>
              {p.certificadoId && (
                <button
                  type="button"
                  onClick={() => abrirPorId(p.certificadoId!)}
                  className="inline-flex min-h-11 items-center gap-1.5 text-[0.86rem] font-medium underline decoration-line underline-offset-4 transition hover:decoration-accent active:opacity-70"
                >
                  <FileCheck2 aria-hidden size={13} />
                  Ver certificado
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <details className="group rounded-xl border border-line bg-surface">
        <summary className="flex min-h-13 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[0.95rem] [&::-webkit-details-marker]:hidden">
          <span>{coautorias.resumo}</span>
          <ChevronDown aria-hidden size={20} className="shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <ul className="flex flex-col gap-3 border-t border-line px-4 py-4 text-[0.88rem] text-muted">
          {coautorias.itens.map((t) => (
            <li key={t} className="justo">
              {t}
            </li>
          ))}
        </ul>
      </details>

      {/* Folha para inspecionar os certificados de Autor e Coautor */}
      <Folha
        aberta={certAtivo !== null}
        titulo={certAtivo ? `Certificado · ${certAtivo.papel}` : 'Certificado'}
        aoFechar={fechar}
      >
        {certAtivo && (
          <div className="flex flex-col gap-5">
            {/* Alternador rápido entre Autor e Coautor */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-line bg-sunken p-1" role="tablist" aria-label="Escolher certificado">
              {certificadosAutoria.map((c) => {
                const ativo = c.id === certAtivo.id
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={ativo}
                    onClick={() => setCertAtivo(c)}
                    className={`flex min-h-10 items-center justify-center gap-1.5 rounded-lg text-[0.84rem] font-semibold transition ${
                      ativo ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
                    }`}
                  >
                    <span>{c.papel}</span>
                    <span className="font-mono text-[0.7rem] opacity-70">({c.codigo})</span>
                  </button>
                )
              })}
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="font-mono text-[0.72rem] text-muted">
                {certAtivo.rotuloPapel} · {certAtivo.evento}
              </span>
              <h3 className="text-[0.98rem] font-semibold leading-snug">{certAtivo.titulo}</h3>
              <p className="text-[0.83rem] text-muted">Autores: {certAtivo.autores}</p>
              <p className="font-mono text-[0.76rem] text-muted">
                Modalidade: {certAtivo.modalidade} · Cód. {certAtivo.codigo} · Apresentação: {certAtivo.data} · {certAtivo.local}
              </p>
              {certAtivo.destaque && (
                <p className="mt-1 text-[0.84rem] text-accent-ink">{certAtivo.destaque}</p>
              )}
            </div>

            <Galeria
              key={certAtivo.id}
              titulo={`Certificado · ${certAtivo.papel}`}
              telas={[certAtivo.tela]}
              ativo={certAtivo !== null}
              altura={240}
            />

            <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col">
                  <span className="font-mono text-[0.7rem] uppercase tracking-wider text-muted">Token de validação ABPG</span>
                  <span className="select-all font-mono text-[0.95rem]">{certAtivo.token}</span>
                </div>
                <BotaoCopiar texto={certAtivo.token} rotulo="token de validação" />
              </div>
              <div className="flex items-center justify-between border-t border-line pt-2 text-[0.76rem] text-muted">
                <span>Emissão: {certAtivo.emissao}</span>
                <a
                  href={certAtivo.validadorUrl}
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
              href={urlDoc(certAtivo.pdfUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-[0.92rem] font-medium transition active:scale-[0.98]"
            >
              <ExternalLink aria-hidden size={17} />
              Abrir PDF original do certificado ({certAtivo.papel})
            </a>
          </div>
        )}
      </Folha>
    </Secao>
  )
}

export function Competencias() {
  return (
    <Secao id="competencias" rotulo="Competências" titulo="Ferramentas do dia a dia">
      <div className="flex flex-col">
        {competencias.map((g) => (
          <div key={g.grupo} className="revela flex flex-col gap-3 border-t border-line py-5">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-[0.95rem] font-semibold">{g.grupo}</h3>
            </div>
            <ul className="flex flex-wrap gap-1.5">
              {g.itens.map((item) => (
                <li
                  key={item}
                  className="rounded-full border border-line bg-surface px-3 py-1 text-[0.86rem] transition-colors duration-300 hover:border-accent hover:text-accent-ink"
                >
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div className="revela flex flex-col gap-1 border-y border-line py-5">
          <h3 className="text-[0.95rem] font-semibold">Idiomas</h3>
          <p className="text-[0.92rem] text-muted">{idiomas}</p>
        </div>
      </div>
    </Secao>
  )
}
