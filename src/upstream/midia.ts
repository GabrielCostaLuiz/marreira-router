// Serviços de mídia pelo motor do 9router: embeddings, geração de imagem, fala (TTS) e transcrição (STT). Mesma forma
// de resultado do handleChatCore, então o executor do proxy trata tudo igual (failover, espera, circuito, registro).
import { getEmbeddingAdapter } from 'open-sse/handlers/embeddingProviders/index.js';
import { handleEmbeddingsCore } from 'open-sse/handlers/embeddingsCore.js';
import { handleImageGenerationCore } from 'open-sse/handlers/imageGenerationCore.js';
import { isImageProvider } from 'open-sse/handlers/imageProviders/index.js';
import { handleSttCore } from 'open-sse/handlers/sttCore.js';
import { handleTtsCore } from 'open-sse/handlers/ttsCore.js';
import { getTtsAdapter } from 'open-sse/handlers/ttsProviders/index.js';
import REGISTRY from 'open-sse/providers/registry/index.js';
import type { CredenciaisDoMotor, ResultadoDoChatCore } from 'open-sse/handlers/chatCore.js';
import type { UsoDeTokens } from './contexto';
import { logParaOMotor } from './index';

export type ServicoDeMidia = 'embeddings' | 'imagem' | 'fala' | 'transcricao';

/** Rota da API compatível → serviço de mídia (fonte única do executor e da lista de rotas). */
export const SERVICO_DO_ENDPOINT = {
  '/v1/embeddings': 'embeddings',
  '/v1/images/generations': 'imagem',
  '/v1/audio/speech': 'fala',
  '/v1/audio/transcriptions': 'transcricao',
} as const satisfies Record<string, ServicoDeMidia>;
export type EndpointDeMidia = keyof typeof SERVICO_DO_ENDPOINT;

/** Como o serviço aparece no rastro ("GLM não faz embeddings"). */
export const NOME_DO_SERVICO: Record<ServicoDeMidia, string> = { embeddings: 'embeddings', imagem: 'geração de imagem', fala: 'fala (TTS)', transcricao: 'transcrição (STT)' };

/** O provedor faz o serviço? O mesmo teste que o handler do motor faz antes de chamar (adaptador ou configuração). */
export function serveOServico(upstreamId: string, servico: ServicoDeMidia): boolean {
  switch (servico) {
    case 'embeddings':
      return getEmbeddingAdapter(upstreamId) !== null;
    case 'imagem':
      return isImageProvider(upstreamId);
    case 'fala':
      return getTtsAdapter(upstreamId) !== null || !!registroDe(upstreamId)?.ttsConfig;
    case 'transcricao':
      return !!registroDe(upstreamId)?.sttConfig;
  }
}

const registroDe = (upstreamId: string) => REGISTRY.find((e) => e.id === upstreamId);

export type ChamadaDeMidia = {
  servico: ServicoDeMidia;
  upstreamId: string;
  modelo: string;
  /** Corpo JSON do cliente (formato OpenAI); na transcrição, os campos de texto do formulário. */
  corpo: Record<string, unknown>;
  /** Só na transcrição: o formulário com o arquivo de áudio. */
  formulario?: FormData;
  credenciais: CredenciaisDoMotor;
  aoRenovar: (novas: CredenciaisDoMotor) => Promise<void> | void;
};

const texto = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

/** Resultado do serviço; `uso` = o que o provedor relatou (só os embeddings relatam: tokens da entrada). */
export type ResultadoDeMidia = ResultadoDoChatCore & { uso?: UsoDeTokens | null };

export async function chamarMidia(c: ChamadaDeMidia): Promise<ResultadoDeMidia> {
  const modelInfo = { provider: c.upstreamId, model: c.modelo };
  switch (c.servico) {
    case 'embeddings': {
      const r = await handleEmbeddingsCore({ body: c.corpo, modelInfo, credentials: c.credenciais, log: logParaOMotor, onCredentialsRefreshed: c.aoRenovar });
      const entrada = r.usage?.prompt_tokens ?? r.usage?.total_tokens;
      return { ...r, uso: typeof entrada === 'number' ? { entrada, saida: 0, cache: 0, criacaoDeCache: 0, raciocinio: 0, estimado: false } : null };
    }
    case 'imagem':
      return handleImageGenerationCore({ body: c.corpo, modelInfo, credentials: c.credenciais, log: logParaOMotor, onCredentialsRefreshed: c.aoRenovar });
    case 'fala':
      return handleTtsCore({
        provider: c.upstreamId,
        model: c.modelo,
        input: typeof c.corpo.input === 'string' ? c.corpo.input : '',
        credentials: c.credenciais,
        responseFormat: texto(c.corpo.response_format) ?? 'mp3',
        language: texto(c.corpo.language),
        // O resto do corpo (voice, speed, voice_settings…) segue para o adaptador do provedor.
        options: c.corpo,
      });
    case 'transcricao': {
      // O formulário segue com o modelo DO PROVEDOR (o cliente mandou `el/scribe_v1`).
      const formulario = new FormData();
      for (const [k, v] of c.formulario?.entries() ?? []) formulario.append(k, k === 'model' ? c.modelo : v);
      if (!formulario.has('model')) formulario.append('model', c.modelo);
      return handleSttCore({ provider: c.upstreamId, model: c.modelo, formData: formulario, credentials: c.credenciais, sttConfig: sttDoProvedor(c.upstreamId) });
    }
  }
}

function sttDoProvedor(upstreamId: string): Record<string, unknown> | undefined {
  return registroDe(upstreamId)?.sttConfig;
}
