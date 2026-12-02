import type { EngineInterface } from 'claude-code'

type Ctx = EngineInterface

// Por projeto: os últimos prompts (1 = precisou de ajuda depois) e o viés aprendido (-1, 0, +1).
export type Projeto = { janela: number[]; vies: number }

export const NOVO: Projeto = { janela: [], vies: 0 }
const MAX_JANELA = 30
const MIN_PARA_SUBIR = 10
const MIN_PARA_DESCER = 30

// Muita ajuda pedida: começa mais forte. Muito tempo sem precisar: tenta começar mais barato.
// Cada mudança zera a janela, para o novo nível ser julgado só pelos prompts dele.
export function recalcular(p: Projeto): Projeto {
  const n = p.janela.length
  if (n < MIN_PARA_SUBIR) return p
  const taxa = p.janela.reduce((s, x) => s + x, 0) / n
  let vies = p.vies
  if (taxa >= 0.25) vies = Math.min(1, vies + 1)
  else if (vies < 0 && taxa > 0.1) vies = 0
  else if (n >= MIN_PARA_DESCER && taxa === 0) vies = Math.max(-1, vies - 1)
  else if (vies > 0 && n >= MIN_PARA_DESCER && taxa < 0.05) vies = 0
  return vies === p.vies ? p : { vies, janela: [] }
}

// Um prompt novo entrou. `resgate`: o pedido anterior não resolveu (o usuário voltou reclamando, ou os erros se repetiram).
export function registrarPrompt(p: Projeto, resgate: boolean): Projeto {
  const janela = [...p.janela]
  if (resgate && janela.length) janela[janela.length - 1] = 1
  janela.push(0)
  return recalcular({ ...p, janela: janela.slice(-MAX_JANELA) })
}

export function descreverProjeto(p: Projeto): string {
  const ajudas = p.janela.reduce((s, x) => s + x, 0)
  const vies = p.vies > 0 ? 'começa 1 nível acima' : p.vies < 0 ? 'começa 1 nível abaixo' : 'neutro'
  return `Aprendizado deste projeto: ${vies} (${p.janela.length} prompts recentes, ${ajudas} precisaram de ajuda)`
}

async function chave($: Ctx): Promise<string> {
  return `proj:${await $.session.cwd()}`
}

export async function lerProjeto($: Ctx): Promise<Projeto> {
  try {
    const p = (await $.store.get(await chave($))) as Projeto | undefined
    return p && Array.isArray(p.janela) ? p : NOVO
  } catch {
    return NOVO
  }
}

export async function gravarProjeto($: Ctx, p: Projeto): Promise<void> {
  await $.store.set(await chave($), p)
}

export async function zerarProjeto($: Ctx): Promise<void> {
  await $.store.delete(await chave($))
}
