import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import { corDe } from './caranguejo'
import { cartoesPendentes } from './exclusao-janela'
import { dinheiro, milhares } from './gasto'
import type { Fluxo } from '../types'
import type { DadosStatus } from './painel-svg'
import { agentesParaMostrar, barra, duracao, fluxoEfetivo, fracaoFluxo, linhasPlanejadas, rotuloFluxo } from './painel-dados'
import {
  ALT_AGENTE, ALT_LINHA, H_BANDA, bandaSvg, ALT_PLANEJADA, ROTULO_NIVEL, agenteSvg, alturaCabecalho, cabecalhoSvg, compactoSvg, ctxPct, rotuloLimite, statusSvg, gridSvg, gridTiles, nivelDoAgente, nomeModelo, planejadaSvg,
} from './painel-svg'

type On = Parameters<Register>[0]

export const PAINEL_ID = 'orquestra-painel'

const agentesAtom = atom({ plugin: 'orquestra', key: 'agentes' } as const, [])
const tarefasAtom = atom({ plugin: 'orquestra', key: 'tarefas' } as const, [])
const fluxoAtom = atom({ plugin: 'orquestra', key: 'fluxo' } as const, null)
const painelUiAtom = atom({ plugin: 'orquestra', key: 'painelUi' } as const, { compacto: false, concluidosRecolhidos: false })
const usoAtom = atom({ plugin: 'orquestra', key: 'uso' } as const, null)
const agoraAtom = atom({ plugin: 'orquestra', key: 'agora' } as const, 0)
const inicioAtom = atom({ plugin: 'orquestra', key: 'inicio' } as const, null)
const economiaAtom = atom({ plugin: 'orquestra', key: 'economia' } as const, 0)
const atualAtom = atom({ plugin: 'orquestra', key: 'atual' } as const, null)

const GLIFO: Record<string, string> = { rodando: '●', ok: '✓', erro: '✗', planejada: '◷' }
const ACCENT = '#8f8cf4'
const FEITO = '#5fbf8f'

// Abre o painel; se já está aberto, fecha.
async function alternarPainel($: any): Promise<void> {
  const aberto = (await $.ui.panes()).some((p: { id: string }) => p.id === PAINEL_ID)
  if (aberto) await $.ui.close({ id: PAINEL_ID })
  else await $.ui.open({ id: PAINEL_ID, title: 'Orquestra', columns: 52 })
}

// A linha do plano acima do prompt: no desktop, um SVG com a barra pontilhada e o caranguejo; no terminal, texto.
// Os botões: ×N abre o painel, ✕ dispensa o plano.
export function desenharFluxo($: any, e: any, f: Fluxo, nAgentes: number, trabalhando: boolean): unknown {
  const ui = $.ui.resolve(e) as { Box: any; Text: any; Button: any; Svg?: any }
  const { Box, Text, Button } = ui
  const frac = fracaoFluxo(f)
  const pct = `${Math.round(frac * 100)}%`
  const equipe = <Button key="orquestra-equipe" label={`×${nAgentes}`} plain onPress={() => void alternarPainel($)} />
  const dispensar = (
    <Button
      key="orquestra-dispensar"
      label="✕"
      plain
      role="dismiss"
      onPress={() => {
        void update($, fluxoAtom, () => null)
        void update($, tarefasAtom, () => [])
      }}
    />
  )
  if (e.surface !== 'terminal' && ui.Svg) {
    const Svg = ui.Svg
    const W = Math.max(180, Math.min(1600, (e.props.bodyColumns || 100) * 8 - 96))
    return (
      <Box flexDirection="row" alignItems="center" gap={1}>
        <Svg source={bandaSvg(f, W, trabalhando)} alt={`${f.titulo}: ${rotuloFluxo(f)}, ${pct}`} width={W} height={H_BANDA} />
        {equipe}
        {dispensar}
      </Box>
    )
  }
  const cols = e.props.bodyColumns || 80
  const tituloW = Math.max(8, Math.min(30, f.titulo.length + 2, Math.floor(cols / 3)))
  const larg = Math.max(6, Math.min(40, cols - tituloW - 32))
  return (
    <Box flexDirection="row" gap={2}>
      <Box width={tituloW} flexShrink={0}>
        <Text color={f.fim ? FEITO : ACCENT}>● </Text>
        <Text wrap="truncate-end">{f.titulo}</Text>
      </Box>
      <Text color={f.fim ? FEITO : ACCENT}>{barra(frac, larg)}</Text>
      <Text bold>{rotuloFluxo(f)}</Text>
      <Text dimColor>{pct}</Text>
      {equipe}
      {dispensar}
    </Box>
  )
}

// Espaço do painel de desktop: laterais, topo/base e entre as linhas (em pixels da grade).
const RESPIRO_X = 14
const RESPIRO_Y = 12
const RESPIRO_ENTRE = 12

export function registrarPainel(on: On): void {
  // Exclusões esperando aprovação ficam no alto do painel, antes dos caranguejos.
  on('ui.render', { component: 'Pane', requestId: PAINEL_ID }, async ($, e) => {
    const cartoes = await cartoesPendentes($, e)
    const corpo = await desenharPainel($, e)
    if (!cartoes) return corpo as never
    const { Box } = $.ui.resolve(e) as { Box: any }
    return (
      <Box flexDirection="column">
        {cartoes}
        {corpo}
      </Box>
    ) as never
  })
}

async function desenharPainel($: any, e: any): Promise<unknown> {
  {
    const ui = $.ui.resolve(e) as { Box: any; Text: any; Button: any; Svg?: any }
    const { Box, Text, Button } = ui
    const lista = await read($, agentesAtom)
    const tarefas = await read($, tarefasAtom)
    const fluxoBruto = await read($, fluxoAtom)
    const pUi = await read($, painelUiAtom)
    const uso = await read($, usoAtom)
    const agora = await read($, agoraAtom)
    const inicio = await read($, inicioAtom)
    const economia = await read($, economiaAtom)
    const atual = await read($, atualAtom)

    // A conversa principal leva o esforço da triagem; ela fica sempre no alto, os subagentes vêm depois.
    const todos = agentesParaMostrar(lista, 12).map(a =>
      a.id === 'principal' ? { ...a, esforco: atual?.esforco ?? a.esforco, modelo: a.modelo || atual?.modelo || '' } : a,
    )
    const rodando = todos.filter(a => a.id === 'principal' || a.status === 'rodando')
    const concluidos = todos.filter(a => !(a.id === 'principal' || a.status === 'rodando'))
    const fluxo = fluxoEfetivo(fluxoBruto, tarefas)
    const linhas = linhasPlanejadas(fluxoBruto, tarefas, lista)
    const custo = lista.reduce((s, a) => s + a.usd, 0)
    const tokens = lista.reduce((s, a) => s + a.tokens, 0)
    const tempo = inicio ? agora - inicio : 0
    const titulo = fluxo && !fluxo.fim ? fluxo.titulo : ''
    const limites = (uso?.limites ?? []).map(l => `${rotuloLimite(l.tipo)} ${Math.round(l.percent)}%`).join(' · ')
    const ctxPrincipal = uso?.percent != null ? Math.round(uso.percent) : undefined

    const cabecalho = (
      <Box key="cab" flexDirection="column">
        <Text bold>
          Orquestra{atual ? <Text dimColor> · {nomeModelo(atual.modelo)} · {atual.esforco}</Text> : null}
        </Text>
        <Text dimColor>
          contexto {ctxPrincipal != null ? `${ctxPrincipal}%` : '—'}
          {limites ? ` · ${limites}` : ''}
          {economia > 0 ? ` · economia ~${dinheiro(economia)}` : ''}
        </Text>
      </Box>
    )
    const alternar = (
      <Button key="compacto" label={pUi.compacto ? 'Expandir' : 'Recolher'} plain onPress={() => update($, painelUiAtom, p => ({ ...p, compacto: !p.compacto }))} />
    )
    const alternarConcluidos = (
      <Button
        key="concluidos"
        label={`${pUi.concluidosRecolhidos ? '▸' : '▾'} Concluídos · ${concluidos.length}`}
        plain
        onPress={() => update($, painelUiAtom, p => ({ ...p, concluidosRecolhidos: !p.concluidosRecolhidos }))}
      />
    )
    const resumo = `≈${dinheiro(custo)}, ${milhares(tokens)} tokens, ${duracao(tempo)}`

    // App desktop: cada linha é um SVG, com os caranguejos.
    if (e.surface !== 'terminal' && ui.Svg) {
      const Svg = ui.Svg
      const W = Math.max(240, Math.min(900, (e.props.bodyColumns || 40) * 8 - 8))
      if (pUi.compacto) {
        return (
          <Box flexDirection="column" gap={1}>
            <Svg source={compactoSvg(W, [...rodando, ...concluidos], linhas, custo, tokens, tempo)} alt={`${lista.length} agentes, ${resumo}`} width={W} height={32} />
            {alternar}
          </Box>
        )
      }
      const mostrados = pUi.concluidosRecolhidos ? 0 : concluidos.length
      const textos = 2 + 1 + (lista.length === 0 && linhas.length === 0 ? 1 : 0) + (concluidos.length > 0 ? 1 : 0) + (linhas.length > 0 ? 1 : 0) + 1
      // Respiro: margem nas laterais e em cima/embaixo, e espaço entre as linhas do painel.
      const Wc = W - 2 * RESPIRO_X
      const entre = 6 + rodando.length + mostrados + linhas.length
      const alturaGrade = 2 * RESPIRO_Y + alturaCabecalho(titulo) + textos * ALT_LINHA + (rodando.length + mostrados) * ALT_AGENTE + linhas.length * ALT_PLANEJADA + entre * RESPIRO_ENTRE
      return (
        <Box flexDirection="row" alignItems="center" gap={0}>
          {gridTiles(alturaGrade).map((altura, i) => (
            <Svg key={`grade-${i}`} source={gridSvg(W, altura)} alt="fundo pontilhado" width={W} height={altura} />
          ))}
          <Box flexDirection="column" position="absolute" top={0} left={0} right={0} paddingX={3} paddingY={2} gap={2}>
            {cabecalho}
            <Svg source={cabecalhoSvg(Wc, titulo, custo, tokens, tempo)} alt={titulo ? `${titulo}: ${resumo}` : resumo} width={Wc} height={alturaCabecalho(titulo)} />
            {alternar}
            {lista.length === 0 && linhas.length === 0 ? <Text dimColor>Nenhum agente ainda. Quando o modelo planejar ou delegar, eles aparecem aqui.</Text> : null}
            <Text dimColor>Em andamento · {rodando.length}</Text>
            {rodando.map(a => (
              <Svg key={a.id} source={agenteSvg(Wc, a, agora, a.id === 'principal' ? ctxPrincipal : undefined)} alt={`${a.nome}: ${nomeModelo(a.modelo)}, ${a.status}`} width={Wc} height={ALT_AGENTE} />
            ))}
            {concluidos.length > 0 ? alternarConcluidos : null}
            {!pUi.concluidosRecolhidos &&
              concluidos.map(a => <Svg key={a.id} source={agenteSvg(Wc, a, agora)} alt={`${a.nome}: ${nomeModelo(a.modelo)}, ${a.status}`} width={Wc} height={ALT_AGENTE} />)}
            {linhas.length > 0 ? <Text dimColor>Planejadas · {linhas.length}</Text> : null}
            {linhas.map(l => (
              <Svg key={`plano-${l.n}`} source={planejadaSvg(Wc, l)} alt={`${l.n}. ${l.titulo}: ${l.estado}`} width={Wc} height={ALT_PLANEJADA} />
            ))}
          </Box>
        </Box>
      )
    }

    // Terminal: as mesmas linhas, em texto.
    const cols = Math.max(24, e.props.bodyColumns || 40)
    const largBarra = Math.max(6, Math.min(20, cols - 34))
    const linhaAgente = (a: (typeof todos)[number]) => {
      const nivel = nivelDoAgente(a)
      const cor = corDe(nivel)
      const fim = a.fim ?? agora
      const ctx = a.id === 'principal' && ctxPrincipal != null ? ctxPrincipal : ctxPct(a)
      const passos = a.passosTotal ? `${a.passosFeitos ?? 0}/${a.passosTotal}${a.passosNota ? ` ${a.passosNota}` : ''} · ` : ''
      return (
        <Box key={a.id} flexDirection="column" marginBottom={1}>
          <Box flexDirection="row" gap={1}>
            <Text color={cor}>▣</Text>
            <Text bold wrap="truncate-end">
              {a.nome}
            </Text>
            <Text color={a.status === 'erro' ? 'red' : a.status === 'ok' ? 'green' : cor}>{GLIFO[a.status]}</Text>
          </Box>
          <Text dimColor wrap="truncate-end">
            {'  '}
            {nivel} · {a.modelo ? nomeModelo(a.modelo) : '—'}
            {a.esforco ? ` · ${a.esforco}` : ''}
          </Text>
          <Text wrap="truncate-end">
            {'  '}
            <Text color={cor}>{barra(a.passosTotal ? (a.passosFeitos ?? 0) / a.passosTotal : ctx / 100, largBarra)}</Text>
            <Text dimColor>
              {' '}
              {passos}ctx {ctx}% · ≈{dinheiro(a.usd)} · {milhares(a.tokens)} · {duracao(fim - a.inicio)}
              {a.status === 'rodando' && a.acao && !passos ? ` · ${a.acao}` : ''}
            </Text>
          </Text>
        </Box>
      )
    }
    return (
      <Box flexDirection="row" alignItems="center" gap={0}>
        {cabecalho}
        <Text dimColor>{resumo}</Text>
        {fluxo ? (
          <Text>
            <Text bold>{fluxo.titulo}</Text>{' '}
            <Text color="success">{barra(fracaoFluxo(fluxo), Math.min(30, cols - 12))}</Text> <Text bold>{Math.round(fracaoFluxo(fluxo) * 100)}%</Text>
            <Text dimColor> {rotuloFluxo(fluxo)}</Text>
          </Text>
        ) : null}
        {alternar}
        {pUi.compacto ? (
          <Text wrap="truncate-end">
            {[...rodando, ...concluidos].map(a => (
              <Text key={a.id} color={corDe(nivelDoAgente(a))}>
                {GLIFO[a.status]}{' '}
              </Text>
            ))}
            {linhas.map(l => (
              <Text key={`plano-${l.n}`} dimColor>
                ◷{' '}
              </Text>
            ))}
          </Text>
        ) : (
          <Box flexDirection="column" marginTop={1}>
            {lista.length === 0 && linhas.length === 0 ? <Text dimColor>Nenhum agente ainda. Quando o modelo planejar ou delegar, eles aparecem aqui.</Text> : null}
            <Text dimColor>Em andamento · {rodando.length}</Text>
            {rodando.map(linhaAgente)}
            {concluidos.length > 0 ? alternarConcluidos : null}
            {!pUi.concluidosRecolhidos && concluidos.map(linhaAgente)}
            {linhas.length > 0 ? <Text dimColor>Planejadas · {linhas.length}</Text> : null}
            {linhas.map(l => (
              <Box key={`plano-${l.n}`} flexDirection="column" marginBottom={1}>
                <Text dimColor={l.estado === 'pendente'} wrap="truncate-end">
                  <Text color={corDe(l.nivel)}>{l.estado === 'feita' ? '✓' : l.estado === 'andamento' ? '●' : '▢'}</Text> {l.n}. {l.titulo}
                </Text>
                {l.nivel || l.depois.length ? (
                  <Text dimColor wrap="truncate-end">
                    {'  '}
                    {l.nivel} · {ROTULO_NIVEL[l.nivel] ?? ''}
                    {l.depois.length ? ` · depois de ${l.depois.join(', ')}` : ''}
                  </Text>
                ) : null}
              </Box>
            ))}
          </Box>
        )}
      </Box>
    )
  }
}

// A barra de status acima do prompt: no desktop, anéis e texto em SVG; no terminal, uma linha de texto.
export function desenharStatus($: any, e: any, d: DadosStatus, texto: string): unknown {
  const ui = $.ui.resolve(e) as { Box: any; Text: any; Button: any; Svg?: any }
  const { Box, Text, Button } = ui
  // O botão abre o painel lateral, ou fecha se ele já está aberto.
  const botao = <Button key="orquestra-painel-botao" label="Painel" plain onPress={() => void alternarPainel($)} />
  if (e.surface !== 'terminal' && ui.Svg) {
    const Svg = ui.Svg
    const W = Math.max(240, Math.min(1600, (e.props.bodyColumns || 100) * 8 - 60))
    return (
      <Box flexDirection="row" alignItems="center" gap={0}>
        <Svg source={statusSvg(W, d)} alt={texto} width={W} height={32} />
        {botao}
      </Box>
    )
  }
  return (
    <Box flexDirection="row" justifyContent="flex-end" gap={2}>
      <Text dimColor>{`🛎 ${texto}`}</Text>
      {botao}
    </Box>
  )
}
