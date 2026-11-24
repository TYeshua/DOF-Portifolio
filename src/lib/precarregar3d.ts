import trofeuGlbUrl from '../assets/trofeu-13-pdpetro.glb?url'

// Pré-carrega os módulos 3D pesados (Three.js, troféu .glb e simulador offshore)
// durante a animação inicial da tela de abertura para evitar travamentos ao rolar ou expandir.
let promessaPreload: Promise<void> | null = null

export function precarregarModelos3D(): Promise<void> {
  if (promessaPreload) return promessaPreload

  const tarefas = Promise.allSettled([
    import('./cenaTrofeu'),
    import('./cenaSimuladorPoco'),
    import('./cenaAdoue1H'),
    typeof fetch !== 'undefined' ? fetch(trofeuGlbUrl).then((r) => r.arrayBuffer()).catch(() => undefined) : Promise.resolve(),
  ]).then(() => undefined)

  // Limite de segurança: nunca trava a abertura em conexões muito lentas
  const limite = new Promise<void>((ok) => setTimeout(ok, 4200))
  promessaPreload = Promise.race([tarefas, limite])
  return promessaPreload
}
