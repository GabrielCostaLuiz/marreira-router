// Buscador e testador de modelos de um provedor (cartão "Modelos servidos" e a busca geral da tela Modelos).
//   - Lista: o que o provedor responde AO VIVO na rota de modelos dele (com a credencial de uma conta, sem custo)
//     somado ao catálogo do motor. Cada modelo diz de onde veio. Guardada 5 min por conta: abrir o buscador de novo
//     não pergunta ao provedor outra vez.
//   - Teste: o pedido mínimo da sondagem ("ping", 1 token) àquele modelo, pela conta escolhida. Gasta 1 token. NÃO
//     mexe no estado da conta (o "Testar conta" é quem faz isso): modelo inexistente não é defeito da conta.
//   - Acrescentar: grava o modelo na lista servida do provedor, na hora, auditado (e o tira da lista de removidos).
//   - Remover (lixeira do cartão): tira da lista servida E põe na de removidos (`hiddenModels`), para o modelo do
//     catálogo do motor não voltar ao cartão como desligado. "Desfazer" (`restaurarModelo`) devolve como estava.
import { textosDoMotor } from '@/i18n/motor';
import { textosDoPainel } from '@/i18n/painel';
import { idiomaDoPedido } from '@/i18n/servidor';
import { z } from 'zod';
import { mensagemLegivel } from '@/engine/falhas';
import { auditar } from '@/server/auditoria';
import { completarCatalogoSemFalhar } from '@/server/catalogo';
import { contaPadraoDoTeste, FRASE_DO_TESTE_DE_FALA } from '@/lib/conta-do-teste';
import { db } from '@/server/db';
import { unicoNoProcesso } from '@/server/unico';
import { estadoVivo } from '@/server/estado';
import { idiomaDaInstancia, invalidarFoto, obterFoto } from '@/server/foto';
import { CredencialIlegivel, garantirTokenValido, lerCredenciais, motivoDaCredencial } from '@/server/proxy/credenciais';
import { chamarConta } from '@/server/proxy/executor';
import { corpoDaSonda, PRAZO_DA_SONDA_S } from '@/server/tarefas/sondagem';
import { listarModelosAoVivo, testarSemCusto, type ListaAoVivo } from '@/upstream';
import { itemDoCatalogo, servicoDoModelo, type ServicoDoModeloDeMidia } from '@/upstream/catalogo';
import { Recusa, type Ator } from './acao';
import { regra } from './validacao';

/** Id de modelo como o provedor escreve: sem espaço (pode ter `/`, `:`, `.`, `@`). Mesmo teto do "Ajustar provedor". */
export const esquemaIdDoModelo = z
  .string()
  .trim()
  .min(1, regra('informeOIdDoModelo'))
  .max(160, regra('idDoModeloLongo', { max: 160 }))
  .regex(/^\S+$/, regra('idDoModeloComEspaco'));

/** De onde o modelo veio: a lista ao vivo, o catálogo do motor, as duas, ou só a lista servida (acrescentado à mão). */
export type OrigemDoModelo = 'ao-vivo' | 'catalogo' | 'ambos' | 'manual';
/** `removido` = tirado pela lixeira do cartão (some de lá; aqui aparece para dar para acrescentar de novo). */
/** `servico` só em provedor só de mídia (fala ou transcrição); `null` = conversa. */
export type ModeloEncontrado = { id: string; nome: string | null; contexto: number | null; origem: OrigemDoModelo; servido: boolean; removido: boolean; servico: ServicoDoModeloDeMidia | null };
type Achado = Omit<ModeloEncontrado, 'removido' | 'servico'>;
export type SituacaoAoVivo =
  | { tipo: 'ok'; total: number; conta: string }
  | { tipo: 'falhou'; conta: string; mensagem: string }
  | { tipo: 'sem-conta' }
  | { tipo: 'sem-lista' };
export type ModelosDoProvedor = {
  provedorId: string;
  nome: string;
  /** O provedor aceita qualquer id pelo prefixo (a lista é só sugestão). */
  repassaModelos: boolean;
  aoVivo: SituacaoAoVivo;
  /** Conta pela qual o teste passa quando ninguém escolhe outra (a primeira ativa). */
  contaPadrao: { id: string; ref: string } | null;
  /** Contas do provedor, para escolher por qual o teste passa. */
  contas: { id: string; ref: string; status: string }[];
  modelos: ModeloEncontrado[];
};

const VALIDADE_DA_LISTA_MS = 5 * 60_000;
/** Tetos das duas listas de um provedor: os modelos que ele serve e os que foram removidos da lista. */
const TETO_DE_SERVIDOS = 500;
const TETO_DE_REMOVIDOS = 2000;
// Uma por processo (ver `unico.ts`).
const listas = unicoNoProcesso('modelos-ao-vivo', () => new Map<string, { em: number; lista: ListaAoVivo | null }>());

type Linha = { id: string; name: string; upstreamId: string; models: string[]; hiddenModels: string[]; config: unknown; accounts: { id: string; alias: string; status: string }[] };

async function linhaDoProvedor(provedorId: string): Promise<Linha> {
  const p = await db().provider.findUnique({
    where: { id: provedorId },
    select: { id: true, name: true, upstreamId: true, models: true, hiddenModels: true, config: true, accounts: { orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }], select: { id: true, alias: true, status: true } } },
  });
  if (!p) throw new Recusa('provedorNaoExiste');
  // O estado vivo do proxy por cima do banco (espera e erro chegam ao banco com atraso).
  const vivo = estadoVivo().sobrepor((await obterFoto()).foto, Date.now());
  const status = new Map(vivo.contas.map((c) => [c.id, c.status]));
  return { ...p, accounts: p.accounts.map((a) => ({ ...a, status: status.get(a.id) ?? a.status })) };
}

/** A conta escolhida (tem de ser do provedor) ou a mais saudável agora (regra em `src/lib/conta-do-teste.ts`). */
function contaDoProvedor(p: Linha, contaId?: string | null) {
  if (contaId) {
    const escolhida = p.accounts.find((a) => a.id === contaId);
    if (!escolhida) throw new Recusa('contaDeOutroProvedor');
    return escolhida;
  }
  return contaPadraoDoTeste(p.accounts);
}

async function credenciaisDaConta(p: Linha, contaId: string) {
  const lidas = await garantirTokenValido(p.upstreamId, contaId, await lerCredenciais(contaId));
  const baseUrl = (p.config as { baseUrl?: unknown } | null)?.baseUrl;
  return { ...lidas, connectionId: contaId, providerSpecificData: { ...lidas.providerSpecificData, ...(typeof baseUrl === 'string' && baseUrl ? { baseUrl } : {}) } };
}

async function listaAoVivo(p: Linha, contaId: string, renovar: boolean): Promise<ListaAoVivo | null> {
  const chave = `${p.id}:${contaId}`;
  const guardada = listas.get(chave);
  if (!renovar && guardada && Date.now() - guardada.em < VALIDADE_DA_LISTA_MS) return guardada.lista;
  const idioma = await idiomaDoPedido();
  let lista: ListaAoVivo | null;
  try {
    lista = await listarModelosAoVivo(p.upstreamId, await credenciaisDaConta(p, contaId), idioma);
  } catch (e) {
    lista = { ok: false, url: '', status: e instanceof CredencialIlegivel ? 401 : 0, mensagem: motivoDaCredencial(e, idioma) };
  }
  // Falha não fica guardada: a próxima abertura tenta de novo.
  if (lista?.ok !== false) listas.set(chave, { em: Date.now(), lista });
  return lista;
}

function refDaConta(p: Linha, conta: { alias: string }) {
  return `${p.id}@${conta.alias}`;
}

/** Os modelos de um provedor: ao vivo (pela conta escolhida ou a primeira ativa) + catálogo do motor + os já servidos. */
export async function modelosDoProvedor(provedorId: string, opcoes: { contaId?: string | null; renovar?: boolean } = {}): Promise<ModelosDoProvedor> {
  const p = await linhaDoProvedor(provedorId);
  const item = itemDoCatalogo(p.upstreamId);
  const conta = contaDoProvedor(p, opcoes.contaId);
  const lista = conta ? await listaAoVivo(p, conta.id, Boolean(opcoes.renovar)) : null;
  const aoVivo: SituacaoAoVivo = !conta
    ? { tipo: 'sem-conta' }
    : !lista
      ? { tipo: 'sem-lista' }
      : lista.ok
        ? { tipo: 'ok', total: lista.modelos.length, conta: refDaConta(p, conta) }
        : { tipo: 'falhou', conta: refDaConta(p, conta), mensagem: `${lista.status ? `${lista.status}: ` : ''}${mensagemLegivel(lista.mensagem, await idiomaDoPedido()).slice(0, 240)}` };

  const porId = new Map<string, Achado>();
  const servidos = new Set(p.models);
  for (const m of lista?.ok ? lista.modelos : []) porId.set(m.id, { id: m.id, nome: m.nome, contexto: m.contexto, origem: 'ao-vivo', servido: servidos.has(m.id) });
  for (const m of item?.modelos ?? []) {
    const ja = porId.get(m.id);
    if (ja) porId.set(m.id, { ...ja, nome: ja.nome ?? (m.nome !== m.id ? m.nome : null), origem: 'ambos' });
    else porId.set(m.id, { id: m.id, nome: m.nome !== m.id ? m.nome : null, contexto: null, origem: 'catalogo', servido: servidos.has(m.id) });
  }
  // Servido que nenhuma das duas fontes conhece (acrescentado à mão) também aparece, para dar para testar.
  for (const m of p.models) if (!porId.has(m)) porId.set(m, { id: m, nome: null, contexto: null, origem: 'manual', servido: true });

  const conhecidos = await db().model.findMany({ where: { id: { in: [...porId.keys()] } }, select: { id: true, name: true, contextTokens: true } });
  for (const c of conhecidos) {
    const m = porId.get(c.id)!;
    porId.set(c.id, { ...m, nome: m.nome ?? (c.name !== c.id ? c.name : null), contexto: m.contexto ?? c.contextTokens ?? null });
  }
  return {
    provedorId: p.id,
    nome: p.name,
    repassaModelos: item?.repassaModelos ?? !item,
    aoVivo,
    contaPadrao: conta ? { id: conta.id, ref: refDaConta(p, conta) } : null,
    contas: p.accounts.map((a) => ({ id: a.id, ref: refDaConta(p, a), status: a.status })),
    modelos: [...porId.values()]
      .map((m) => ({ ...m, removido: !m.servido && p.hiddenModels.includes(m.id), servico: servicoDoModelo(p.upstreamId, m.id) }))
      .sort((a, b) => Number(b.servido) - Number(a.servido) || a.id.localeCompare(b.id)),
  };
}

/** Os de todos os provedores (os só de mídia também), em paralelo, cada um com a sua conta padrão. Um que falha não derruba os outros. */
export async function modelosDeTodosOsProvedores(): Promise<ModelosDoProvedor[]> {
  const provedores = await db().provider.findMany({ orderBy: { name: 'asc' }, select: { id: true } });
  const lidos = await Promise.allSettled(provedores.map((p) => modelosDoProvedor(p.id)));
  return lidos.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
}

export type TesteDoModelo =
  | { ok: true; modelo: string; conta: string; em: number; latenciaMs: number; modeloServido: string | null; resposta: string | null; detalhe: string | null }
  | { ok: false; modelo: string; conta: string; em: number; status: number; mensagem: string };

/** O pedido mínimo àquele modelo pela conta escolhida (ou a primeira ativa). Chama o provedor de verdade: só no clique. */
export async function testarModelo(provedorId: string, dados: { modelo: string; contaId?: string | null }, ator: Ator): Promise<TesteDoModelo> {
  const modelo = esquemaIdDoModelo.parse(dados.modelo);
  const p = await linhaDoProvedor(provedorId);
  const servico = servicoDoModelo(p.upstreamId, modelo);
  if (servico === 'transcricao') throw new Recusa('semTesteDeTranscricao');
  const conta = contaDoProvedor(p, dados.contaId);
  if (!conta) throw new Recusa('semContaParaTestar');
  const ref = refDaConta(p, conta);
  if (servico === 'fala') return auditarTeste(p, await testarFala(p, conta.id, ref, modelo), ator);
  const servidor = await obterFoto();
  const resultado = await chamarConta({
    id: `teste-modelo-${conta.id}-${Date.now()}`,
    conta: { contaId: conta.id, upstreamId: p.upstreamId, provedorId: p.id },
    modelo,
    endpoint: '/v1/chat/completions',
    corpo: corpoDaSonda(modelo),
    formato: 'openai',
    cabecalhos: {},
    userAgent: '',
    prazoS: PRAZO_DA_SONDA_S,
    servidor,
  });
  let teste: TesteDoModelo;
  if (resultado.ok) {
    let modeloServido: string | null = null;
    let resposta: string | null = null;
    try {
      const corpo = (await resultado.resposta.json()) as { model?: unknown; choices?: { message?: { content?: unknown } }[] };
      modeloServido = typeof corpo.model === 'string' && corpo.model !== modelo ? corpo.model : null;
      const texto = corpo.choices?.[0]?.message?.content;
      resposta = typeof texto === 'string' && texto.trim() ? texto.trim().slice(0, 80) : null;
    } catch {
      // resposta sem corpo legível: o provedor atendeu, e é isso que o teste confere
    }
    teste = { ok: true, modelo, conta: ref, em: Date.now(), latenciaMs: resultado.latenciaMs, modeloServido, resposta, detalhe: null };
  } else {
    teste = { ok: false, modelo, conta: ref, em: Date.now(), status: resultado.status, mensagem: mensagemLegivel(resultado.mensagem, await idiomaDoPedido()).slice(0, 300) };
  }
  return auditarTeste(p, teste, ator);
}

/**
 * Teste de um modelo de FALA (ElevenLabs): gera a frase curta com a primeira voz da conta. A lista de vozes não gasta
 * crédito e já confere a chave; a fala gasta os caracteres da frase. Mesma rota do proxy (`/v1/audio/speech`).
 */
async function testarFala(p: Linha, contaId: string, ref: string, modelo: string): Promise<TesteDoModelo> {
  const idioma = await idiomaDoPedido();
  const t = textosDoPainel[idioma].testes;
  const falhou = (status: number, mensagem: string): TesteDoModelo => ({ ok: false, modelo, conta: ref, em: Date.now(), status, mensagem: mensagemLegivel(mensagem, idioma).slice(0, 300) });
  let vozes;
  try {
    vozes = await testarSemCusto(p.upstreamId, await credenciaisDaConta(p, contaId), idioma);
  } catch (e) {
    return falhou(e instanceof CredencialIlegivel ? 401 : 0, motivoDaCredencial(e, idioma));
  }
  if (!vozes) throw new Recusa('semTesteDeFala');
  if (!vozes.ok) return falhou(vozes.status, vozes.mensagem);
  const voz = vozes.vozes[0];
  // Chave sem permissão de listar vozes: o teste não tem como escolher uma. A fala pela API pode funcionar com o id
  // da voz em `voice`; o painel não afirma nem nega isso sem gastar crédito.
  if (!voz && vozes.semVozes) return falhou(401, t.semVozParaTestar(vozes.semVozes));
  if (!voz) return falhou(0, t.nenhumaVoz);
  const resultado = await chamarConta({
    id: `teste-modelo-${contaId}-${Date.now()}`,
    conta: { contaId, upstreamId: p.upstreamId, provedorId: p.id },
    modelo,
    endpoint: '/v1/audio/speech',
    corpo: { model: modelo, input: FRASE_DO_TESTE_DE_FALA, voice: voz.id },
    formato: 'openai',
    cabecalhos: {},
    userAgent: '',
    prazoS: PRAZO_DA_SONDA_S,
    servidor: await obterFoto(),
  });
  if (!resultado.ok) return falhou(resultado.status, resultado.mensagem);
  void resultado.resposta.body?.cancel().catch(() => undefined);
  return { ok: true, modelo, conta: ref, em: Date.now(), latenciaMs: resultado.latenciaMs, modeloServido: null, resposta: null, detalhe: t.gerou(FRASE_DO_TESTE_DE_FALA, voz.nome) };
}

async function auditarTeste(p: Linha, teste: TesteDoModelo, ator: Ator): Promise<TesteDoModelo> {
  const { modelo, conta: ref } = teste;
  const { semResposta } = textosDoMotor[await idiomaDaInstancia()];
  await auditar({
    atorId: ator.id,
    atorNome: ator.nome,
    acao: 'modelo.testado',
    alvo: `${p.id}/${modelo}`,
    detalhe: ({ modelo: d }) => (teste.ok ? d.respondeu(teste.latenciaMs, ref) : d.falhou(String(teste.status || semResposta), ref, teste.mensagem.slice(0, 120))),
    ip: ator.ip,
  });
  return teste;
}

/** Põe o modelo na lista servida do provedor (na hora) e o tira da de removidos. Já servido = nada muda. */
export async function acrescentarModelo(provedorId: string, dados: { modelo: string }, ator: Ator): Promise<{ modelo: string; jaServido: boolean }> {
  const modelo = esquemaIdDoModelo.parse(dados.modelo);
  const p = await linhaDoProvedor(provedorId);
  const servido = p.models.includes(modelo);
  const oculto = p.hiddenModels.includes(modelo);
  if (servido && !oculto) return { modelo, jaServido: true };
  if (!servido && p.models.length >= TETO_DE_SERVIDOS) throw new Recusa('modelosListaCheia', { teto: TETO_DE_SERVIDOS });
  const depois = { modelos: servido ? p.models : [...p.models, modelo], removidos: p.hiddenModels.filter((m) => m !== modelo) };
  await gravarListas(p, depois);
  if (!servido) await completarCatalogoSemFalhar();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'provedor.modelo-acrescentado', alvo: p.name, detalhe: modelo, ip: ator.ip, antes: listasDe(p), depois });
  return { modelo, jaServido: servido };
}

/** Lixeira do cartão: tira da lista servida e põe na de removidos (some do cartão, mesmo vindo do catálogo do motor). */
export async function removerModelo(provedorId: string, dados: { modelo: string }, ator: Ator): Promise<{ modelo: string; estavaServido: boolean }> {
  const modelo = esquemaIdDoModelo.parse(dados.modelo);
  const p = await linhaDoProvedor(provedorId);
  const estavaServido = p.models.includes(modelo);
  if (!estavaServido && p.hiddenModels.includes(modelo)) return { modelo, estavaServido };
  if (p.hiddenModels.length >= TETO_DE_REMOVIDOS) throw new Recusa('removidosListaCheia', { teto: TETO_DE_REMOVIDOS });
  const depois = { modelos: p.models.filter((m) => m !== modelo), removidos: [...p.hiddenModels, modelo] };
  await gravarListas(p, depois);
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'provedor.modelo-removido', alvo: p.name, detalhe: modelo, ip: ator.ip, antes: listasDe(p), depois });
  return { modelo, estavaServido };
}

/** "Desfazer" da lixeira: tira da lista de removidos e, se estava servido antes, volta a servir. */
export async function restaurarModelo(provedorId: string, dados: { modelo: string; servir: boolean }, ator: Ator): Promise<{ modelo: string }> {
  const modelo = esquemaIdDoModelo.parse(dados.modelo);
  const p = await linhaDoProvedor(provedorId);
  const servir = dados.servir && !p.models.includes(modelo);
  if (!servir && !p.hiddenModels.includes(modelo)) return { modelo };
  const depois = { modelos: servir ? [...p.models, modelo] : p.models, removidos: p.hiddenModels.filter((m) => m !== modelo) };
  await gravarListas(p, depois);
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'provedor.modelo-restaurado', alvo: p.name, detalhe: modelo, ip: ator.ip, antes: listasDe(p), depois });
  return { modelo };
}

const listasDe = (p: Linha) => ({ modelos: p.models, removidos: p.hiddenModels });

async function gravarListas(p: Linha, listas: { modelos: string[]; removidos: string[] }) {
  await db().provider.update({ where: { id: p.id }, data: { models: listas.modelos, hiddenModels: listas.removidos } });
  invalidarFoto();
}

/** Para os testes: esquece as listas guardadas. */
export function esquecerListasDeModelos() {
  listas.clear();
}
