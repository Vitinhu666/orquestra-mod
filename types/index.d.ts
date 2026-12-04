export type Esforco = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

export type Decisao = {
  nivel: number
  modelo: string
  esforco: Esforco
  motivo: string
  prompt: string
}

// Um agente da conversa (o principal ou um subagente), com o que ele gastou.
export type Agente = {
  id: string
  nome: string
  modelo: string
  status: 'rodando' | 'ok' | 'erro'
  acao: string
  ferramentas: number
  tokens: number
  usd: number
  inicio: number
  fim?: number
  // O tipo de subagente (Explore, general-purpose...), o esforço visto, a fantasia da tarefa planejada,
  // o contexto usado e, se o agente reporta, os passos dele.
  tipo?: string
  esforco?: string
  nivel?: string
  ctx?: number
  ctxMax?: number
  passosFeitos?: number
  passosTotal?: number
  passosNota?: string
}

// Uma tarefa da lista do modelo (TodoWrite).
export type Tarefa = { texto: string; status: 'pendente' | 'andamento' | 'feita' }

// Uma tarefa planejada pelo modelo (ferramenta progress): o nível decide modelo e esforço do agente.
export type Planejada = { titulo: string; nivel: string; depois: number[] }

export type Fase = 'plan' | 'design' | 'delegate' | 'review' | 'close'

// O plano da conversa: título, quantas tarefas, quantas aceitas e a fase.
export type Fluxo = { titulo: string; total: number; feitas: number; fase: Fase; fim: boolean; tarefas: Planejada[] }

// O estado do painel: modo compacto e a lista de concluídos recolhida.
export type PainelUi = { compacto: boolean; concluidosRecolhidos: boolean }

// O que o classificador sabe do turno anterior.
export type Contexto = { resposta: string; erros: number; editados: number }

// Gasto da conversa por modelo.
export type Gasto = Record<'haiku' | 'sonnet' | 'opus', { chamadas: number; tokens: number; usd: number }>

// Modelo e esforço escolhidos à mão; enquanto existir, a triagem não roda.
export type Fixo = { modelo: string; rotulo: string; esforco: Esforco }

// Exclusão de arquivos à espera da aprovação do usuário.
export type RiscoExclusao = 'baixo' | 'medio' | 'alto'
export type ItemExclusao = { caminho: string; tipo: 'arquivo' | 'pasta' | 'outro'; tamanho: number; avisos: string[] }
export type PedidoExclusao = {
  id: string
  ferramenta: string
  comando: string
  quem: string
  estado: 'pendente' | 'aprovada' | 'recusada' | 'expirada'
  criado: number
  alvos: string[]
  itens: ItemExclusao[]
  avisos: string[]
  genericos: string[]
  naoResolvidos: string[]
  arquivos: number
  pastas: number
  bytes: number
  parcial: boolean
  risco: RiscoExclusao
}

declare module 'claude-code' {
  interface PluginState {
    orquestra: {
      ligado: boolean
      atual: Decisao | null
      historico: Decisao[]
      fixo: Fixo | null
      curto: boolean
      saida: boolean
      memoria: boolean
      mapa: boolean
      time: boolean
      gasto: Gasto
      sensibilidade: number
      reforco: { nivel: number; turnos: number }
      turno: { erros: number; editados: number }
      contexto: Contexto | null
      risco: { assunto: string; pedido: string } | null
      revisao: { agentId: string; assunto: string; revisor: string } | null
      uso: { percent: number | null; tokens: number | null; limites: { tipo: string; percent: number }[] } | null
      agentes: Agente[]
      tarefas: Tarefa[]
      fluxo: Fluxo | null
      dono: string | null
      planoEm: number | null
      avisoLimites: Record<string, number>
      painelUi: PainelUi
      inicio: number | null
      painelAuto: boolean
      fim: number | null
      agora: number
      economia: number
      cacheMin: number
      vies: number
      revisar: boolean
      aprender: boolean
      barra: boolean
      janela: boolean
      etapas: boolean
      pendente: { texto: string; motivo: string; alternativa: 'opus-high' | 'sonnet-high'; motivoAlt: string } | null
      cacheUso: { lido: number; entrada: number }
      exclusao: boolean
      exclusoes: PedidoExclusao[]
    }
  }
}
