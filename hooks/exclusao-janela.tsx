import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { ItemExclusao, PedidoExclusao } from '../types'
import { analisar, detectar, resumoPedido, tamanhoLegivel } from './exclusao'

type On = Parameters<Register>[0]

// Liga e desliga a aprovação (/orquestra exclusao on|off); ligada por padrão.
export const exclusaoAtom = atom({ plugin: 'orquestra', key: 'exclusao' } as const, true)
export const exclusoesAtom = atom({ plugin: 'orquestra', key: 'exclusoes' } as const, [])

const PAINEL = 'orquestra-painel'
// Sem resposta nesse tempo, a exclusão é recusada.
const ESPERA_MAX = 30 * 60_000
const HISTORICO = 20
const LINHAS = 12

const COR = { alto: '#E24B4A', medio: '#E8A21A', baixo: '#8f8cf4' } as const
const ROTULO_RISCO = { alto: 'risco alto', medio: 'atenção', baixo: 'risco baixo' } as const
const OK = '#5fbf8f'

// Quem está esperando cada decisão: o id do pedido leva à função que solta a chamada.
const espera = new Map<string, (aprovado: boolean) => void>()

async function decidir($: any, id: string, aprovado: boolean): Promise<void> {
  const soltar = espera.get(id)
  espera.delete(id)
  await update($, exclusoesAtom, l => l.map(p => (p.id === id && p.estado === 'pendente' ? { ...p, estado: soltar ? (aprovado ? 'aprovada' : 'recusada') : 'expirada' } : p)))
  soltar?.(aprovado)
}

// Os avisos dos itens, agrupados: "credencial ou chave (2): .env, id_rsa".
export function agruparAvisos(itens: ItemExclusao[]): { aviso: string; total: number; exemplos: string[] }[] {
  const grupos = new Map<string, string[]>()
  for (const i of itens) for (const a of i.avisos) grupos.set(a, [...(grupos.get(a) ?? []), i.caminho])
  const ordem = ['fora do projeto', 'histórico do git', 'credencial ou chave', 'configuração do Claude', 'configuração do projeto', 'código ou arte fonte', 'mudou nas últimas 24 h']
  const peso = (a: string) => {
    const k = ordem.findIndex(o => a.startsWith(o))
    return k < 0 ? ordem.length : k
  }
  return [...grupos.entries()]
    .map(([aviso, l]) => ({ aviso, total: l.length, exemplos: l.slice(0, 3) }))
    .sort((a, b) => peso(a.aviso) - peso(b.aviso))
}

// O comando sem quebras e curto o bastante para uma linha.
const umaLinha = (s: string, max = 90) => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

// O cartão de aprovação: o mesmo no row da ferramenta e no painel dos caranguejos.
export function cartaoExclusao($: any, e: any, p: PedidoExclusao, opcoes: { atalhos: boolean; chave: string }): unknown {
  const { Box, Text, Button } = $.ui.resolve(e) as { Box: any; Text: any; Button: any }
  const cor = COR[p.risco]
  const pendente = p.estado === 'pendente'
  const verbo = pendente ? 'Vai apagar' : p.estado === 'aprovada' ? 'Apagou' : 'Ia apagar'
  const grupos = agruparAvisos(p.itens)
  const ocultos = Math.max(0, p.arquivos - Math.min(LINHAS, p.itens.length))
  const primeiro = p.comando.trim().split(/\s+/).slice(0, 2).join(' ')

  const linha = (rot: string, valor: unknown, k: string) => (
    <Box key={k} flexDirection="row" gap={1}>
      <Box width={11} flexShrink={0}>
        <Text dimColor>{rot}</Text>
      </Box>
      <Box flexShrink={1} minWidth={0}>
        {valor}
      </Box>
    </Box>
  )

  return (
    <Box key={opcoes.chave} flexDirection="column" borderStyle="round" borderColor={pendente ? cor : undefined} borderDimColor={!pendente} paddingX={2} paddingY={1} gap={1}>
      <Box flexDirection="row" justifyContent="space-between" gap={2}>
        <Text bold color={pendente ? cor : undefined} dimColor={!pendente}>
          ⚠ Raio de exclusão · {umaLinha(primeiro, 24)}
        </Text>
        <Text color={cor} bold>
          {ROTULO_RISCO[p.risco]}
        </Text>
      </Box>

      <Box flexDirection="column">
        {linha('Comando', <Text bold wrap="wrap">{umaLinha(p.comando, 160)}</Text>, 'cmd')}
        {linha(verbo, <Text bold color={pendente ? COR.alto : undefined}>{resumoPedido(p)}</Text>, 'qtd')}
        {p.quem !== 'principal' ? linha('Pedido por', <Text>{p.quem}</Text>, 'quem') : null}
      </Box>

      {p.itens.length > 0 ? (
        <Box flexDirection="column" paddingLeft={1}>
          {p.itens.slice(0, LINHAS).map((i, n) => (
            <Box key={`it-${n}`} flexDirection="row" justifyContent="space-between" gap={2}>
              <Text wrap="truncate-middle" color={i.avisos.some(a => /credencial|git|fora|Claude/.test(a)) ? COR.alto : undefined}>
                {i.avisos.length ? '⚑ ' : '  '}
                {i.caminho}
              </Text>
              <Text dimColor>{i.tipo === 'arquivo' ? tamanhoLegivel(i.tamanho) : i.tipo}</Text>
            </Box>
          ))}
          {ocultos > 0 ? <Text dimColor>… e mais {ocultos} {ocultos === 1 ? 'arquivo' : 'arquivos'}</Text> : null}
        </Box>
      ) : null}

      {grupos.length || p.avisos.length || p.genericos.length || p.naoResolvidos.length ? (
        <Box flexDirection="column">
          <Text bold dimColor>
            Análise
          </Text>
          {p.avisos.map((a, n) => (
            <Text key={`av-${n}`} wrap="wrap" color={a.startsWith('crítico') ? COR.alto : undefined}>
              {a.startsWith('crítico') ? '✖ ' : '• '}
              {a}
            </Text>
          ))}
          {grupos.map((g, n) => (
            <Text key={`gr-${n}`} wrap="wrap">
              <Text color={/credencial|git|fora|Claude/.test(g.aviso) ? COR.alto : COR.medio}>⚑ </Text>
              {g.aviso} ({g.total}): <Text dimColor>{g.exemplos.join(', ')}{g.total > g.exemplos.length ? ', …' : ''}</Text>
            </Text>
          ))}
          {p.genericos.map((g, n) => (
            <Text key={`ge-${n}`} wrap="wrap" color={COR.medio}>
              ? não dá para listar antes: {umaLinha(g, 120)}
            </Text>
          ))}
          {p.naoResolvidos.length ? (
            <Text wrap="wrap" color={COR.medio}>
              ? só o shell sabe o caminho: {p.naoResolvidos.join(', ')}
            </Text>
          ) : null}
        </Box>
      ) : null}

      {p.alvos.length ? (
        <Text dimColor italic wrap="wrap">
          Alvos: {p.alvos.join(', ')}
        </Text>
      ) : null}

      {pendente ? (
        <Box flexDirection="row" alignItems="center" gap={2}>
          <Box flexDirection="row" gap={1} flexShrink={0}>
            <Button key={`${opcoes.chave}-ok`} variant="primary" hotkey={opcoes.atalhos ? '1' : undefined} label="Aprovar exclusão" onPress={() => void decidir($, p.id, true)}>
              <Text dimColor>1</Text> Aprovar exclusão
            </Button>
            <Button key={`${opcoes.chave}-nao`} hotkey={opcoes.atalhos ? '2' : undefined} label="Cancelar" onPress={() => void decidir($, p.id, false)}>
              <Text dimColor>2</Text> Cancelar
            </Button>
          </Box>
          <Text dimColor wrap="wrap">
            O Claude está esperando sua resposta
          </Text>
        </Box>
      ) : (
        <Text color={p.estado === 'aprovada' ? OK : undefined} dimColor={p.estado !== 'aprovada'}>
          {p.estado === 'aprovada' ? '✓ Você aprovou esta exclusão' : p.estado === 'recusada' ? '✕ Você recusou esta exclusão' : '✕ Sem resposta: exclusão recusada'}
        </Text>
      )}
    </Box>
  )
}

// Os cartões que esperam resposta, para o alto do painel.
export async function cartoesPendentes($: any, e: any): Promise<unknown> {
  const pend = (await read($, exclusoesAtom)).filter(p => p.estado === 'pendente')
  if (!pend.length) return null
  const { Box } = $.ui.resolve(e) as { Box: any }
  return (
    <Box key="exclusoes" flexDirection="column" gap={1} marginBottom={1}>
      {pend.map((p, n) => cartaoExclusao($, e, p, { atalhos: n === 0, chave: `painel-${p.id}` }))}
    </Box>
  )
}

const comandoDe = (e: any): string | undefined => (typeof e.command === 'string' ? e.command : undefined)

// Toda exclusão de arquivo passa pela aprovação do usuário: comando do Bash ou do PowerShell, do principal ou de um subagente.
// Chamada pelo hook geral de tool.call antes de next(e): devolve um { deny } para barrar, ou null para seguir.
export async function verificarExclusao($: any, e: any, sinal?: AbortSignal): Promise<{ deny: string } | null> {
  try {
    return await verificar($, e, sinal)
  } catch {
    return { deny: 'A verificação de exclusão falhou; por segurança o comando não rodou. Peça ao usuário para conferir.' }
  }
}

async function verificar($: any, e: any, sinal?: AbortSignal): Promise<{ deny: string } | null> {
  {
    if (e.tool !== 'Bash' && e.tool !== 'PowerShell') return null
    const comando = comandoDe(e)
    if (!comando || !(await read($, exclusaoAtom))) return null
    const bash = e.tool === 'Bash'
    const det = detectar(comando, bash)
    if (!det) return null

    const raiz = String(await $.session.cwd()).replace(/\\/g, '/').replace(/\/$/, '')
    const agora = await $.clock.now()
    const fs = { stat: (p: string) => $.fs.stat(p), list: (p: string) => $.fs.list(p) }
    const analise = await analisar(fs, det, { raiz, bash, agora })
    const id = e.tool_use_id ?? `exc-${agora}-${Math.random().toString(36).slice(2, 8)}`
    const pedido: PedidoExclusao = { id, ferramenta: e.tool, comando, quem: e.agentId ? await nomeDoAgente($, e.agentId) : 'principal', estado: 'pendente', criado: agora, ...analise }

    // Nada a apagar (alvos que não existem) e nada oculto: segue sem perguntar.
    if (!analise.arquivos && !analise.pastas && !analise.genericos.length && !analise.naoResolvidos.length) return null

    const decisao = new Promise<boolean>(soltar => espera.set(id, soltar))
    await update($, exclusoesAtom, l => [...l.filter(p => p.id !== id), pedido].slice(-HISTORICO))
    await $.ui.open({ id: PAINEL, title: 'Orquestra', columns: 52 }).catch(() => undefined)
    $.ui.toast(`⚠ Exclusão esperando sua aprovação: ${resumoPedido(analise)}.`)

    const relogio = $.clock.after(ESPERA_MAX, () => void decidir($, id, false))
    const aoAbortar = () => void decidir($, id, false)
    sinal?.addEventListener('abort', aoAbortar)
    const aprovado = await decisao
    sinal?.removeEventListener('abort', aoAbortar)
    ;(relogio as { cancel?: () => void }).cancel?.()

    if (!aprovado) {
      const final = (await read($, exclusoesAtom)).find(p => p.id === id)
      const motivo = final?.estado === 'expirada' ? 'ficou sem resposta' : 'recusou'
      return {
        deny: `O usuário ${motivo} esta exclusão (${resumoPedido(analise)}). Não apague esses arquivos de outro jeito; pergunte ao usuário o que fazer.`,
      }
    }
    return null
  }
}

export function registrarExclusao(on: On): void {
  // O cartão no próprio row do comando, como no terminal.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const props = e.props as { tool: string; tool_use_id: string }
    if (props.tool !== 'Bash' && props.tool !== 'PowerShell') return next(e)
    const p = (await read($, exclusoesAtom)).find(x => x.id === props.tool_use_id)
    if (!p) return next(e)
    const { Box } = $.ui.resolve(e) as { Box: any }
    const row = await next(e)
    return (
      <Box flexDirection="column" gap={1}>
        {row}
        {cartaoExclusao($, e, p, { atalhos: true, chave: `row-${p.id}` })}
      </Box>
    ) as never
  }).catch(($, e, next) => next(e))
}

async function nomeDoAgente($: any, agentId: string): Promise<string> {
  const lista = await read($, atom({ plugin: 'orquestra', key: 'agentes' } as const, []))
  return lista.find(a => a.id === agentId)?.nome ?? 'subagente'
}
