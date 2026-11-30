// Montagem mecânica: o verso do cartão se parte numa grade de placas que destravam,
// viram como as plaquetas de um painel de aeroporto enquanto viajam e se encaixam,
// linha a linha, no lugar exato da folha que vai abrir. Ao encaixar, cada placa deixa
// uma costura laranja rápida. Só então a folha aparece e as placas somem por baixo dela.
//
// Usa só transform e opacity (Web Animations API), que rodam fora da thread principal.

const COLUNAS = 4
const LINHAS = 6
const DURACAO = 560 // ms de cada placa
const ATRASO_LINHA = 46 // ms: as linhas encaixam de cima para baixo, como uma prensa
const ATRASO_COLUNA = 14
const CURVA = 'cubic-bezier(0.65, 0, 0.35, 1)'

export type Montagem = { terminou: Promise<void>; desfazer: () => void }

export function montar(origem: DOMRect, destino: DOMRect, opcoes: { raioDestino?: number } = {}): Montagem {
  const camada = document.createElement('div')
  camada.setAttribute('aria-hidden', 'true')
  Object.assign(camada.style, { position: 'fixed', inset: '0', zIndex: '59', pointerEvents: 'none' })
  document.body.appendChild(camada)

  const css = getComputedStyle(document.documentElement)
  const fundo = css.getPropertyValue('--bg').trim()
  const superficie = css.getPropertyValue('--surface').trim()
  const linha = css.getPropertyValue('--line').trim()
  const acento = css.getPropertyValue('--accent').trim()

  const tw = destino.width / COLUNAS
  const th = destino.height / LINHAS
  const ow = origem.width / COLUNAS
  const oh = origem.height / LINHAS
  const cx = COLUNAS / 2 - 0.5
  const cy = LINHAS / 2 - 0.5
  const animacoes: Animation[] = []

  for (let r = 0; r < LINHAS; r++) {
    for (let c = 0; c < COLUNAS; c++) {
      const placa = document.createElement('div')
      const raio = (canto: boolean, valor = 0) => (canto ? `${valor}px` : '0')
      const rd = opcoes.raioDestino ?? 26
      Object.assign(placa.style, {
        position: 'absolute',
        left: `${destino.left + c * tw}px`,
        top: `${destino.top + r * th}px`,
        width: `${tw + 0.5}px`,
        height: `${th + 0.5}px`,
        transformOrigin: '0 0',
        background: fundo,
        boxShadow: `inset 0 0 0 1px ${linha}`,
        borderTopLeftRadius: raio(r === 0 && c === 0, rd),
        borderTopRightRadius: raio(r === 0 && c === COLUNAS - 1, rd),
        backfaceVisibility: 'hidden',
        willChange: 'transform',
      })
      camada.appendChild(placa)

      // Posição de partida: a mesma fatia, dentro do retângulo do cartão
      const dx = origem.left + c * ow - (destino.left + c * tw)
      const dy = origem.top + r * oh - (destino.top + r * th)
      const sx = ow / tw
      const sy = oh / th
      // Ao destravar, cada placa se afasta um pouco do centro do cartão (abre as frestas)
      const fx = (c - cx) * 5
      const fy = (r - cy) * 5
      const lado = (r + c) % 2 === 0 ? 1 : -1

      const atraso = r * ATRASO_LINHA + c * ATRASO_COLUNA
      animacoes.push(
        placa.animate(
          [
            { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, background: superficie, boxShadow: `inset 0 0 0 1px ${linha}`, offset: 0 },
            {
              transform: `translate(${dx + fx}px, ${dy + fy}px) scale(${sx * 0.88}, ${sy * 0.88})`,
              background: superficie,
              offset: 0.2,
            },
            {
              transform: `translate(${dx * 0.4}px, ${dy * 0.4}px) perspective(700px) rotateX(${lado * 88}deg) scale(${(sx + 1) / 2}, ${(sy + 1) / 2})`,
              boxShadow: `inset 0 0 0 1px ${linha}`,
              offset: 0.62,
            },
            // A costura laranja só no instante do encaixe
            { transform: 'none', boxShadow: `inset 0 0 0 1px ${linha}`, offset: 0.86 },
            { transform: 'none', boxShadow: `inset 0 0 0 1px ${acento}`, offset: 0.93 },
            { transform: 'none', background: fundo, boxShadow: `inset 0 0 0 1px ${linha}`, offset: 1 },
          ],
          { duration: DURACAO, delay: atraso, easing: CURVA, fill: 'both' },
        ),
      )
    }
  }

  const terminou = Promise.all(animacoes.map((a) => a.finished)).then(() => undefined)

  return {
    terminou,
    // A folha já apareceu por baixo: as placas somem num instante e a camada é removida
    desfazer() {
      const saida = camada.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' })
      saida.finished.then(() => camada.remove(), () => camada.remove())
    },
  }
}
