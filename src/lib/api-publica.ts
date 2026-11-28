// O que a API pública do roteador atende de verdade: rotas, sintaxe de escolha de conta e cabeçalhos X-MR-*. Fonte
// única da tela de Endpoint; o teste `api-publica.test.ts` confere que cada rota listada existe em `src/app/api` e que
// cada cabeçalho de pedido é lido pelo proxy (lista que promete o que não existe é pior que lista nenhuma).

/**
 * Os endpoints que passam pelo roteador: o valor que fica no registro e que a condição "endpoint" das regras compara.
 * Fonte única do tipo `EndpointDoProxy` do executor e da lista do editor de Regras.
 */
export const ENDPOINTS_ROTEADOS = [
  '/v1/chat/completions',
  '/v1/messages',
  '/v1/responses',
  '/v1/responses/compact',
  '/v1/embeddings',
  '/v1/images/generations',
  '/v1/audio/speech',
  '/v1/audio/transcriptions',
  '/v1beta/models:generateContent',
  '/v1/elevenlabs',
] as const;

/** `Todos`: a rota aceita qualquer método (a passagem nativa repassa o que o cliente mandar). */
export type RotaDaApi = { metodo: 'GET' | 'POST' | 'Todos'; caminho: string; formato: string; nota: string; arquivo: string };

export const ROTAS_DA_API: RotaDaApi[] = [
  { metodo: 'POST', caminho: '/v1/chat/completions', formato: 'OpenAI Chat', nota: 'O formato mais aceito: Cursor, Cline, SDKs da OpenAI.', arquivo: 'v1/chat/completions' },
  { metodo: 'POST', caminho: '/v1/responses', formato: 'OpenAI Responses', nota: 'Codex CLI e clientes novos da OpenAI. Também /v1/responses/compact.', arquivo: 'v1/responses' },
  { metodo: 'POST', caminho: '/v1/messages', formato: 'Anthropic', nota: 'Claude Code e SDK da Anthropic; sem stream, devolve um Message.', arquivo: 'v1/messages' },
  { metodo: 'POST', caminho: '/v1/messages/count_tokens', formato: 'Anthropic', nota: 'Estimativa local, sem chamar provedor.', arquivo: 'v1/messages/count_tokens' },
  { metodo: 'POST', caminho: '/v1/embeddings', formato: 'OpenAI Embeddings', nota: 'Vetores de texto. O modelo leva o prefixo de um provedor que faça embeddings: openai/text-embedding-3-small.', arquivo: 'v1/embeddings' },
  { metodo: 'POST', caminho: '/v1/images/generations', formato: 'OpenAI Images', nota: 'Geração de imagem, pelo provedor que gera (prefixo/modelo).', arquivo: 'v1/images/generations' },
  { metodo: 'POST', caminho: '/v1/audio/speech', formato: 'OpenAI Audio', nota: 'Texto em fala (TTS): devolve o áudio. ElevenLabs: el/eleven_v4, com o id da voz em voice (o Testar conta lista as vozes).', arquivo: 'v1/audio/speech' },
  { metodo: 'POST', caminho: '/v1/audio/transcriptions', formato: 'OpenAI Audio', nota: 'Áudio em texto (STT), em multipart/form-data: o arquivo em file. ElevenLabs: el/scribe_v1.', arquivo: 'v1/audio/transcriptions' },
  {
    metodo: 'POST',
    caminho: '/v1beta/models/{modelo}:generateContent',
    formato: 'Gemini',
    nota: 'SDK do Google e Gemini CLI, com a base SEM o /v1 (o SDK acrescenta o /v1beta); também :streamGenerateContent e :countTokens. Chave em x-goog-api-key. JSON schema de saída ainda não passa por aqui: volta 400.',
    arquivo: 'v1beta/models/[...caminho]',
  },
  {
    metodo: 'Todos',
    caminho: '/v1/elevenlabs/{caminho da API}',
    formato: 'ElevenLabs nativo',
    nota: 'Qualquer chamada da API do ElevenLabs (clonar voz, música, efeitos, dublagem, agentes…) com a conta do roteador: o SDK oficial aponta para o endereço do roteador + /v1/elevenlabs, com a chave do roteador em xi-api-key. A chave precisa do nível "Só gerar" ou "Tudo". WebSocket não passa.',
    arquivo: 'v1/elevenlabs/[...caminho]',
  },
  { metodo: 'GET', caminho: '/v1/models', formato: 'Lista', nota: 'Só o que a chave pode chamar e que tem conta servindo agora.', arquivo: 'v1/models' },
  { metodo: 'GET', caminho: '/api/health', formato: 'Saúde', nota: 'Público e sem dado sensível: banco e tempo no ar (200 ou 503).', arquivo: 'health' },
];

export const SINTAXE_DO_SELETOR: Array<{ exemplo: string; efeito: string }> = [
  { exemplo: 'cc/claude-opus-5-5', efeito: 'A estratégia do provedor escolhe entre as contas que a chave alcança.' },
  { exemplo: 'cc/claude-opus-5-5@principal', efeito: 'Só a conta principal. Se ela falhar, o pedido falha: não cai para outra.' },
  { exemplo: 'cc/claude-opus-5-5@{principal,time-b}', efeito: 'Só essas duas, com a estratégia entre elas.' },
  { exemplo: 'gpt-5.5@tag:time', efeito: 'Qualquer provedor que sirva o modelo, só contas com a etiqueta time.' },
  { exemplo: 'dev-pesado@!pessoal', efeito: 'O combo inteiro, menos a conta pessoal.' },
];

export type CabecalhoDaApi = { nome: string; sentido: 'pedido' | 'resposta'; exemplo: string; efeito: string };

export const CABECALHOS_DA_API: CabecalhoDaApi[] = [
  { nome: 'X-MR-Accounts', sentido: 'pedido', exemplo: 'principal,time-b', efeito: 'Contas a usar (o mesmo que modelo@conta). Exige a chave permitir escolher contas.' },
  { nome: 'X-MR-Exclude', sentido: 'pedido', exemplo: 'pessoal', efeito: 'Contas a tirar (o mesmo que @!conta).' },
  { nome: 'X-MR-Strategy', sentido: 'pedido', exemplo: 'least-used', efeito: 'Troca a estratégia de escolha. Exige a chave permitir.' },
  { nome: 'X-MR-Session', sentido: 'pedido', exemplo: 'repo-api#feat-42', efeito: 'Qual conversa é esta: mantém a sessão na mesma conta (cache de prompt).' },
  { nome: 'X-MR-Dry-Run', sentido: 'pedido', exemplo: '1', efeito: 'Devolve o plano (estágios, candidatas, excluídas com motivo) sem chamar provedor. Só para chave com o diagnóstico ligado (senão, 403).' },
  { nome: 'X-MR-Explain', sentido: 'pedido', exemplo: '1', efeito: 'Devolve o rastro da decisão no cabeçalho X-MR-Trace. Só para chave com o diagnóstico ligado.' },
  { nome: 'X-MR-Request-Id', sentido: 'resposta', exemplo: 'req_…', efeito: 'Id do registro: é o que se procura em Requisições.' },
  { nome: 'X-MR-Served', sentido: 'resposta', exemplo: 'cc@principal claude-opus-5-5', efeito: 'Conta e modelo que serviram. Troca de modelo nunca é calada.' },
  { nome: 'X-MR-Route', sentido: 'resposta', exemplo: 'dev-pesado#2', efeito: 'Combo e estágio que serviram.' },
  { nome: 'X-MR-Attempts', sentido: 'resposta', exemplo: '2', efeito: 'Quantas tentativas o pedido levou.' },
  { nome: 'X-MR-Schema', sentido: 'resposta', exemplo: 'nativo', efeito: 'Em pedido com JSON schema: confirma que ele foi no campo de saída estruturada do provedor. Conta que não garante o schema fica fora da rota (o motivo aparece no plano); se nenhuma garante, a resposta é 400.' },
];
