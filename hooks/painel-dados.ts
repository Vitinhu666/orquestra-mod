import type { Agente, Fase, Fluxo, Planejada, Tarefa } from '../types'

// "Edit app.ts", "Bash npm test": o que a chamada de ferramenta faz, curto.
export function resumirAcao(tool: string, args: Record<string, unknown>): string {
  const texto = (v: unknown) => (typeof v === 'string' ? v : '')
  const caminho = texto(args.file_path) || texto(args.notebook_path) || texto(args.path)
  const detalhe = caminho ? (caminho.split(/[\\/]/).pop() ?? caminho) : texto(args.command) || texto(args.pattern) || texto(args.description) || texto(args.query)
  const curto = detalhe.replace(/\s+/g, ' ').trim()
  return curto ? `${tool} ${curto.length > 36 ? `${curto.slice(0, 35)}…` : curto}` : tool
}

export function duracao(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  const mm = Math.floor(s / 60)
  return s < 3600 ? `${mm}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 3600)}h${String(mm % 60).padStart(2, '0')}`
}

// Barra de texto: parte cheia e parte vazia.
export function barra(fracao: number, largura: number): string {
  const n = Math.max(1, largura)
  const cheio = Math.round(Math.max(0, Math.min(1, fracao)) * n)
  return '█'.repeat(cheio) + '░'.repeat(n - cheio)
}

// A lista do TodoWrite do modelo principal vira a lista de tarefas do painel.
export function lerTodos(todos: unknown): Tarefa[] {
  if (!Array.isArray(todos)) return []
  return todos
    .map((t): Tarefa | null => {
      const o = t as { content?: unknown; activeForm?: unknown; status?: unknown }
      const texto = typeof o.content === 'string' ? o.content : typeof o.activeForm === 'string' ? o.activeForm : ''
      if (!texto) return null
      const status = o.status === 'completed' ? 'feita' : o.status === 'in_progress' ? 'andamento' : 'pendente'
      return { texto: texto.slice(0, 80), status }
    })
    .filter((t): t is Tarefa => t !== null)
    .slice(0, 20)
}

// Cada tarefa pesa igual; a que está em andamento conta meia. Honesto: não há porcentagem real dentro de uma tarefa.
export function progressoTarefas(tarefas: Tarefa[]): { feitas: number; total: number; fracao: number; faltam: number } {
  const total = tarefas.length
  const feitas = tarefas.filter(t => t.status === 'feita').length
  const andamento = tarefas.filter(t => t.status === 'andamento').length
  return { feitas, total, fracao: total ? (feitas + andamento * 0.5) / total : 0, faltam: total - feitas }
}

export function fracaoTarefa(t: Tarefa): number {
  return t.status === 'feita' ? 1 : t.status === 'andamento' ? 0.5 : 0
}

// A conversa principal no topo, depois quem está rodando, depois quem terminou por último.
export function agentesParaMostrar(lista: Agente[], max = 8): Agente[] {
  const peso = (a: Agente) => (a.id === 'principal' ? 0 : a.status === 'rodando' ? 1 : 2)
  return [...lista].sort((a, b) => peso(a) - peso(b) || (b.fim ?? b.inicio) - (a.fim ?? a.inicio)).slice(0, max)
}

// ---------------------------------------------------------------------------
// O plano da conversa (ferramenta progress), adaptado do mod savvy-progress (MIT).

export const NIVEIS_TAREFA = ['light', 'medium', 'careful', 'heavy'] as const
// Que nível da orquestra atende cada nível de tarefa (1 a 9, como em NIVEIS no register.ts).
export const NIVEL_DA_TAREFA: Record<string, number> = { light: 2, medium: 5, careful: 8, heavy: 9 }
export const FASES: readonly Fase[] = ['plan', 'design', 'delegate', 'review', 'close']
const MAX_TAREFAS = 200
const MAX_TITULO = 120

export type ProgressoEntrada = {
  title?: string
  total?: number
  done?: number
  phase?: Fase
  finished?: boolean
  tasks?: { title?: string; tier?: string; after?: number[] }[]
}

export const cortar = (s: string, max: number): string => (s.length > max ? `${s.slice(0, Math.max(1, max - 1))}…` : s)
export const norm = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const fluxoVazio = (): Fluxo => ({ titulo: 'Tarefas', total: 0, feitas: 0, fase: 'plan', fim: false, tarefas: [] })

function limparTarefas(tasks: ProgressoEntrada['tasks']): Planejada[] | undefined {
  return tasks
    ?.filter(t => t.title?.trim())
    .slice(0, MAX_TAREFAS)
    .map(t => {
      const nivel = (t.tier ?? '').trim().toLowerCase()
      return {
        titulo: cortar((t.title ?? '').trim(), MAX_TITULO),
        nivel: (NIVEIS_TAREFA as readonly string[]).includes(nivel) ? nivel : '',
        depois: (t.after ?? []).filter(n => Number.isInteger(n) && n > 0).slice(0, 20),
      }
    })
}

// Um título novo (ou um plano já fechado) começa do zero: nunca herda contadores de outro plano.
export const planoNovo = (prev: Fluxo | null, entrada: ProgressoEntrada): boolean =>
  !prev || prev.fim || (entrada.title !== undefined && cortar(entrada.title.trim(), MAX_TITULO) !== prev.titulo)

export function mesclarFluxo(prev: Fluxo | null, entrada: ProgressoEntrada): Fluxo {
  const base = planoNovo(prev, entrada) || !prev ? fluxoVazio() : { ...fluxoVazio(), ...prev }
  const tarefas = limparTarefas(entrada.tasks) ?? base.tarefas
  const total = Math.min(MAX_TAREFAS, Math.max(0, Math.round(entrada.total ?? (entrada.tasks ? tarefas.length : base.total))))
  const feitas = Math.min(total, Math.max(0, Math.round(entrada.done ?? base.feitas)))
  const fase = entrada.phase && FASES.includes(entrada.phase) ? entrada.phase : base.fase
  return {
    titulo: cortar(entrada.title?.trim() || base.titulo, MAX_TITULO),
    total,
    feitas,
    fase: entrada.finished ? 'close' : fase,
    fim: entrada.finished === true,
    tarefas,
  }
}

// O plano que o painel mostra: o do modelo (progress) ou, sem ele, o da lista de tarefas (TodoWrite).
export function fluxoEfetivo(fluxo: Fluxo | null, tarefas: Tarefa[]): Fluxo | null {
  if (fluxo) return fluxo
  if (!tarefas.length) return null
  const p = progressoTarefas(tarefas)
  return { titulo: 'Tarefas', total: p.total, feitas: p.feitas, fase: 'delegate', fim: p.faltam === 0, tarefas: [] }
}

export function rotuloFluxo(f: Fluxo): string {
  if (f.fim) return 'Pronto'
  if (f.fase === 'plan' || !f.total) return 'Plano'
  if (f.fase === 'design') return 'Desenho'
  return `${f.fase === 'review' ? 'Revisão' : 'Tarefas'} ${f.feitas}/${f.total}`
}

export const fracaoFluxo = (f: Fluxo): number => (f.fim ? 1 : f.total ? f.feitas / f.total : 0)

// Uma linha de tarefa para o painel: o que está planejado e ainda não virou um agente.
export type Linha = { n: number; titulo: string; nivel: string; depois: number[]; estado: 'feita' | 'andamento' | 'pendente' }

export function linhasPlanejadas(fluxo: Fluxo | null, tarefas: Tarefa[], agentes: Agente[]): Linha[] {
  if (fluxo?.fim) return []
  if (fluxo && fluxo.tarefas.length) {
    const comecou = new Set(agentes.map(a => norm(a.nome)))
    return fluxo.tarefas
      .map((t, i): Linha => ({ n: i + 1, titulo: t.titulo, nivel: t.nivel, depois: t.depois, estado: 'pendente' }))
      .filter(l => !comecou.has(norm(l.titulo)))
  }
  return tarefas.map((t, i): Linha => ({ n: i + 1, titulo: t.texto, nivel: '', depois: [], estado: t.status }))
}

// A janela de contexto do modelo: Haiku 4.5 e os Claude 3 têm 200 mil; os demais, 1 milhão.
export const janelaDe = (modelo: string): number => (/haiku-4|claude-3/i.test(modelo) ? 200_000 : 1_000_000)
