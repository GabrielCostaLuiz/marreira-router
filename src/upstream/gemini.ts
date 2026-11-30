// Formato Gemini (`/v1beta/models/{modelo}:generateContent` e `:streamGenerateContent`) nos dois sentidos. O pedido
// entra no motor do 9router como Antigravity (o tradutor dele é o mais completo: thinking, topK, imagem), e a resposta
// volta em SSE Antigravity, com o objeto dentro de `{"response": …}`. O cliente Gemini (SDK @google/genai, Gemini CLI)
// espera o objeto sem o envelope: no stream, um `data:` por pedaço; sem stream, um GenerateContentResponse só,
// juntando os pedaços.
//
// Na ida o corpo vai no envelope `{"request": …}`. Numa conta Antigravity a origem e o destino são o mesmo formato, e o
// motor NÃO traduz: o executor dele lê `body.request` e manda o resto do topo como veio. O que o tradutor arrumaria no
// caminho (e o executor não arruma) é arrumado aqui.
import { isGemini4Model } from 'open-sse/providers/capabilities.js';
import { getTargetFormat } from 'open-sse/services/provider.js';
import { FORMATS } from 'open-sse/translator/formats.js';

type Objeto = Record<string, unknown>;
const objeto = (v: unknown): Objeto | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Objeto) : null);
/** O JSON do Google aceita um item solto onde o campo é lista; o motor só entende a lista. */
const emLista = (v: unknown): unknown => (v === undefined || Array.isArray(v) ? v : [v]);

/** Onde um JSON schema guarda outros: por nome (`properties`) ou direto (`items`, `anyOf`…). */
const SCHEMAS_POR_NOME = ['properties', '$defs', 'definitions'];
const SCHEMAS_DIRETOS = ['items', 'additionalProperties', 'anyOf', 'oneOf', 'allOf', 'prefixItems'];

/**
 * `OBJECT` → `object`. O SDK do Google manda o tipo em maiúsculas, e a limpeza de schema do motor, que só conhece
 * minúsculas, apagaria `properties` e `items`. Só a palavra-chave `type`: um campo CHAMADO `type` continua campo.
 */
function tiposEmMinusculas(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(tiposEmMinusculas);
  const original = objeto(schema);
  if (!original) return schema;
  const novo: Objeto = { ...original };
  const minusculo = (t: unknown) => (typeof t === 'string' ? t.toLowerCase() : t);
  if (novo.type !== undefined) novo.type = Array.isArray(novo.type) ? novo.type.map(minusculo) : minusculo(novo.type);
  for (const campo of SCHEMAS_POR_NOME) {
    const porNome = objeto(novo[campo]);
    if (porNome) novo[campo] = Object.fromEntries(Object.entries(porNome).map(([nome, s]) => [nome, tiposEmMinusculas(s)]));
  }
  for (const campo of SCHEMAS_DIRETOS) if (novo[campo] !== undefined) novo[campo] = tiposEmMinusculas(novo[campo]);
  return novo;
}

/**
 * Os parâmetros de uma ferramenta vêm em `parameters` ou em `parametersJsonSchema` (o Gemini CLI usa o segundo em
 * todas). O motor só lê o primeiro: sem a troca, a ferramenta chegava ao modelo sem nenhum parâmetro.
 */
function declaracaoDeFerramenta(declaracao: unknown): unknown {
  const original = objeto(declaracao);
  if (!original) return declaracao;
  const { parametersJsonSchema, ...resto } = original;
  const parametros = parametersJsonSchema ?? resto.parameters;
  return parametros === undefined ? resto : { ...resto, parameters: tiposEmMinusculas(parametros) };
}

/**
 * O corpo Gemini do cliente como o motor o espera. Devolve objetos novos no que o motor muda por dentro (conteúdos,
 * instrução de sistema, `generationConfig`): a conta seguinte parte do pedido original.
 */
export function pedidoGeminiParaOMotor(corpo: Objeto, destino: { upstreamId: string; modelo: string }): { request: Objeto } {
  const pedido: Objeto = { ...corpo };
  // O modelo vem do caminho (vai ao motor no `modelInfo`) e o stream também; a API do Google recusa campo a mais.
  delete pedido.model;
  delete pedido.stream;
  if (pedido.systemInstruction === undefined && pedido.system_instruction !== undefined) {
    pedido.systemInstruction = pedido.system_instruction;
    delete pedido.system_instruction;
  }

  const sistema = objeto(pedido.systemInstruction);
  const partesDoSistema = emLista(sistema?.parts);
  if (sistema) pedido.systemInstruction = { ...sistema, ...(Array.isArray(partesDoSistema) ? { parts: partesDoSistema.map((p) => ({ ...objeto(p) })) } : {}) };

  if (pedido.contents !== undefined) {
    pedido.contents = (emLista(pedido.contents) as unknown[]).map((item) => {
      const conteudo = objeto(item);
      if (!conteudo) return item;
      const parts = emLista(conteudo.parts);
      // `role` é opcional na API do Google, mas o executor do Antigravity descarta o conteúdo que não o tem.
      const chamaFerramenta = Array.isArray(parts) && parts.some((p) => objeto(p)?.functionCall);
      return { ...conteudo, role: conteudo.role || (chamaFerramenta ? 'model' : 'user'), ...(parts === undefined ? {} : { parts }) };
    });
  }

  const geracao = objeto(pedido.generationConfig);
  if (geracao) {
    const nova: Objeto = { ...geracao };
    // O Gemini 4 recusa os parâmetros de amostragem. O tradutor do motor os tira; sem tradução, saem aqui.
    if (isGemini4Model(destino.modelo) && getTargetFormat(destino.upstreamId) === FORMATS.ANTIGRAVITY) {
      delete nova.temperature;
      delete nova.topP;
      delete nova.topK;
    }
    pedido.generationConfig = nova;
  }

  if (Array.isArray(pedido.tools)) {
    pedido.tools = pedido.tools.map((item) => {
      const grupo = objeto(item);
      return grupo && Array.isArray(grupo.functionDeclarations) ? { ...grupo, functionDeclarations: grupo.functionDeclarations.map(declaracaoDeFerramenta) } : item;
    });
  }

  return { request: pedido };
}

type Parte = Record<string, unknown> & { text?: string; thought?: boolean };
export type PedacoGemini = {
  candidates?: Array<{ content?: { role?: string; parts?: Parte[] }; finishReason?: string; index?: number }>;
  usageMetadata?: unknown;
  modelVersion?: string;
  responseId?: string;
};

const FIM_DE_EVENTO = /\r?\n\r?\n/;

/** Os objetos de um trecho de SSE (eventos completos); o que sobrar sem fechar volta em `resto`. */
function lerEventos(texto: string, final: boolean): { pedacos: PedacoGemini[]; resto: string } {
  const blocos = texto.split(FIM_DE_EVENTO);
  const resto = final ? '' : (blocos.pop() ?? '');
  const pedacos: PedacoGemini[] = [];
  for (const bloco of blocos) {
    const dados = bloco
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).replace(/^ /, ''))
      .join('\n')
      .trim();
    if (!dados || dados === '[DONE]') continue;
    try {
      const obj = JSON.parse(dados) as { response?: PedacoGemini } & PedacoGemini;
      pedacos.push(obj.response && typeof obj.response === 'object' ? obj.response : obj);
    } catch {
      // linha que não é JSON (comentário do provedor, lixo): o cliente Gemini não saberia ler
    }
  }
  return { pedacos, resto };
}

/** SSE Antigravity → SSE Gemini: tira o envelope `response` e descarta o que o SDK do Google não lê. */
export function desembrulharSseGemini(corpo: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const decodificar = new TextDecoder();
  const codificar = new TextEncoder();
  let buffer = '';
  const emitir = (pedacos: PedacoGemini[], controle: TransformStreamDefaultController<Uint8Array>) => {
    for (const p of pedacos) controle.enqueue(codificar.encode(`data: ${JSON.stringify(p)}\n\n`));
  };
  return corpo.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(trecho, controle) {
        const { pedacos, resto } = lerEventos(buffer + decodificar.decode(trecho, { stream: true }), false);
        buffer = resto;
        emitir(pedacos, controle);
      },
      flush(controle) {
        emitir(lerEventos(buffer + decodificar.decode(), true).pedacos, controle);
      },
    }),
  );
}

/** Os pedaços de um stream Gemini num GenerateContentResponse só (o `generateContent` sem stream). */
export function juntarPedacosGemini(pedacos: PedacoGemini[]): PedacoGemini {
  const partes: Parte[] = [];
  let fim: string | undefined;
  let uso: unknown;
  let versao: string | undefined;
  let id: string | undefined;
  const soTexto = (p: Parte) => typeof p.text === 'string' && Object.keys(p).every((k) => k === 'text' || k === 'thought');
  for (const p of pedacos) {
    versao ??= p.modelVersion;
    id ??= p.responseId;
    if (p.usageMetadata) uso = p.usageMetadata;
    const candidato = p.candidates?.[0];
    if (candidato?.finishReason) fim = candidato.finishReason;
    for (const parte of candidato?.content?.parts ?? []) {
      const ultima = partes.at(-1);
      // Texto seguido de texto (do mesmo tipo: pensamento ou resposta) vira uma parte só, como a API do Google devolve.
      if (ultima && soTexto(ultima) && soTexto(parte) && !!ultima.thought === !!parte.thought) ultima.text = `${ultima.text ?? ''}${parte.text ?? ''}`;
      else partes.push({ ...parte });
    }
  }
  return {
    candidates: [{ content: { role: 'model', parts: partes }, finishReason: fim ?? 'STOP', index: 0 }],
    ...(uso ? { usageMetadata: uso } : {}),
    ...(versao ? { modelVersion: versao } : {}),
    ...(id ? { responseId: id } : {}),
  };
}

/** Lê o SSE Antigravity inteiro e devolve a resposta Gemini sem stream. */
export async function juntarSseGemini(corpo: ReadableStream<Uint8Array>): Promise<PedacoGemini> {
  return juntarPedacosGemini(lerEventos(await new Response(corpo).text(), true).pedacos);
}
