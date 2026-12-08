// Simulador de rota: o plano que o proxy montaria para uma requisição de teste, com o MESMO `planejar` do `/v1` e o
// estado vivo das contas, sem chamar provedor nenhum (é o `X-MR-Dry-Run: 1` com formulário). Ler afinidade e rodízio
// não muda nada: só o executor avança o rodízio e grava a afinidade depois de servir.
import { z } from 'zod';
import { planejar } from '@/engine/planejar';
import type { Pedido, TipoDeAnexo } from '@/engine/tipos';
import { textosDoPainel } from '@/i18n/painel';
import { idiomaDoPedido } from '@/i18n/servidor';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { chaveDoBanco, obterFoto } from '@/server/foto';
import { gastoDaChave } from '@/server/proxy/chave';
import { custoDoUso, listaDoCabecalho } from '@/server/proxy/pedido-http';
import { comoChegaOAnexo, comoChegaOSchema, FORMATS } from '@/upstream';
import type { FontesDeModelo } from '@/components/seletor-lista';
import { regra } from './validacao';

export const CLIENTES_DE_EXEMPLO = ['claude-cli/2.4.1', 'codex-cli/0.61', 'cursor/1.9', 'opencode/1.2', 'github-actions', 'curl/8.9'];

const texto = (max: number) => z.string().trim().max(max).default('');

export const esquemaDaSimulacao = z.object({
  chave: z.string().trim().min(1, regra('escolhaAChave')).max(100),
  modelo: z.string().trim().min(1, regra('informeOModelo')).max(300),
  cliente: texto(200),
  tokens: z.coerce.number().int().min(0).max(10_000_000).default(1000),
  contas: texto(500),
  sessao: texto(200),
  ip: texto(64),
  imagem: z.boolean().default(false),
  audio: z.boolean().default(false),
  video: z.boolean().default(false),
  /** O pedido traz um PDF (como a imagem, simula `/v1/chat/completions`). */
  pdf: z.boolean().default(false),
  /** O pedido traz JSON schema de saída (simula um cliente OpenAI: `/v1/chat/completions`). */
  schema: z.boolean().default(false),
});
export type Simulacao = z.infer<typeof esquemaDaSimulacao>;

/** A simulação que a URL descreve, ou `null` quando falta a chave ou o modelo (a tela só mostra o formulário). */
export function simulacaoDaUrl(params: Record<string, string | string[] | undefined>): Simulacao | null {
  const um = (k: string) => (typeof params[k] === 'string' ? params[k] : undefined);
  const lido = esquemaDaSimulacao.safeParse({
    chave: um('chave'),
    modelo: um('modelo'),
    cliente: um('cliente'),
    tokens: um('tokens') || undefined,
    contas: um('contas'),
    sessao: um('sessao'),
    ip: um('ip'),
    imagem: um('imagem') === '1',
    audio: um('audio') === '1',
    video: um('video') === '1',
    pdf: um('pdf') === '1',
    schema: um('schema') === '1',
  });
  return lido.success ? lido.data : null;
}

/** Os anexos marcados no formulário, conferidos como no proxy para um cliente em `/v1/chat/completions`. */
function anexosDaSimulacao(s: Simulacao): Pedido['anexos'] {
  // O vídeo chega no mesmo campo da imagem, então é conferido como ela.
  const tipos: TipoDeAnexo[] = [...(s.imagem || s.video ? ['imagem' as const] : []), ...(s.pdf ? ['pdf' as const] : []), ...(s.audio ? ['audio' as const] : [])];
  return tipos.length ? { tipos, chega: (p, modelo, tipo) => comoChegaOAnexo(p.upstreamId, modelo, FORMATS.OPENAI, tipo) } : null;
}

export async function simularRota(s: Simulacao, agora = Date.now()) {
  const linha = await db().apiKey.findUnique({ where: { id: s.chave } });
  if (!linha) return null;
  const chave = chaveDoBanco(linha);
  const servidor = await obterFoto();
  const estado = estadoVivo();
  const viva = estado.sobrepor(servidor.foto, agora);
  // O rastro gravado sai no idioma da instância; este é só para quem está olhando.
  const foto = { ...viva, padroes: { ...viva.padroes, idioma: await idiomaDoPedido() } };
  const sessao = s.sessao || null;
  const pedido: Pedido = {
    chave,
    modelo: s.modelo,
    contasDoCabecalho: listaDoCabecalho(s.contas || null),
    excluirDoCabecalho: [],
    estrategiaDoCabecalho: null,
    userAgent: s.cliente,
    endpoint: '/v1/chat/completions',
    tokensDeEntrada: s.tokens,
    temImagem: s.imagem,
    temAudio: s.audio,
    temVideo: s.video,
    anexos: anexosDaSimulacao(s),
    garanteSchema: s.schema ? (p) => comoChegaOSchema(p.upstreamId, FORMATS.OPENAI) === 'nativo' : null,
    sessao,
    ip: s.ip || null,
    gasto: await gastoDaChave(chave.id, foto.padroes.fuso, agora),
    agora,
    aleatorio: Math.random,
    afinidade: (chaveDoAlvo) => (sessao ? estado.afinidade(sessao, chaveDoAlvo, agora) : null),
    rodizio: (chaveDoAlvo) => estado.rodizio(chaveDoAlvo),
  };
  const plano = planejar(foto, pedido);

  // A primeira candidata do primeiro estágio com candidatas é a que o executor tenta primeiro.
  const indice = plano.bloqueio ? -1 : plano.estagios.findIndex((e) => e.candidatas.length > 0);
  const estagio = indice >= 0 ? plano.estagios[indice]! : null;
  const candidata = estagio?.candidatas[0] ?? null;
  let escolhida = null;
  if (estagio && candidata) {
    const [conta, provedor] = [foto.contas.find((c) => c.id === candidata.contaId), foto.provedores.find((p) => p.id === candidata.provedorId)];
    const detalhe = await db().account.findUnique({ where: { id: candidata.contaId }, select: { label: true, plan: true } });
    // Só a entrada tem preço conhecido antes da resposta; a saída depende do que o modelo escrever.
    const entrada = custoDoUso({ entrada: s.tokens, saida: 0, cache: 0, escritaDeCache: 0 }, foto.modelos.find((m) => m.id === estagio.modelo));
    escolhida = {
      estagio: indice,
      ref: candidata.ref,
      contaId: candidata.contaId,
      provedorId: candidata.provedorId,
      provedorNome: provedor?.nome ?? candidata.provedorId,
      modelo: estagio.modelo,
      rotulo: detalhe?.label ?? conta?.rotulo ?? '',
      plano: detalhe?.plan ?? null,
      p95Ms: foto.estatisticas[candidata.contaId]?.p95Ms ?? null,
      sticky: estagio.sticky,
      custoZero: candidata.custoZero,
      custoDaEntradaUsd: entrada === null ? null : candidata.custoZero ? 0 : entrada,
      equivalenteDaEntradaUsd: entrada,
    };
  }
  return { chave: { id: chave.id, nome: chave.nome }, plano, escolhida };
}

export type ResultadoDaSimulacao = NonNullable<Awaited<ReturnType<typeof simularRota>>>;

/** O que a tela oferece: chaves (ativas primeiro) e sugestões de modelo tiradas da configuração de verdade. */
export async function dadosDoSimulador() {
  const [{ foto }, chaves] = await Promise.all([obterFoto(), db().apiKey.findMany({ orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], select: { id: true, name: true, status: true } })]);
  // Tudo o que dá para pedir, pela fonte do nome: é assim que o campo de modelo agrupa a lista.
  const diretos = foto.provedores.flatMap((p) => p.modelos.filter((m) => m !== '*').map((m) => `${p.id}/${m}`));
  for (const c of foto.contas.slice(0, 8)) {
    const m = foto.provedores.find((p) => p.id === c.provedorId)?.modelos.find((x) => x !== '*');
    if (m) diretos.push(`${c.provedorId}/${m}@${c.alias}`);
  }
  const sugestoes: FontesDeModelo = {
    combos: foto.combos.map((c) => c.id),
    virtuais: foto.modelosVirtuais.map((v) => v.id),
    modelos: foto.modelos.map((m) => ({ id: m.id, nome: m.nome })),
    diretos,
  };

  // Exemplos prontos montados com o que existe (nada de nome inventado que daria "não encontrado").
  const ativa = chaves.find((k) => k.status === 'active');
  const combo = foto.combos.find((c) => c.ativo);
  const conta = foto.contas.find((c) => c.status !== 'paused');
  const modeloDaConta = conta ? foto.provedores.find((p) => p.id === conta.provedorId)?.modelos.find((x) => x !== '*') : undefined;
  const automatico = foto.provedores.find((p) => p.autoRoute)?.modelos.find((x) => x !== '*');
  const t = textosDoPainel[await idiomaDoPedido()].exemplos;
  const exemplos: Array<{ rotulo: string; s: Simulacao }> = [];
  if (ativa) {
    const base = { chave: ativa.id, cliente: 'claude-cli/2.4.1', tokens: 30_000, contas: '', sessao: '', ip: '', imagem: false, pdf: false, audio: false, video: false, schema: false };
    if (combo) exemplos.push({ rotulo: t.combo(combo.id), s: { ...base, modelo: combo.id, tokens: 42_000 } });
    if (conta && modeloDaConta) exemplos.push({ rotulo: t.conta, s: { ...base, modelo: `${conta.provedorId}/${modeloDaConta}@${conta.alias}` } });
    if (automatico) exemplos.push({ rotulo: t.automatico, s: { ...base, modelo: automatico, cliente: 'codex-cli/0.61' } });
    if (automatico) exemplos.push({ rotulo: t.contextoGigante, s: { ...base, modelo: automatico, tokens: 320_000 } });
    if (combo) exemplos.push({ rotulo: t.comImagem, s: { ...base, modelo: combo.id, imagem: true } });
    if (combo) exemplos.push({ rotulo: t.comSchema, s: { ...base, modelo: combo.id, cliente: t.agenteComSchema, schema: true } });
    exemplos.push({ rotulo: t.modeloInexistente, s: { ...base, modelo: t.modeloInexistenteId } });
  }
  const revogada = chaves.find((k) => k.status === 'revoked');
  if (revogada && combo) exemplos.push({ rotulo: t.chaveRevogada, s: { chave: revogada.id, modelo: combo.id, cliente: 'curl/8.9', tokens: 1000, contas: '', sessao: '', ip: '', imagem: false, pdf: false, audio: false, video: false, schema: false } });

  return { chaves, sugestoes, exemplos, padrao: exemplos[0]?.s ?? null };
}
