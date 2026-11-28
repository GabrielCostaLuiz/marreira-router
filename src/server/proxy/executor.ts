// O executor do proxy `/v1`: autentica a chave, pede o plano ao motor de roteamento e percorre as candidatas chamando
// o motor do 9router (`handleChatCore`) UMA conta por tentativa. Troca de conta só acontece antes de qualquer byte ir
// ao cliente (a decisão sai do resultado da tentativa, que volta antes do corpo). Depois disso a resposta segue com
// keep-alive, os cabeçalhos X-MR-* e o registro em lote.
//
// O que corrige do 9router: pedido sem `stream` responde JSON (lá, SSE); erro de credencial do PROVEDOR não volta
// como 401 (o Claude Code acharia que a chave do Marreira Router morreu e pediria login); a mensagem de "prompt is
// too long" volta como veio (é ela que dispara a compactação do Claude Code); nenhuma troca de modelo é calada.
import { classificarFalha, decidir, efeitoNaConta, mensagemLegivel, PAUSA_ANTES_DE_REPETIR_MS, repeteNaMesmaConta, type ClasseDeFalha } from '@/engine/falhas';
import { planejar, planoParaOCliente } from '@/engine/planejar';
import type { Candidata, Chave, EstagioPlanejado, Foto, PassoDoRastro, Pedido, Plano } from '@/engine/tipos';
import { ENDPOINTS_ROTEADOS } from '@/lib/api-publica';
import { logDaArea } from '@/lib/log';
import { estadoVivo, type EstadoVivo } from '@/server/estado';
import { obterFoto, type FotoDoServidor } from '@/server/foto';
import {
  chamarElevenLabs,
  chamarMidia,
  comoChegaOSchema,
  comTentativa,
  desembrulharSseGemini,
  detectFormatByEndpoint,
  estimateInputTokens,
  FORMATS,
  handleChatCore,
  juntarSseGemini,
  logParaOMotor,
  NOME_DO_SERVICO,
  pedeJsonSchema,
  problemaNoDestino,
  serveOServico,
  SERVICO_DO_ENDPOINT,
  sessaoDoCliente,
  type CredenciaisDoMotor,
  type ResultadoDoChatCore,
  type ResultadoNativo,
  type ServicoDeMidia,
  type UsoDeTokens,
} from '@/upstream';
import { autenticar, gastoDaChave, somarGastoPendente } from './chave';
import { aoRenovarNoMotor, CredencialIlegivel, garantirTokenValido, lerCredenciais } from './credenciais';
import { comKeepAlive } from './keepalive';
import { reservar } from './limitador';
import { cabecalhoLigado, custoDoUso, estrategiaDoCabecalho, ipDoCliente, listaDoCabecalho, nomeDoCliente, saltosDeProxy, sessaoDoPedido, temImagem } from './pedido-http';
import { novoIdDeRequisicao, registrar, type Registro, type Tentativa } from './registro';
import { respostaDeErro } from './respostas';

const log = logDaArea('proxy');

/** Rota do formato Gemini (`/v1beta/models/{modelo}:generateContent` e `:streamGenerateContent`), como fica no registro. */
export const ENDPOINT_GEMINI = '/v1beta/models:generateContent' satisfies EndpointDoProxy;

export type EndpointDoProxy = (typeof ENDPOINTS_ROTEADOS)[number];

const servicoDo = (endpoint: EndpointDoProxy): ServicoDeMidia | null => (SERVICO_DO_ENDPOINT as Partial<Record<string, ServicoDeMidia>>)[endpoint] ?? null;

/** Teto de tentativas de uma requisição, somando todos os estágios. */
const MAX_TENTATIVAS = 10;
/** Sem stream, o motor só devolve quando a geração inteira acabou: o prazo do estágio não pode cortar resposta longa. */
const PRAZO_MINIMO_SEM_STREAM_S = 300;
/** Cabeçalhos do cliente que nunca seguem para o provedor (a chave do Marreira Router, cookies, os nossos X-MR-*). */
const CABECALHOS_QUE_NAO_SEGUEM = /^(authorization|x-api-key|x-goog-api-key|xi-api-key|cookie|x-mr-.*)$/i;

export type Resultado =
  | { ok: true; resposta: Response; latenciaMs: number; uso: () => UsoDeTokens | null }
  | { ok: false; status: number; mensagem: string; estourouTempo: boolean; renovaEm: number | null; latenciaMs: number };

type Contexto = {
  id: string;
  inicio: number;
  endpoint: EndpointDoProxy;
  corpo: Record<string, unknown>;
  /** Só na transcrição: o formulário com o áudio (o `corpo` traz os campos de texto dele). */
  formulario: FormData | null;
  querStream: boolean;
  cabecalhos: Record<string, string>;
  userAgent: string;
  formato: string;
  sessao: string | null;
  servidor: FotoDoServidor;
  foto: Foto;
  estado: EstadoVivo;
  plano: Plano;
  explicar: boolean;
  /** O cliente pediu saída num JSON schema (`response_format`, `text.format` ou `output_config.format`). */
  pedeSchema: boolean;
  /** Cancela quando o cliente fecha a conexão (o Next aborta o `request.signal`): para o laço e o provedor. */
  sinal: AbortSignal;
  /** Passagem nativa: o pedido cru (método, caminho, bytes do corpo). Null nas rotas compatíveis. */
  nativo: (PedidoNativo & { corpo: ArrayBuffer | null }) | null;
  registroBase: Omit<Registro, 'status' | 'contaServidaId' | 'modeloServido' | 'latenciaMs' | 'primeiroTokenMs' | 'uso' | 'custoUsd' | 'equivalenteUsd' | 'motivoDoBloqueio' | 'rastro' | 'tentativas'>;
};

const cortar = (texto: string, n: number) => (texto.length > n ? `${texto.slice(0, n - 1)}…` : texto);

/**
 * Quem chama de dentro (a conversa de teste do painel) passa a chave já resolvida pelo id e o IP de quem está no painel:
 * o resto do caminho (escopo, limites, orçamento, rota, registro) é o mesmo de um pedido de fora.
 */
export type PedidoInterno = { chave: Chave; ip: string | null };

/** No formato Gemini o modelo e o stream vêm do CAMINHO (`models/{modelo}:streamGenerateContent`), não do corpo. */
export type PedidoGemini = { modelo: string; stream: boolean };

/**
 * Passagem nativa (`/v1/elevenlabs/*`): o pedido segue CRU ao provedor, sem tradução, pela mesma rota de chave, plano,
 * troca de conta e registro. Quem monta é `src/server/proxy/elevenlabs.ts` (caminho conferido, nível da chave).
 */
export type PedidoNativo = {
  /** O provedor no motor (`elevenlabs`): só ele serve o pedido. */
  upstreamId: string;
  nomeDoServico: string;
  metodo: string;
  /** `/v1/text-to-speech/<voz>`, já montado e conferido. */
  caminho: string;
  consulta: string;
  /** O "modelo" do pedido (recurso da API + método): separa a espera por modelo e o uso por serviço. */
  recurso: string;
  /** Só endpoint de geração sem estado troca de conta; o resto (criar, apagar, listar) é uma tentativa só. */
  trocaDeConta: boolean;
  /** Resposta em stream (`…/stream`): o prazo é o do provedor; sem stream, o mínimo de 300 s. */
  emStream: boolean;
  limiteDoCorpo: { bytes: number; mensagem: string };
  /** O nível da chave alcança este pedido? Não = a recusa (403 com o código). */
  recusaDaChave: (chave: Chave) => { codigo: string; mensagem: string } | null;
};

/** Lê o corpo cru até o limite, sem guardar mais que isso na memória. `null` = passou do limite. */
async function lerCorpoCru(request: Request, limite: number): Promise<ArrayBuffer | null> {
  if (!request.body) return new ArrayBuffer(0);
  const leitor = request.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > limite) {
      void leitor.cancel().catch(() => undefined);
      return null;
    }
    partes.push(value);
  }
  const junto = new Uint8Array(total);
  let pos = 0;
  for (const parte of partes) {
    junto.set(parte, pos);
    pos += parte.byteLength;
  }
  return junto.buffer;
}

export async function atender(request: Request, endpoint: EndpointDoProxy, interno?: PedidoInterno, gemini?: PedidoGemini, nativo?: PedidoNativo): Promise<Response> {
  const inicio = Date.now();
  const id = novoIdDeRequisicao();
  const erro = (http: number, mensagem: string, extra: Record<string, string> = {}, codigo?: string) =>
    respostaDeErro(endpoint, http, mensagem, { ...(codigo ? { codigo } : {}), cabecalhos: { 'X-MR-Request-Id': id, ...extra } });

  const auth = interno ? { chave: interno.chave } : await autenticar(request.headers);
  if ('erro' in auth) {
    log.warn({ id, endpoint, motivo: auth.erro }, 'pedido sem chave válida');
    const onde = gemini ? 'cabeçalho x-goog-api-key' : nativo ? 'cabeçalho xi-api-key, como o SDK do ElevenLabs manda, ou Authorization: Bearer' : 'Authorization: Bearer mr_live_… ou x-api-key';
    return erro(401, auth.erro === 'ausente' ? `Falta a chave de API do Marreira Router (${onde}).` : 'Chave de API inválida.', {}, 'chave_invalida');
  }
  const { chave } = auth;
  const recusaDaChave = nativo?.recusaDaChave(chave);
  if (recusaDaChave) return erro(403, recusaDaChave.mensagem, {}, recusaDaChave.codigo);

  const servico = servicoDo(endpoint);
  let corpo: Record<string, unknown>;
  let formulario: FormData | null = null;
  let corpoNativo: ArrayBuffer | null = null;
  if (nativo) {
    // O corpo segue cru (JSON, multipart com o boundary, binário): guardado para poder repetir em outra conta.
    corpo = {};
    const declarado = Number(request.headers.get('content-length') ?? 0);
    const semCorpo = nativo.metodo === 'GET' || nativo.metodo === 'HEAD';
    const lido = declarado > nativo.limiteDoCorpo.bytes ? null : semCorpo ? new ArrayBuffer(0) : await lerCorpoCru(request, nativo.limiteDoCorpo.bytes);
    if (!lido) return erro(413, nativo.limiteDoCorpo.mensagem, {}, 'corpo_grande');
    corpoNativo = lido.byteLength ? lido : null;
  } else if (servico === 'transcricao') {
    try {
      formulario = await request.formData();
    } catch {
      return erro(400, 'A transcrição vem em multipart/form-data: o áudio no campo "file" e o modelo em "model".', {}, 'corpo_invalido');
    }
    corpo = Object.fromEntries([...formulario.entries()].filter((e): e is [string, string] => typeof e[1] === 'string'));
  } else {
    try {
      const lido: unknown = await request.json();
      if (!lido || typeof lido !== 'object' || Array.isArray(lido)) throw new Error('não é objeto');
      corpo = lido as Record<string, unknown>;
    } catch {
      return erro(400, 'O corpo do pedido precisa ser um objeto JSON.', {}, 'corpo_invalido');
    }
  }

  // A especificação (OpenAI e Anthropic) diz: sem `stream`, a resposta é JSON. O motor do 9router trata ausente como
  // stream; aqui o campo vai sempre explícito. Mídia não tem stream. No Gemini o stream vem do caminho e o corpo segue
  // sem `stream` (o motor sempre faz stream nesse formato; o executor junta os pedaços quando o cliente não pediu).
  const querStream = gemini ? gemini.stream : !servico && !nativo && corpo.stream === true;
  if (!servico && !gemini && !nativo) corpo.stream = querStream;
  if (endpoint === '/v1/responses/compact') corpo._compact = true;

  const servidor = await obterFoto();
  const agora = Date.now();
  const estado = estadoVivo();
  const foto = estado.sobrepor(servidor.foto, agora);
  const cabecalhos: Record<string, string> = {};
  request.headers.forEach((valor, nome) => {
    if (!CABECALHOS_QUE_NAO_SEGUEM.test(nome)) cabecalhos[nome] = valor;
  });
  const userAgent = request.headers.get('user-agent') ?? '';
  const sessao = sessaoDoPedido(request.headers.get('x-mr-session'), () => sessaoDoCliente(cabecalhos, corpo));
  const tokensDeEntrada = estimateInputTokens(corpo);
  const gasto = await gastoDaChave(chave.id, foto.padroes.fuso, agora);

  // Gemini entra como Antigravity: o tradutor dele aceita o corpo Gemini puro e tem ida e volta no motor.
  const formato = gemini ? FORMATS.ANTIGRAVITY : (detectFormatByEndpoint(endpoint, corpo) ?? FORMATS.OPENAI);
  const pedeSchema = pedeJsonSchema(corpo, formato);
  // Nativo: o "modelo" é o recurso da API, com o prefixo do provedor (explícito, o planejador aceita fora da lista).
  // A lista de modelos e o modelo fixo da chave não valem aqui: quem decide o alcance é o nível da chave.
  const prefixoNativo = nativo ? foto.provedores.find((p) => p.upstreamId === nativo.upstreamId)?.id : undefined;
  const modeloNativo = nativo ? (prefixoNativo ? `${prefixoNativo}/${nativo.recurso}` : nativo.recurso) : null;
  const pedido: Pedido = {
    chave: nativo ? { ...chave, modelos: { mode: 'all', list: [], combos: [], forced: null } } : chave,
    modelo: modeloNativo ?? (gemini ? gemini.modelo : typeof corpo.model === 'string' ? corpo.model : ''),
    contasDoCabecalho: listaDoCabecalho(request.headers.get('x-mr-accounts')),
    excluirDoCabecalho: listaDoCabecalho(request.headers.get('x-mr-exclude')),
    estrategiaDoCabecalho: estrategiaDoCabecalho(request.headers.get('x-mr-strategy')),
    userAgent,
    endpoint,
    tokensDeEntrada,
    temImagem: temImagem(corpo),
    // Paulo, 26/11/2026: conta que não garante o schema fica fora (com o motivo no rastro); sem nenhuma, 400.
    garanteSchema: pedeSchema ? (p) => comoChegaOSchema(p.upstreamId, formato) === 'nativo' : null,
    servico: nativo
      ? { nome: nativo.nomeDoServico, serve: (p) => p.upstreamId === nativo.upstreamId }
      : servico
        ? { nome: NOME_DO_SERVICO[servico], serve: (p) => serveOServico(p.upstreamId, servico) }
        : null,
    sessao,
    ip: interno ? interno.ip : ipDoCliente(request.headers, saltosDeProxy()),
    gasto,
    agora,
    aleatorio: Math.random,
    afinidade: (chaveDoAlvo) => (sessao ? estado.afinidade(sessao, chaveDoAlvo, agora) : null),
    rodizio: (chaveDoAlvo) => estado.rodizio(chaveDoAlvo),
  };
  const plano = planejar(foto, pedido);

  if (cabecalhoLigado(request.headers.get('x-mr-dry-run'))) {
    // Nunca ignorar o pedido de dry-run (a chamada iria ao provedor e gastaria): sem o diagnóstico, recusa.
    if (!chave.seguranca.diagnostico) {
      return erro(403, `A chave "${chave.nome}" não tem o diagnóstico ligado (X-MR-Dry-Run e X-MR-Explain). Ligue em Chaves de API → Segurança.`, {}, 'diagnostico_desligado');
    }
    return Response.json({ object: 'mr.dry_run', id, plan: planoParaOCliente(plano) }, { headers: { 'X-MR-Request-Id': id, 'Cache-Control': 'no-store' } });
  }

  const registroBase: Contexto['registroBase'] = {
    id,
    em: new Date(inicio),
    chaveId: chave.id,
    cliente: nomeDoCliente(userAgent),
    userAgent,
    endpoint,
    modeloPedido: pedido.modelo,
    comboId: plano.comboId,
    regraId: plano.regras[0] ?? null,
    seletor: plano.pedido?.seletor.join(',') || null,
    stream: querStream,
    fuso: foto.padroes.fuso,
    ip: pedido.ip,
  };
  const recusar = (http: number, codigo: string, mensagem: string, extra: Record<string, string> = {}) => {
    registrar({ ...registroBase, status: http, contaServidaId: null, modeloServido: null, latenciaMs: Date.now() - inicio, primeiroTokenMs: null, uso: null, custoUsd: null, equivalenteUsd: null, motivoDoBloqueio: codigo, rastro: plano.passos, tentativas: [] });
    return erro(http, mensagem, extra, codigo);
  };

  if (plano.bloqueio) {
    const { http, codigo, mensagem } = plano.bloqueio;
    return recusar(http, codigo, mensagem, http === 503 ? { 'Retry-After': '30' } : {});
  }

  const reserva = reservar(chave.id, chave.limites, tokensDeEntrada, agora);
  if ('recusa' in reserva) {
    return recusar(429, 'limite_da_chave', `A chave "${chave.nome}" atingiu o ${reserva.recusa.motivo}.`, { 'Retry-After': String(reserva.recusa.tenteEmS) });
  }

  const ctx: Contexto = {
    id,
    inicio,
    endpoint,
    corpo,
    formulario,
    querStream,
    cabecalhos,
    userAgent,
    formato,
    sessao,
    servidor,
    foto,
    estado,
    plano,
    // O rastro (nome de conta, mensagem crua do provedor) só para chave com o diagnóstico ligado.
    explicar: chave.seguranca.diagnostico && cabecalhoLigado(request.headers.get('x-mr-explain')),
    pedeSchema,
    sinal: request.signal,
    nativo: nativo ? { ...nativo, corpo: corpoNativo } : null,
    registroBase,
  };
  let entregueAoStream = false;
  try {
    const resposta = await percorrer(ctx, chave.id, () => {
      entregueAoStream = true;
      return reserva.liberar;
    });
    return resposta;
  } catch (falha) {
    log.error({ id, erro: (falha as Error).message }, 'falha inesperada no executor');
    return erro(500, 'Falha interna do Marreira Router ao atender o pedido.', {}, 'erro_interno');
  } finally {
    if (!entregueAoStream) reserva.liberar();
  }
}

async function percorrer(ctx: Contexto, chaveId: string, entregarAoStream: () => () => void): Promise<Response> {
  const { plano, estado, foto, servidor } = ctx;
  const passos: PassoDoRastro[] = [...plano.passos];
  const tentativas: Tentativa[] = [];
  let ultima: { status: number; mensagem: string; classe: ClasseDeFalha; ref: string } | null = null;
  let menorVolta: number | null = null;
  const haProximo = (i: number) => plano.estagios.slice(i + 1).some((e) => e.candidatas.length > 0);
  if (ctx.nativo) passos.push({ tipo: 'estagio', estado: 'info', titulo: 'Passagem nativa', detalhe: cortar(`${ctx.nativo.metodo} ${ctx.nativo.caminho}`, 300) });
  /** O cliente foi embora: nenhuma conta nova é chamada, e a tentativa cortada não conta como falha da conta. */
  const desistiu = () => {
    passos.push({ tipo: 'fim', estado: 'fail', titulo: 'O cliente desistiu', detalhe: 'A conexão fechou antes da resposta: o pedido ao provedor foi cancelado.' });
    registrar({ ...ctx.registroBase, status: 499, contaServidaId: null, modeloServido: null, latenciaMs: Date.now() - ctx.inicio, primeiroTokenMs: null, uso: null, custoUsd: null, equivalenteUsd: null, motivoDoBloqueio: 'cliente_desistiu', rastro: passos, tentativas });
    return respostaDeErro(ctx.endpoint, 499, 'O cliente fechou a conexão antes da resposta.', { codigo: 'cliente_desistiu', cabecalhos: { 'X-MR-Request-Id': ctx.id } });
  };

  laco: for (const [i, estagio] of plano.estagios.entries()) {
    let noEstagio = 0;
    for (const [j, candidata] of estagio.candidatas.entries()) {
      if (noEstagio >= estagio.tentativas) break;
      if (tentativas.length >= MAX_TENTATIVAS) break laco;
      noEstagio += 1;
      const titulo = `${candidata.ref} · ${estagio.modelo}`;
      // "Novas tentativas" do provedor: repetir na MESMA conta antes de passar à próxima (só 5xx, ver o motor).
      const permitidas = foto.provedores.find((p) => p.id === candidata.provedorId)?.retries ?? 0;
      let classe: ClasseDeFalha = 'client';
      for (let repetidas = 0; ; repetidas++) {
        if (ctx.sinal.aborted) return desistiu();
        const r = await tentar(ctx, candidata, estagio, tentativas.length + 1);

        if (r.ok) {
          tentativas.push({ estagio: i, contaId: candidata.contaId, modelo: estagio.modelo, resultado: 'ok', status: r.resposta.status, erro: null, latenciaMs: r.latenciaMs });
          passos.push({ tipo: 'tentativa', estado: 'ok', titulo, detalhe: `Respondeu em ${r.latenciaMs} ms`, ms: r.latenciaMs });
          passos.push({ tipo: 'fim', estado: 'ok', titulo: `Servido por ${candidata.ref}`, detalhe: `${estagio.modelo} · ${estagio.rotulo}` });
          return entregar(ctx, chaveId, { estagio, indice: i, candidata, resultado: r, passos, tentativas, entregarAoStream });
        }

        if (ctx.sinal.aborted) return desistiu();
        tentativas.push({ estagio: i, contaId: candidata.contaId, modelo: estagio.modelo, resultado: 'failed', status: r.status || null, erro: r.mensagem, latenciaMs: r.latenciaMs });
        passos.push({ tipo: 'tentativa', estado: 'fail', titulo, detalhe: cortar(`${r.status || 'sem resposta'} · ${mensagemLegivel(r.mensagem)}`, 300), ms: r.latenciaMs });
        classe = classificarFalha({ status: r.status, mensagem: r.mensagem, estourouTempo: r.estourouTempo });
        ultima = { status: r.status, mensagem: r.mensagem, classe, ref: candidata.ref };
        const contaComoFalhaSeguida = classe === '5xx' || classe === 'timeout';
        const efeito = efeitoNaConta({
          classe,
          status: r.status,
          mensagem: r.mensagem,
          agora: Date.now(),
          esperaMaximaMin: servidor.configuracao.defaults.cooldownMaxMin,
          renovaEm: r.renovaEm,
          falhasSeguidas: estado.falhasSeguidas(candidata.contaId) + (contaComoFalhaSeguida ? 1 : 0),
          fuso: foto.padroes.fuso,
        });
        estado.registrarFalha(candidata.contaId, efeito, contaComoFalhaSeguida, estagio.modelo);
        if (efeito?.cooldownAte) menorVolta = Math.min(menorVolta ?? efeito.cooldownAte, efeito.cooldownAte);
        log.info({ id: ctx.id, conta: candidata.ref, modelo: estagio.modelo, status: r.status, classe }, 'tentativa falhou');
        // Nativo fora da geração (criar, apagar, listar): nunca repete nem troca de conta. Um POST que cria algo não
        // pode acontecer duas vezes, e o recurso (voz, dublagem, agente) mora numa conta só.
        if (ctx.nativo && !ctx.nativo.trocaDeConta) break laco;

        if (tentativas.length >= MAX_TENTATIVAS || !repeteNaMesmaConta({ classe, feitas: repetidas, permitidas, circuitoAbriu: efeito?.circuito === 'open' })) break;
        passos.push({ tipo: 'tentativa', estado: 'info', titulo: `Nova tentativa em ${candidata.ref}`, detalhe: `${repetidas + 1}ª de ${permitidas} na mesma conta: erro ${r.status || 'sem resposta'} do provedor costuma passar.` });
        await new Promise((resolver) => setTimeout(resolver, PAUSA_ANTES_DE_REPETIR_MS * (repetidas + 1)));
      }

      const passo = decidir({ estagio, tentativasNoEstagio: noEstagio, restamCandidatas: j + 1 < estagio.candidatas.length, haProximoEstagio: haProximo(i), classe });
      if (passo === 'devolver') break laco;
      if (passo === 'proximo-estagio') {
        passos.push({ tipo: 'estagio', estado: 'info', titulo: 'Avança de estágio', detalhe: `Falha de ${classe} e o estágio ${i + 1} deixa avançar.` });
        continue laco;
      }
    }
  }

  // Nenhuma tentativa serviu.
  const http = statusParaOCliente(ultima);
  const mensagem = !ultima
    ? 'Nenhuma conta disponível.'
    : ultima.classe === 'client' || ultima.classe === 'context'
      ? ultima.mensagem // o cliente precisa da mensagem do provedor como veio ("prompt is too long" → compactação)
      : `Nenhuma conta conseguiu atender (${tentativas.length} ${tentativas.length === 1 ? 'tentativa' : 'tentativas'}). Última: ${ultima.ref} respondeu ${ultima.status || 'sem resposta'} · ${cortar(mensagemLegivel(ultima.mensagem), 300)}`;
  passos.push({ tipo: 'fim', estado: 'fail', titulo: 'Nenhuma tentativa serviu', detalhe: cortar(mensagem, 300) });
  registrar({
    ...ctx.registroBase,
    status: http,
    contaServidaId: null,
    modeloServido: null,
    latenciaMs: Date.now() - ctx.inicio,
    primeiroTokenMs: null,
    uso: null,
    custoUsd: null,
    equivalenteUsd: null,
    motivoDoBloqueio: ultima ? `falha_${ultima.classe}` : 'sem_rota',
    rastro: passos,
    tentativas,
  });
  const extra: Record<string, string> = { 'X-MR-Attempts': String(tentativas.length) };
  if (http === 429 || http === 503) extra['Retry-After'] = String(menorVolta ? Math.max(1, Math.ceil((menorVolta - Date.now()) / 1000)) : 30);
  if (ctx.explicar) extra['X-MR-Trace'] = rastroNoCabecalho(passos);
  return respostaDeErro(ctx.endpoint, http, mensagem, { codigo: ultima ? `upstream_${ultima.classe}` : 'sem_rota', cabecalhos: { 'X-MR-Request-Id': ctx.id, ...extra } });
}

/** O status que o CLIENTE recebe quando todas as tentativas falharam. */
export function statusParaOCliente(ultima: { status: number; classe: ClasseDeFalha } | null): number {
  if (!ultima) return 503;
  switch (ultima.classe) {
    case 'quota':
      return 429;
    case 'timeout':
      return 504;
    case 'auth':
      // A credencial recusada é a da CONTA no provedor, não a chave do cliente: 401 aqui faria o Claude Code pedir login.
      return 503;
    case '5xx':
      return ultima.status >= 500 && ultima.status <= 599 ? ultima.status : 502;
    default:
      return ultima.status >= 400 && ultima.status <= 499 ? ultima.status : 400;
  }
}

async function tentar(ctx: Contexto, candidata: Candidata, estagio: EstagioPlanejado, n: number): Promise<Resultado> {
  return chamarConta({
    id: `${ctx.id}#${n}`,
    conta: candidata,
    modelo: estagio.modelo,
    endpoint: ctx.endpoint,
    corpo: ctx.corpo,
    formulario: ctx.formulario,
    formato: ctx.formato,
    cabecalhos: ctx.cabecalhos,
    userAgent: ctx.userAgent,
    prazoS: (ctx.nativo ? ctx.nativo.emStream : ctx.querStream) ? estagio.timeoutS : Math.max(estagio.timeoutS, PRAZO_MINIMO_SEM_STREAM_S),
    servidor: ctx.servidor,
    sinal: ctx.sinal,
    nativo: ctx.nativo ? { metodo: ctx.nativo.metodo, caminho: ctx.nativo.caminho, consulta: ctx.nativo.consulta, corpo: ctx.nativo.corpo } : null,
  });
}

/** Uma chamada a UMA conta pelo motor do 9router, com prazo: a tentativa do proxy e a sondagem em segundo plano. */
export type ChamadaAConta = {
  id: string;
  conta: Pick<Candidata, 'contaId' | 'upstreamId' | 'provedorId'>;
  modelo: string;
  endpoint: EndpointDoProxy;
  corpo: Record<string, unknown>;
  formulario?: FormData | null;
  formato: string;
  cabecalhos: Record<string, string>;
  userAgent: string;
  prazoS: number;
  servidor: FotoDoServidor;
  /** O cliente foi embora: cancela o pedido ao provedor (também durante o stream). */
  sinal?: AbortSignal;
  /** Passagem nativa do ElevenLabs: a chamada crua, no lugar do motor. */
  nativo?: { metodo: string; caminho: string; consulta: string; corpo: ArrayBuffer | null } | null;
};

export async function chamarConta(c: ChamadaAConta): Promise<Resultado> {
  const { conta: candidata, prazoS } = c;
  const t0 = Date.now();
  const falhou = (status: number, mensagem: string, extra: Partial<Extract<Resultado, { ok: false }>> = {}): Resultado => ({
    ok: false,
    status,
    mensagem,
    estourouTempo: false,
    renovaEm: null,
    latenciaMs: Date.now() - t0,
    ...extra,
  });

  let credenciais: CredenciaisDoMotor;
  try {
    credenciais = await garantirTokenValido(candidata.upstreamId, candidata.contaId, await lerCredenciais(candidata.contaId));
  } catch (e) {
    if (e instanceof CredencialIlegivel) return falhou(401, e.message);
    return falhou(0, `não foi possível ler a credencial: ${(e as Error).message}`);
  }

  const config = c.servidor.configDosProvedores.get(candidata.provedorId);
  const credentials: CredenciaisDoMotor = {
    ...credenciais,
    connectionId: candidata.contaId,
    providerSpecificData: { ...credenciais.providerSpecificData, ...(config?.baseUrl ? { baseUrl: config.baseUrl } : {}) },
  };
  // Endereço próprio (compatível, servidor local, importado do 9router): nunca para dentro do servidor. O painel recusa
  // ao gravar; aqui vale para o que já estava no banco.
  const destino = credentials.providerSpecificData?.baseUrl;
  if (typeof destino === 'string') {
    const problema = await problemaNoDestino(destino);
    if (problema) return falhou(0, problema);
  }
  const medida: { uso: UsoDeTokens | null } = { uso: null };
  // Prazo vencido ou cliente que saiu CANCELAM o pedido ao provedor (patch 005 do motor): sem isso ele seguia gerando
  // uma resposta que ninguém lê, a conta pagava, e a cota ficava ocupada enquanto a próxima conta já era chamada.
  const cancelar = new AbortController();
  const aoSairOCliente = () => cancelar.abort();
  if (c.sinal?.aborted) cancelar.abort();
  else c.sinal?.addEventListener('abort', aoSairOCliente, { once: true });
  const servico = servicoDo(c.endpoint);
  const gemini = c.endpoint === ENDPOINT_GEMINI;
  const aoRenovar = (novas: CredenciaisDoMotor) => aoRenovarNoMotor(candidata.contaId, credenciais, novas);

  const conversar = () =>
    handleChatCore({
      // Gemini: o corpo segue sem `model` (a API do Google recusa campo que não conhece; o modelo vai no modelInfo).
      body: gemini ? c.corpo : { ...c.corpo, model: `${candidata.upstreamId}/${c.modelo}` },
      modelInfo: { provider: candidata.upstreamId, model: c.modelo },
      credentials,
      log: logParaOMotor,
      // Gemini: `Accept: application/json` do SDK faria o motor pedir SEM stream ao provedor, e a resposta voltaria noutro
      // formato. O executor quer sempre o SSE (desembrulha, ou junta os pedaços quando o cliente não pediu stream).
      clientRawRequest: { endpoint: c.endpoint, body: c.corpo, headers: gemini ? { ...c.cabecalhos, accept: 'text/event-stream' } : c.cabecalhos },
      connectionId: candidata.contaId,
      userAgent: c.userAgent,
      sourceFormatOverride: c.formato,
      providerThinking: config && config.thinking !== 'auto' ? { mode: config.thinking } : null,
      providerOverrides: config && Object.keys(config.headers).length ? { headers: config.headers } : null,
      onCredentialsRefreshed: aoRenovar,
      signal: cancelar.signal,
    });

  const chamadaPeloMotor = () =>
    comTentativa({ id: c.id, aoUsar: (uso) => (medida.uso = uso) }, () =>
      servico
        ? chamarMidia({ servico, upstreamId: candidata.upstreamId, modelo: c.modelo, corpo: c.corpo, formulario: c.formulario ?? undefined, credenciais: credentials, aoRenovar }).then((r) => {
            if (r.uso) medida.uso = r.uso;
            return r;
          })
        : conversar(),
    );
  // Passagem nativa: a chamada crua à API do ElevenLabs, com o mesmo prazo, cancelamento e forma de resultado.
  const chamada: Promise<ResultadoDoChatCore | ResultadoNativo> = c.nativo
    ? chamarElevenLabs({ ...c.nativo, cabecalhos: c.cabecalhos, credenciais: credentials, sinal: cancelar.signal })
    : chamadaPeloMotor();

  let relogio: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<'prazo'>((resolver) => {
    relogio = setTimeout(() => resolver('prazo'), prazoS * 1000);
  });
  try {
    const r = await Promise.race([chamada, prazo]);
    if (r === 'prazo' || !r.success) c.sinal?.removeEventListener('abort', aoSairOCliente);
    if (r === 'prazo') {
      cancelar.abort();
      // A chamada segue no motor até o tempo de conexão dele; se ainda vier resposta, é descartada (corpo cancelado).
      chamada.then(
        (tarde) => {
          if (tarde.success) void tarde.response.body?.cancel().catch(() => undefined);
        },
        () => undefined,
      );
      return falhou(504, `sem resposta em ${prazoS} s`, { estourouTempo: true });
    }
    if (!r.success) return falhou(r.status, r.error || 'erro do provedor', { renovaEm: r.resetsAtMs ?? null });
    return { ok: true, resposta: r.response, latenciaMs: Date.now() - t0, uso: () => medida.uso };
  } catch (e) {
    c.sinal?.removeEventListener('abort', aoSairOCliente);
    return falhou(0, (e as Error).message || 'falha de rede');
  } finally {
    clearTimeout(relogio);
  }
}

function rastroNoCabecalho(passos: PassoDoRastro[]): string {
  const compacto = passos.map((p) => [p.estado, p.titulo, p.detalhe]);
  return cortar(encodeURIComponent(JSON.stringify(compacto)), 7_500);
}

function entregar(
  ctx: Contexto,
  chaveId: string,
  a: {
    estagio: EstagioPlanejado;
    indice: number;
    candidata: Candidata;
    resultado: Extract<Resultado, { ok: true }>;
    passos: PassoDoRastro[];
    tentativas: Tentativa[];
    entregarAoStream: () => () => void;
  },
): Response | Promise<Response> {
  const { estagio, candidata, resultado, passos, tentativas } = a;
  const { estado, foto } = ctx;
  const agora = Date.now();
  const servida = foto.contas.find((c) => c.id === candidata.contaId);
  // Latência da estratégia "mais rápida" só de resposta em stream (até ela começar). Sem stream, o motor só volta no fim
  // da geração: o número mediria o tamanho da resposta, não a conta.
  const emStream = (resultado.resposta.headers.get('content-type') ?? '').includes('text/event-stream');
  if (servida) estado.registrarSucesso(candidata.contaId, agora, emStream ? resultado.latenciaMs : null, servida, estagio.modelo);
  estado.avancarRodizio(estagio.chaveDoAlvo);
  if (ctx.sessao && estagio.sticky) estado.lembrar(ctx.sessao, estagio.chaveDoAlvo, candidata.contaId, agora);

  const cabecalhos = new Headers(resultado.resposta.headers);
  cabecalhos.delete('content-length');
  cabecalhos.delete('content-encoding');
  cabecalhos.set('X-MR-Request-Id', ctx.id);
  cabecalhos.set('X-MR-Served', `${candidata.ref} ${estagio.modelo}`);
  cabecalhos.set('X-MR-Route', ctx.plano.comboId ? `${ctx.plano.comboId}#${a.indice + 1}` : (ctx.plano.pedido?.tipo ?? 'auto'));
  cabecalhos.set('X-MR-Attempts', String(tentativas.length));
  // Conta que não garante o schema nem chega aqui (o planejador a deixa fora): o cabeçalho confirma ao cliente.
  if (ctx.pedeSchema) cabecalhos.set('X-MR-Schema', 'nativo');
  if (ctx.explicar) cabecalhos.set('X-MR-Trace', rastroNoCabecalho(passos));

  const modelo = foto.modelos.find((m) => m.id === estagio.modelo);
  const fechar = (status: number, primeiroTokenMs: number | null) => {
    const uso = resultado.uso();
    const equivalente = custoDoUso(uso, modelo);
    // Assinatura, grátis e local não cobram por uso: custo 0, e o equivalente mostra quanto sairia pela API.
    const custo = candidata.custoZero ? (equivalente === null ? null : 0) : equivalente;
    if (custo) somarGastoPendente(chaveId, custo);
    if (uso) estado.registrarTokens(candidata.contaId, Date.now(), uso.entrada + uso.saida);
    registrar({
      ...ctx.registroBase,
      status,
      contaServidaId: candidata.contaId,
      modeloServido: estagio.modelo,
      latenciaMs: Date.now() - ctx.inicio,
      primeiroTokenMs,
      uso: uso ? { entrada: uso.entrada, saida: uso.saida, cache: uso.cache, estimado: uso.estimado } : null,
      custoUsd: custo,
      equivalenteUsd: equivalente,
      motivoDoBloqueio: null,
      rastro: passos,
      tentativas,
    });
  };

  const tipo = cabecalhos.get('content-type') ?? '';
  if (ctx.nativo) return entregarCru(ctx, resultado.resposta, cabecalhos, a.entregarAoStream, fechar);
  const gemini = ctx.endpoint === ENDPOINT_GEMINI;
  if (gemini && !ctx.querStream) {
    // `generateContent` sem stream: o motor fez stream (sempre faz nesse formato); junta os pedaços numa resposta só.
    const corpoGemini = resultado.resposta.body;
    const lido = corpoGemini && tipo.includes('text/event-stream') ? juntarSseGemini(corpoGemini) : resultado.resposta.json().then((o: { response?: unknown }) => o?.response ?? o);
    return lido.then(async (json) => {
      await new Promise((resolver) => setTimeout(resolver, 0)); // o uso chega no fim do stream, na volta do laço
      fechar(resultado.resposta.status, Date.now() - ctx.inicio);
      cabecalhos.set('content-type', 'application/json');
      return new Response(JSON.stringify(json), { status: resultado.resposta.status, headers: cabecalhos });
    });
  }
  if (resultado.resposta.body && tipo.includes('text/event-stream')) {
    const liberar = a.entregarAoStream();
    const corpo = comKeepAlive(gemini ? desembrulharSseGemini(resultado.resposta.body) : resultado.resposta.body, {
      intervaloMs: ctx.servidor.configuracao.defaults.keepAliveS * 1000,
      formato: ctx.endpoint === '/v1/messages' ? 'anthropic' : gemini ? 'nenhum' : 'comentario',
      aoTerminar: (fim) => {
        liberar();
        // O uso chega no último evento do stream: espera a volta do laço para o motor terminar de anotar.
        setTimeout(() => fechar(fim.motivo === 'fim' ? resultado.resposta.status : fim.motivo === 'cancelado' ? 499 : 502, fim.primeiroByteEm ? fim.primeiroByteEm - ctx.inicio : null), 0);
      },
    });
    cabecalhos.set('Cache-Control', 'no-cache');
    cabecalhos.set('X-Accel-Buffering', 'no');
    return new Response(corpo, { status: resultado.resposta.status, headers: cabecalhos });
  }

  return resultado.resposta.arrayBuffer().then((bytes) => {
    fechar(resultado.resposta.status, Date.now() - ctx.inicio);
    return new Response(bytes, { status: resultado.resposta.status, headers: cabecalhos });
  });
}

/**
 * A resposta da passagem nativa, como veio (áudio, JSON, SSE), sem keep-alive e sem juntar na memória: o corpo passa
 * pedaço a pedaço, a vaga de concorrência fica presa até o fim, e o registro sai no fim (ou no cancelamento, 499).
 */
function entregarCru(ctx: Contexto, resposta: Response, cabecalhos: Headers, entregarAoStream: () => () => void, fechar: (status: number, primeiroTokenMs: number | null) => void): Response {
  for (const nome of ['set-cookie', 'transfer-encoding', 'connection', 'keep-alive']) cabecalhos.delete(nome);
  const liberar = entregarAoStream();
  let primeiro: number | null = null;
  let fechado = false;
  const terminar = (status: number) => {
    if (fechado) return;
    fechado = true;
    liberar();
    fechar(status, primeiro);
  };
  if (!resposta.body) {
    terminar(resposta.status);
    return new Response(null, { status: resposta.status, headers: cabecalhos });
  }
  const leitor = resposta.body.getReader();
  const corpo = new ReadableStream<Uint8Array>({
    async pull(controle) {
      try {
        const { done, value } = await leitor.read();
        if (done) {
          terminar(resposta.status);
          controle.close();
          return;
        }
        primeiro ??= Date.now() - ctx.inicio;
        controle.enqueue(value);
      } catch (e) {
        terminar(502);
        controle.error(e);
      }
    },
    cancel(motivo) {
      terminar(499);
      return leitor.cancel(motivo);
    },
  });
  return new Response(corpo, { status: resposta.status, headers: cabecalhos });
}
