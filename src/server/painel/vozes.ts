// Vozes das contas do ElevenLabs no painel: listar (com a prévia para ouvir) e apagar. Cada operação fala com a conta
// escolhida, pela chave dela; a lista fica guardada 5 min por conta e é esquecida quando algo muda.
import { contaPadraoDoTeste } from '@/lib/conta-do-teste';
import { apagarVozElevenLabs, listarVozesElevenLabs, UPSTREAM_ELEVENLABS, type CredenciaisDoMotor, type VozDaConta } from '@/upstream';
import { auditar } from '@/server/auditoria';
import { db } from '@/server/db';
import { CredencialIlegivel, garantirTokenValido, lerCredenciais } from '@/server/proxy/credenciais';
import { Recusa, type Ator } from './acao';

const VALIDADE_DA_LISTA_MS = 5 * 60_000;
const listas = new Map<string, { em: number; vozes: VozDaConta[] }>();

/** Para os testes e para quem muda as vozes de uma conta (clonar, criar, apagar). */
export function esquecerVozes(contaId?: string): void {
  if (contaId) listas.delete(contaId);
  else listas.clear();
}

export type ContaDeVozes = { id: string; ref: string; status: string };
type ContaEscolhida = { id: string; alias: string; ref: string };

/** O provedor (tem de ser ElevenLabs) e a conta: a escolhida, ou a mais saudável quando ninguém escolheu. */
export async function contaDoElevenLabs(provedorId: string, contaId: string | null | undefined): Promise<{ conta: ContaEscolhida; contas: ContaDeVozes[] }> {
  const p = await db().provider.findUnique({
    where: { id: provedorId },
    select: { id: true, upstreamId: true, accounts: { orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }], select: { id: true, alias: true, status: true } } },
  });
  if (!p) throw new Recusa('O provedor não existe mais.', 'Provedor não encontrado');
  if (p.upstreamId !== UPSTREAM_ELEVENLABS) throw new Recusa('Vozes são do ElevenLabs: este provedor não tem.', 'Sem vozes');
  const contas = p.accounts.map((a) => ({ id: a.id, ref: `${p.id}@${a.alias}`, status: a.status, alias: a.alias }));
  const escolhida = contaId ? contas.find((a) => a.id === contaId) : contaPadraoDoTeste(contas);
  if (!escolhida) throw new Recusa(contaId ? 'A conta não é deste provedor.' : 'Conecte uma conta do ElevenLabs para ver as vozes.', 'Sem conta');
  return { conta: { id: escolhida.id, alias: escolhida.alias, ref: escolhida.ref }, contas: contas.map(({ id, ref, status }) => ({ id, ref, status })) };
}

export async function credenciaisDoElevenLabs(contaId: string): Promise<CredenciaisDoMotor> {
  try {
    return await garantirTokenValido(UPSTREAM_ELEVENLABS, contaId, await lerCredenciais(contaId));
  } catch (e) {
    if (e instanceof CredencialIlegivel) throw new Recusa('A credencial desta conta não pôde ser lida. Troque a chave da conta.', 'Credencial ilegível');
    throw e;
  }
}

export type VozesDaConta = { conta: ContaDeVozes & { alias: string }; contas: ContaDeVozes[]; vozes: VozDaConta[]; em: number };

export async function listarVozes(provedorId: string, dados: { contaId?: string | null; renovar?: boolean }): Promise<VozesDaConta> {
  const { conta, contas } = await contaDoElevenLabs(provedorId, dados.contaId);
  const status = contas.find((c) => c.id === conta.id)!.status;
  const guardada = listas.get(conta.id);
  if (guardada && !dados.renovar && Date.now() - guardada.em < VALIDADE_DA_LISTA_MS) return { conta: { ...conta, status }, contas, vozes: guardada.vozes, em: guardada.em };
  const r = await listarVozesElevenLabs(await credenciaisDoElevenLabs(conta.id));
  if (!r.ok) throw new Recusa(`O ElevenLabs recusou a lista de vozes de ${conta.ref}: ${r.mensagem}`, 'Não foi possível listar');
  const em = Date.now();
  listas.set(conta.id, { em, vozes: r.dados });
  return { conta: { ...conta, status }, contas, vozes: r.dados, em };
}

/** Apaga uma voz PRÓPRIA da conta (clonada, criada ou profissional). As prontas são do ElevenLabs e ficam. */
export async function apagarVoz(provedorId: string, dados: { contaId: string; vozId: string }, ator: Ator): Promise<{ nome: string }> {
  const { vozes, conta } = await listarVozes(provedorId, { contaId: dados.contaId, renovar: true });
  const voz = vozes.find((v) => v.id === dados.vozId);
  if (!voz) throw new Recusa(`A voz ${dados.vozId} não está mais em ${conta.ref}.`, 'Voz não encontrada');
  if (!voz.propria) throw new Recusa(`${voz.nome} é uma voz pronta do ElevenLabs: não se apaga, só deixa de ser usada.`, 'Voz pronta');
  const r = await apagarVozElevenLabs(await credenciaisDoElevenLabs(conta.id), voz.id);
  if (!r.ok) throw new Recusa(`O ElevenLabs não apagou ${voz.nome}: ${r.mensagem}`, 'Não foi possível apagar');
  esquecerVozes(conta.id);
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'conta.voz-excluida', alvo: conta.ref, detalhe: `${voz.nome} (${voz.id})`, ip: ator.ip, antes: { voz: voz.id, nome: voz.nome, tipo: voz.tipo } });
  return { nome: voz.nome };
}
