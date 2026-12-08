// O que se diz da API pública do roteador: a nota de cada rota, a sintaxe de escolha de conta e cada cabeçalho X-MR-*.
// A estrutura (método, caminho, nome do cabeçalho) mora em `src/lib/api-publica.ts`; aqui, só o texto, pela mesma chave.
// Aparece na tela Endpoint e na skill pública (`/skill`, `/skill.md`).
export const api = {
  /** O método da rota que aceita qualquer um (a passagem nativa repassa o que o cliente mandar). */
  todosOsMetodos: 'Todos',
  /** O que preencher no caminho, entre chaves: `/v1beta/models/{modelo}:generateContent`. */
  lacunas: { modelo: 'modelo', caminho: 'caminho da API', id: 'id do vídeo' },

  rotas: {
    chat: { formato: 'OpenAI Chat', nota: 'O formato mais aceito: Cursor, Cline, SDKs da OpenAI.' },
    responses: { formato: 'OpenAI Responses', nota: 'Codex CLI e clientes novos da OpenAI. Também /v1/responses/compact.' },
    messages: { formato: 'Anthropic', nota: 'Claude Code e SDK da Anthropic; sem stream, devolve um Message.' },
    contarTokens: { formato: 'Anthropic', nota: 'Estimativa local, sem chamar provedor.' },
    embeddings: { formato: 'OpenAI Embeddings', nota: 'Vetores de texto. O modelo leva o prefixo de um provedor que faça embeddings: openai/text-embedding-3-small.' },
    imagens: { formato: 'OpenAI Images', nota: 'Geração de imagem, pelo provedor que gera (prefixo/modelo).' },
    fala: { formato: 'OpenAI Audio', nota: 'Texto em fala (TTS): devolve o áudio. ElevenLabs: el/eleven_v4, com o id da voz em voice (o Testar conta lista as vozes).' },
    transcricao: { formato: 'OpenAI Audio', nota: 'Áudio em texto (STT), em multipart/form-data: o arquivo em file. ElevenLabs: el/scribe_v1.' },
    video: { formato: 'Vídeo (assíncrono)', nota: 'Cria o vídeo no provedor: corpo com prompt e model com o provedor na frente (openrouter/google/veo-3.1). Devolve um id; consulte em GET /v1/videos/{id} até concluir.' },
    videoStatus: { formato: 'Vídeo (assíncrono)', nota: 'O andamento do vídeo (pending, in_progress, completed, failed…). Só a chave que criou o vídeo o enxerga. Pronto, traz os endereços do arquivo e o custo que o provedor informou.' },
    videoArquivo: { formato: 'Vídeo (assíncrono)', nota: 'O arquivo do vídeo pronto (?index=0), baixado do provedor com a chave da conta e repassado: a chave da conta nunca chega ao cliente.' },
    busca: { formato: 'Busca na web', nota: 'Corpo com query (e, se quiser, max_results, search_type, country, language, time_range). Sem model, vale a primeira conta da rota que busque; glm/search ou perplexity/search escolhem o provedor.' },
    gemini: {
      formato: 'Gemini',
      nota: 'SDK do Google e Gemini CLI, com a base SEM o /v1 (o SDK acrescenta o /v1beta); também :streamGenerateContent e :countTokens. Chave em x-goog-api-key. JSON schema de saída ainda não passa por aqui: volta 400.',
    },
    elevenlabs: {
      formato: 'ElevenLabs nativo',
      nota: 'Qualquer chamada da API do ElevenLabs (clonar voz, música, efeitos, dublagem, agentes…) com a conta do roteador: o SDK oficial aponta para o endereço do roteador + /v1/elevenlabs, com a chave do roteador em xi-api-key. A chave precisa do nível "Só gerar" ou "Tudo". WebSocket não passa.',
    },
    modelos: { formato: 'Lista', nota: 'Só o que a chave pode chamar e que tem conta servindo agora.' },
    saude: { formato: 'Saúde', nota: 'Público e sem dado sensível: banco e tempo no ar (200 ou 503).' },
  },

  seletor: {
    provedor: { exemplo: 'cc/claude-opus-5-5', efeito: 'A estratégia do provedor escolhe entre as contas que a chave alcança.' },
    conta: { exemplo: 'cc/claude-opus-5-5@principal', efeito: 'Só a conta principal. Se ela falhar, o pedido falha: não cai para outra.' },
    contas: { exemplo: 'cc/claude-opus-5-5@{principal,time-b}', efeito: 'Só essas duas, com a estratégia entre elas.' },
    etiqueta: { exemplo: 'gpt-5.5@tag:time', efeito: 'Qualquer provedor que sirva o modelo, só contas com a etiqueta time.' },
    menos: { exemplo: 'dev-pesado@!pessoal', efeito: 'O combo inteiro, menos a conta pessoal.' },
  },

  sentido: { pedido: 'pedido', resposta: 'resposta' },
  cabecalhos: {
    'X-MR-Accounts': { exemplo: 'principal,time-b', efeito: 'Contas a usar (o mesmo que modelo@conta). Exige a chave permitir escolher contas.' },
    'X-MR-Exclude': { exemplo: 'pessoal', efeito: 'Contas a tirar (o mesmo que @!conta).' },
    'X-MR-Strategy': { exemplo: 'least-used', efeito: 'Troca a estratégia de escolha. Exige a chave permitir.' },
    'X-MR-Session': { exemplo: 'repo-api#feat-42', efeito: 'Qual conversa é esta: mantém a sessão na mesma conta (cache de prompt).' },
    'X-MR-Compress': { exemplo: 'off', efeito: 'Desliga a compressão e a resposta concisa neste pedido. Só desliga: quem liga é a política da chave, do combo, do provedor ou da instância.' },
    'X-MR-Dry-Run': { exemplo: '1', efeito: 'Devolve o plano (estágios, candidatas, excluídas com motivo) sem chamar provedor. Só para chave com o diagnóstico ligado (senão, 403).' },
    'X-MR-Explain': { exemplo: '1', efeito: 'Devolve o rastro da decisão no cabeçalho X-MR-Trace e o tempo de cada fase em Server-Timing. Só para chave com o diagnóstico ligado.' },
    'X-MR-Request-Id': { exemplo: 'req_…', efeito: 'Id do registro: é o que se procura em Requisições.' },
    'X-MR-Served': { exemplo: 'cc@principal claude-opus-5-5', efeito: 'Conta e modelo que serviram. Troca de modelo nunca é calada.' },
    'X-MR-Route': { exemplo: 'dev-pesado#2', efeito: 'Combo e estágio que serviram.' },
    'X-MR-Attempts': { exemplo: '2', efeito: 'Quantas tentativas o pedido levou.' },
    'X-MR-Schema': {
      exemplo: 'nativo',
      efeito: 'Em pedido com JSON schema: confirma que ele foi no campo de saída estruturada do provedor. Conta que não garante o schema fica fora da rota (o motivo aparece no plano); se nenhuma garante, a resposta é 400.',
    },
  },
};

export type TextosDaApi = typeof api;
