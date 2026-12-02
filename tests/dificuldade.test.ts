import { expect, mock, test } from 'claude-code/testing'
import type { TurnStepInput } from 'claude-code'

import { ajustarNivel, descreverContexto, pedeAjuda } from '../hooks/dificuldade'

const USO = { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }

test('pedeAjuda reconhece reclamação de que não funcionou e ignora pedido normal', () => {
  for (const t of ['não funcionou', 'continua com o erro', 'tenta de novo', 'deu o mesmo erro', 'piorou', 'não era isso', 'ainda não resolveu']) {
    expect(pedeAjuda(t)).toBe(true)
  }
  for (const t of ['adiciona um botão de login', 'refatora o módulo de pagamento', 'valeu!', 'explica essa função']) {
    expect(pedeAjuda(t)).toBe(false)
  }
})

test('ajustarNivel soma o ajuste e nunca sai da escala de 1 a 8', () => {
  expect(ajustarNivel(5, 1)).toBe(6)
  expect(ajustarNivel(5, -1)).toBe(4)
  expect(ajustarNivel(8, 2)).toBe(8)
  expect(ajustarNivel(1, -1)).toBe(1)
})

test('descreverContexto resume resposta, erros e edições, e some quando não há nada', () => {
  expect(descreverContexto(null)).toBe('')
  expect(descreverContexto({ resposta: '', erros: 0, editados: 0 })).toBe('')
  const t = descreverContexto({ resposta: 'tentei   corrigir\no login', erros: 4, editados: 2 })
  expect(t).toContain('Resposta anterior (trecho): "tentei corrigir o login"')
  expect(t).toContain('Erros de ferramenta no turno anterior: 4')
  expect(t).toContain('Arquivos editados no turno anterior: 2')
})

function preparar(on: Parameters<Parameters<typeof test>[1]>[1], nivel: () => number) {
  const vistos: TurnStepInput[] = []
  const prompts: string[] = []
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('model.complete', (_$, e) => {
    prompts.push(JSON.stringify(e))
    return { value: { isAnswered: true, text: `{"nivel": ${nivel()}, "motivo": "teste"}`, usage: USO } }
  })
  on('ui.status', () => ({ value: undefined }))
  on('turn.step', async function* ($, e) {
    vistos.push(e)
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
  })
  on('turn.complete', ($, e) => ({ text: e.answer }))
  return { vistos, prompts }
}

async function passo($: Parameters<Parameters<typeof test>[1]>[0], vistos: TurnStepInput[]) {
  const s = $.turn.step({ turnId: 't', index: 0, model: 'claude-haiku-5-5', messageCount: 1 })
  for await (const _ of s) void _
  await s.result
  return vistos[vistos.length - 1]!
}

test('/orquestra sensibilidade alta sobe uma nota, baixa desce, normal volta ao que a triagem disse', async ($, on) => {
  let n = 5
  const { vistos } = preparar(on, () => n)

  await $.prompt.submit({ text: 'faz uma feature' })
  expect((await passo($, vistos)).effort).toBe('medium')

  const r = JSON.stringify(await $.command.run({ command: 'orquestra', args: 'sensibilidade alta' }))
  expect(r).toContain('sobe 1 nível')
  await $.prompt.submit({ text: 'outra feature' })
  const alta = await passo($, vistos)
  expect(alta.model).toBe('claude-sonnet-5-5')
  expect(alta.effort).toBe('high')

  await $.command.run({ command: 'orquestra', args: 'sensibilidade normal' })
  await $.prompt.submit({ text: 'mais uma' })
  expect((await passo($, vistos)).effort).toBe('high')
  n = 7
  await $.command.run({ command: 'orquestra', args: 'sensibilidade baixa' })
  await $.prompt.submit({ text: 'bug sutil' })
  const baixa = await passo($, vistos)
  expect(baixa.model).toBe('claude-sonnet-5-5')
  expect(baixa.effort).toBe('high')
})

test('dizer que não funcionou reforça o nível por alguns prompts e depois volta ao normal', async ($, on) => {
  const { vistos } = preparar(on, () => 4)

  await $.prompt.submit({ text: 'adiciona o botão' })
  expect((await passo($, vistos)).effort).toBe('low')

  await $.prompt.submit({ text: 'não funcionou, tenta de novo' })
  expect((await passo($, vistos)).effort).toBe('medium')
  await $.prompt.submit({ text: 'agora o rodapé' })
  expect((await passo($, vistos)).effort).toBe('medium')
  await $.prompt.submit({ text: 'e o cabeçalho' })
  expect((await passo($, vistos)).effort).toBe('medium')

  // O reforço acabou: a nota 4 do classificador volta a valer (a estabilidade desce de uma vez só se a queda for de 2).
  await $.prompt.submit({ text: 'mais um ajuste' })
  await $.prompt.submit({ text: 'último ajuste' })
  const fim = await passo($, vistos)
  expect(['low', 'medium']).toContain(fim.effort)
})

test('três erros de ferramenta num turno reforçam o prompt seguinte, e o classificador recebe o contexto', async ($, on) => {
  mock.clock(on)
  const { vistos, prompts } = preparar(on, () => 4)
  on('tool.call', () => ({ result: { stdout: '', stderr: 'falhou', interrupted: false }, isError: true }))

  await $.prompt.submit({ text: 'corrige o build' })
  for (let i = 0; i < 3; i++) await $.tool.call({ tool: 'Bash', command: 'npm run build' })
  await $.turn.complete({ turnId: 't', answer: 'tentei de três jeitos e falhou', durationMs: 1, isAborted: false, reason: 'answer', usage: { model: 'claude-sonnet-5-5', ...USO } })

  await $.prompt.submit({ text: 'continua' })
  expect((await passo($, vistos)).effort).toBe('medium')
  const ultimo = prompts[prompts.length - 1]!
  expect(ultimo).toContain('Erros de ferramenta no turno anterior: 3')
  expect(ultimo).toContain('tentei de três jeitos e falhou')
})

test('a triagem agora usa o Sonnet', async ($, on) => {
  const { prompts } = preparar(on, () => 3)
  await $.prompt.submit({ text: 'oi' })
  expect(prompts[0]).toContain('sonnet')
})
