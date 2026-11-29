// Vozes das contas do ElevenLabs no painel: listar (com a prévia para ouvir), criar por descrição, clonar por envio e
// apagar. Cada operação fala com a conta escolhida, pela chave dela; a lista fica guardada 5 min por conta e é esquecida
// quando algo muda. Os áudios da clonagem só passam adiante: nada fica gravado aqui.
import { contaPadraoDoTeste } from '@/lib/conta-do-teste';
import { EXTENSAO_DE_AUDIO, LIMITE_DA_CLONAGEM, LIMITES_DA_VOZ, LIMITES_DO_DESENHO } from '@/lib/vozes';
import { z } from 'zod';
import {
  apagarVozElevenLabs,
  clonarVozElevenLabs,
  desenharVozElevenLabs,
  listarVozesElevenLabs,
  salvarVozDesenhadaElevenLabs,
  UPSTREAM_ELEVENLABS,
  type CredenciaisDoMotor,
  type PreviaDeVoz,
  type VozDaConta,
} from '@/upstream';
import { auditar } from '@/server/auditoria';
import { db } from '@/server/db';
import { unicoNoProcesso } from '@/server/unico';
import { CredencialIlegivel, garantirTokenValido, lerCredenciais } from '@/server/proxy/credenciais';
import { Recusa, type Ator } from './acao';

const VALIDADE_DA_LISTA_MS = 5 * 60_000;
// Uma por processo (ver `unico.ts`): clonar voz passa por uma rota e listar por uma ação, cada uma numa cópia deste
// módulo. Com um mapa por cópia, a voz clonada só aparecia na lista 5 minutos depois.
const listas = unicoNoProcesso('vozes-da-conta', () => new Map<string, { em: number; vozes: VozDaConta[] }>());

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
  if (!voz.propria) {
    if (voz.tipo === 'library') throw new Recusa(`${voz.nome} veio da biblioteca do ElevenLabs e é de quem a publicou: o painel só apaga as vozes que esta conta criou ou clonou.`, 'Voz da biblioteca');
    throw new Recusa(`${voz.nome} é uma voz pronta do ElevenLabs: não se apaga, só deixa de ser usada.`, 'Voz pronta');
  }
  const r = await apagarVozElevenLabs(await credenciaisDoElevenLabs(conta.id), voz.id);
  if (!r.ok) throw new Recusa(`O ElevenLabs não apagou ${voz.nome}: ${r.mensagem}`, 'Não foi possível apagar');
  esquecerVozes(conta.id);
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'conta.voz-excluida', alvo: conta.ref, detalhe: `${voz.nome} (${voz.id})`, ip: ator.ip, antes: { voz: voz.id, nome: voz.nome, tipo: voz.tipo } });
  return { nome: voz.nome };
}

const { descricao: DESCRICAO, texto: TEXTO } = LIMITES_DO_DESENHO;
const nomeDaVoz = z.string().trim().min(1, 'Dê um nome à voz.').max(LIMITES_DA_VOZ.nome, `O nome passa de ${LIMITES_DA_VOZ.nome} caracteres.`);
const descricaoDoDesenho = z
  .string()
  .trim()
  .min(DESCRICAO.min, `Descreva a voz com pelo menos ${DESCRICAO.min} caracteres.`)
  .max(DESCRICAO.max, `A descrição passa de ${DESCRICAO.max} caracteres.`);
const textoDeExemplo = z
  .string()
  .trim()
  .max(TEXTO.max, `O texto de exemplo passa de ${TEXTO.max} caracteres.`)
  .nullish()
  .transform((t) => t || null)
  .refine((t) => t === null || t.length >= TEXTO.min, `O texto de exemplo precisa de pelo menos ${TEXTO.min} caracteres (ou deixe em branco).`);

export const esquemaDesenhoDeVoz = z.object({ contaId: z.string().min(1).max(80), descricao: descricaoDoDesenho, texto: textoDeExemplo });
export const esquemaVozDesenhada = z.object({ contaId: z.string().min(1).max(80), idGerado: z.string().min(1).max(200), nome: nomeDaVoz, descricao: descricaoDoDesenho });

export type DesenhoDeVoz = { conta: string; previas: PreviaDeVoz[]; texto: string | null };

/** Prévias de uma voz descrita em texto. Gasta créditos da conta, e nada fica salvo até escolher uma. */
export async function desenharVoz(provedorId: string, dados: z.input<typeof esquemaDesenhoDeVoz>): Promise<DesenhoDeVoz> {
  const d = esquemaDesenhoDeVoz.parse(dados);
  const { conta } = await contaDoElevenLabs(provedorId, d.contaId);
  const r = await desenharVozElevenLabs(await credenciaisDoElevenLabs(conta.id), { descricao: d.descricao, texto: d.texto });
  if (!r.ok) throw new Recusa(`O ElevenLabs não gerou as prévias em ${conta.ref}: ${r.mensagem}`, 'Não foi possível gerar');
  if (!r.dados.previas.length) throw new Recusa('O ElevenLabs não devolveu nenhuma prévia. Tente outra descrição.', 'Sem prévias');
  return { conta: conta.ref, previas: r.dados.previas, texto: r.dados.texto };
}

/** Salva a prévia escolhida como voz da conta. */
export async function salvarVozDesenhada(provedorId: string, dados: z.input<typeof esquemaVozDesenhada>, ator: Ator): Promise<{ vozId: string; nome: string }> {
  const d = esquemaVozDesenhada.parse(dados);
  const { conta } = await contaDoElevenLabs(provedorId, d.contaId);
  const r = await salvarVozDesenhadaElevenLabs(await credenciaisDoElevenLabs(conta.id), { idGerado: d.idGerado, nome: d.nome, descricao: d.descricao });
  if (!r.ok) throw new Recusa(`O ElevenLabs não salvou a voz em ${conta.ref}: ${r.mensagem}`, 'Não foi possível salvar');
  esquecerVozes(conta.id);
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'conta.voz-criada', alvo: conta.ref, detalhe: `${d.nome} (${r.dados.vozId})`, ip: ator.ip, depois: { voz: r.dados.vozId, nome: d.nome, descricao: d.descricao } });
  return { vozId: r.dados.vozId, nome: d.nome };
}

export const esquemaClonagem = z.object({
  contaId: z.string().min(1).max(80),
  nome: nomeDaVoz,
  descricao: z
    .string()
    .trim()
    .max(LIMITES_DA_VOZ.descricaoDaClonagem, `A descrição passa de ${LIMITES_DA_VOZ.descricaoDaClonagem} caracteres.`)
    .nullish()
    .transform((t) => t || null),
  removerRuido: z.boolean(),
  autorizado: z.boolean(),
});

/**
 * Clonagem instantânea: as amostras viram uma voz da conta. Só com a marcação de que o dono da voz autorizou (os termos
 * do ElevenLabs exigem o consentimento de quem fala).
 */
export async function clonarVoz(
  provedorId: string,
  dados: z.input<typeof esquemaClonagem> & { arquivos: File[] },
  ator: Ator,
): Promise<{ vozId: string; nome: string; precisaVerificar: boolean }> {
  const d = esquemaClonagem.parse(dados);
  if (!d.autorizado) throw new Recusa('Marque que você tem autorização de quem é dono desta voz. Sem ela, a voz não é clonada.', 'Falta a autorização');
  const arquivos = dados.arquivos.filter((a) => a.size > 0);
  if (!arquivos.length) throw new Recusa('Escolha pelo menos um áudio com a voz (1 a 2 minutos de fala limpa já bastam).', 'Falta o áudio');
  if (arquivos.length > LIMITE_DA_CLONAGEM.arquivos) throw new Recusa(`São no máximo ${LIMITE_DA_CLONAGEM.arquivos} áudios por voz.`, 'Áudios demais');
  const estranhos = arquivos.filter((a) => !a.type.startsWith('audio/') && !EXTENSAO_DE_AUDIO.test(a.name));
  if (estranhos.length) throw new Recusa(`Não parece áudio: ${estranhos.map((a) => a.name).join(', ')}.`, 'Arquivo que não é áudio');
  if (arquivos.reduce((t, a) => t + a.size, 0) > LIMITE_DA_CLONAGEM.bytes) throw new Recusa('Os áudios passam de 50 MB juntos. Envie menos amostras ou amostras mais curtas.', 'Áudios grandes demais');
  const { conta } = await contaDoElevenLabs(provedorId, d.contaId);
  const r = await clonarVozElevenLabs(await credenciaisDoElevenLabs(conta.id), { nome: d.nome, descricao: d.descricao, removerRuido: d.removerRuido, arquivos });
  if (!r.ok) throw new Recusa(`O ElevenLabs não clonou a voz em ${conta.ref}: ${r.mensagem}`, 'Não foi possível clonar');
  esquecerVozes(conta.id);
  const amostras = arquivos.length === 1 ? '1 amostra' : `${arquivos.length} amostras`;
  await auditar({
    atorId: ator.id,
    atorNome: ator.nome,
    acao: 'conta.voz-clonada',
    alvo: conta.ref,
    detalhe: `${d.nome} (${r.dados.vozId}), ${amostras}`,
    ip: ator.ip,
    depois: { voz: r.dados.vozId, nome: d.nome, amostras: arquivos.map((a) => ({ nome: a.name, bytes: a.size })), removerRuido: d.removerRuido, autorizado: true },
  });
  return { vozId: r.dados.vozId, nome: d.nome, precisaVerificar: r.dados.precisaVerificar };
}
