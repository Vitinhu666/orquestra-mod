export type Esforco = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

export type Decisao = {
  nivel: number
  modelo: string
  esforco: Esforco
  motivo: string
  prompt: string
}

// O que o classificador sabe do turno anterior.
export type Contexto = { resposta: string; erros: number; editados: number }

// Gasto da conversa por modelo.
export type Gasto = Record<'haiku' | 'sonnet' | 'opus', { chamadas: number; tokens: number; usd: number }>

// Modelo e esforço escolhidos à mão; enquanto existir, a triagem não roda.
export type Fixo = { modelo: string; rotulo: string; esforco: Esforco }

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
      uso: { percent: number | null; tokens: number | null } | null
      fim: number | null
      agora: number
      economia: number
      cacheMin: number
      vies: number
      revisar: boolean
      aprender: boolean
      barra: boolean
      pendente: { texto: string; motivo: string; alternativa: 'opus-high' | 'sonnet-high'; motivoAlt: string } | null
    }
  }
}
