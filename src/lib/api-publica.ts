// O que a API pública do roteador atende de verdade: rotas, sintaxe de escolha de conta e cabeçalhos X-MR-*. Fonte
// única da tela de Endpoint; o teste `api-publica.test.ts` confere que cada rota listada existe em `src/app/api` e que
// cada cabeçalho de pedido é lido pelo proxy (lista que promete o que não existe é pior que lista nenhuma).

export type RotaDaApi = { metodo: 'GET' | 'POST'; caminho: string; formato: string; nota: string; arquivo: string };

export const ROTAS_DA_API: RotaDaApi[] = [
  { metodo: 'POST', caminho: '/v1/chat/completions', formato: 'OpenAI Chat', nota: 'O formato mais aceito: Cursor, Cline, SDKs da OpenAI.', arquivo: 'v1/chat/completions' },
  { metodo: 'POST', caminho: '/v1/responses', formato: 'OpenAI Responses', nota: 'Codex CLI e clientes novos da OpenAI. Também /v1/responses/compact.', arquivo: 'v1/responses' },
  { metodo: 'POST', caminho: '/v1/messages', formato: 'Anthropic', nota: 'Claude Code e SDK da Anthropic; sem stream, devolve um Message.', arquivo: 'v1/messages' },
  { metodo: 'POST', caminho: '/v1/messages/count_tokens', formato: 'Anthropic', nota: 'Estimativa local, sem chamar provedor.', arquivo: 'v1/messages/count_tokens' },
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
  { nome: 'X-MR-Dry-Run', sentido: 'pedido', exemplo: '1', efeito: 'Devolve o plano (estágios, candidatas, excluídas com motivo) sem chamar provedor.' },
  { nome: 'X-MR-Explain', sentido: 'pedido', exemplo: '1', efeito: 'Devolve o rastro da decisão no cabeçalho X-MR-Trace.' },
  { nome: 'X-MR-Request-Id', sentido: 'resposta', exemplo: 'req_…', efeito: 'Id do registro: é o que se procura em Requisições.' },
  { nome: 'X-MR-Served', sentido: 'resposta', exemplo: 'cc@principal claude-opus-5-5', efeito: 'Conta e modelo que serviram. Troca de modelo nunca é calada.' },
  { nome: 'X-MR-Route', sentido: 'resposta', exemplo: 'dev-pesado#2', efeito: 'Combo e estágio que serviram.' },
  { nome: 'X-MR-Attempts', sentido: 'resposta', exemplo: '2', efeito: 'Quantas tentativas o pedido levou.' },
  { nome: 'X-MR-Schema', sentido: 'resposta', exemplo: 'nativo', efeito: 'Em pedido com JSON schema: confirma que ele foi no campo de saída estruturada do provedor. Conta que não garante o schema fica fora da rota (o motivo aparece no plano); se nenhuma garante, a resposta é 400.' },
];
