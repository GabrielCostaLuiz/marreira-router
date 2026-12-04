// O documento da skill pública (`/skill` e `/skill.md`): a prosa inteira, num idioma. As tabelas de rotas, seletor e
// cabeçalhos, os passos de cada ferramenta e os endereços chegam prontos (`DadosDaSkill`), das fontes únicas
// (`src/lib/api-publica.ts`, `src/lib/perfis.ts`): rota nova ou cabeçalho novo entram aqui sozinhos.
export type DadosDaSkill = {
  /** `roteador.exemplo.com`. */
  host: string;
  /** `https://roteador.exemplo.com`, sem barra no fim. */
  base: string;
  /** `base` + `/v1`. */
  v1: string;
  tabela: (cabecalho: string[], linhas: string[][]) => string;
  bloco: (linguagem: string, codigo: string) => string;
  /** Método, rota, formato e nota. */
  rotas: string[][];
  /** Modelo pedido e efeito. */
  seletor: string[][];
  /** Cabeçalho, sentido, exemplo e efeito. */
  cabecalhos: string[][];
  /** Os passos de uma ferramenta com perfil isolado, em markdown. */
  perfil: (id: 'claude-code' | 'codex' | 'opencode' | 'gemini-cli') => string;
  /** As ferramentas em que se cola endereço, chave e modelo, e onde. */
  colar: Array<{ nome: string; onde: string }>;
};

/** Erros que o roteador devolve com código próprio (no campo `error.code`/`error.type` do formato do cliente). */
const ERROS: string[][] = [
  ['400', '`corpo_invalido`, `modelo_ausente`', 'O corpo não é um objeto JSON, ou falta o `model`. Corrija o pedido; repetir não resolve.'],
  ['400', '`anexo_sem_suporte`', 'O pedido traz imagem, PDF/arquivo ou áudio e nenhum modelo da rota o recebe por este formato de API. Veja `attachments` de cada modelo em `GET /v1/models`; troque de modelo ou de formato, ou tire o anexo. Anexo no histórico da conversa também conta.'],
  ['400', '`schema_sem_garantia`', 'Pediu saída num JSON schema e nenhuma conta da rota garante o schema de forma nativa. Troque de modelo ou tire o schema.'],
  ['400', '`servico_sem_provedor`', 'Embeddings, imagem ou áudio com um modelo cujo provedor não faz o serviço. Use `prefixo/modelo` de um provedor que faça.'],
  ['413', '`corpo_grande`', 'O corpo passa do teto do roteador: 64 MB num pedido em JSON, 100 MB no áudio da transcrição. Diminua o pedido; repetir não resolve.'],
  ['400/413', 'mensagem do provedor', 'Contexto estourado (`prompt is too long`): a mensagem do provedor vem como veio. Compacte a conversa e mande de novo.'],
  ['401', '`chave_invalida`, `chave_revogada`, `chave_expirada`', 'A chave do roteador não vale. Peça outra a quem administra; não tente de novo com a mesma.'],
  ['402', '`orcamento_esgotado`, `upstream_quota`', 'A chave atingiu o teto de gasto do dia ou do mês, ou todas as contas da rota estão sem saldo no provedor (a mensagem diz qual). Repetir não resolve: quem administra põe crédito no provedor.'],
  ['403', '`modelo_fora_da_chave`, `seletor_recusado`, `ip_recusado`, `diagnostico_desligado`', 'A chave não libera esse modelo, não deixa escolher conta, não aceita este IP ou não tem o diagnóstico ligado.'],
  ['403', '`elevenlabs_desligado`, `elevenlabs_so_geracao`', 'A chave não tem a API nativa do ElevenLabs ligada, ou só gera e lê (criar, mudar ou apagar pede o nível "Tudo"). Quem administra muda na chave.'],
  ['400/413', '`caminho_invalido`, `corpo_grande`', 'Na API nativa do ElevenLabs: o caminho precisa começar pela versão (`/v1/elevenlabs/v1/...`), e o corpo tem teto de 100 MB.'],
  ['404', '`modelo_desconhecido`, `provedor_desconhecido`, `combo_desconhecido`', 'Ninguém serve esse nome. Liste com `GET /v1/models` e use um dos ids.'],
  ['429', '`limite_da_chave`, `conta_ocupada`, `upstream_quota`', 'Limite por minuto da chave, todas as contas da rota no teto de pedidos simultâneos, ou cota esgotada em todas as contas. Espere o `Retry-After` (segundos) e repita.'],
  ['502/504', '`upstream_5xx`, `upstream_timeout`', 'O provedor falhou ou não respondeu em todas as contas que o roteador tentou. Repetir depois costuma resolver.'],
  ['503', '`sem_rota`, `upstream_auth`, `combo_inativo`', 'Nenhuma conta disponível agora (em espera, sem login, combo desligado). Espere o `Retry-After`. Credencial recusada NO PROVEDOR volta como 503, nunca 401: a sua chave do roteador continua valendo.'],
];

export const skill = {
  documento: ({ host, base, v1, tabela, bloco, rotas, seletor, cabecalhos, perfil, colar }: DadosDaSkill) => `---
name: marreira-router
description: Como usar o Marreira Router em ${host} (roteador de IA compatível com OpenAI, Anthropic e Gemini, sobre várias contas de vários provedores). Use ao apontar Claude Code, Codex, OpenCode, Gemini CLI, Cursor, Cline ou um SDK para este roteador; ao escolher modelo, combo ou conta; ao ler os cabeçalhos X-MR-*; e ao entender um erro que ele devolveu.
---

# Marreira Router em ${host}

Um endpoint só, que fala os formatos da OpenAI, da Anthropic e do Gemini e escolhe, a cada pedido, qual conta de qual
provedor atende (assinatura, chave de API, servidor local), trocando de conta sozinho quando uma falha. Para o seu
código, é como chamar a API oficial: muda o endereço e a chave.

- **Endereço da API:** \`${v1}\` (OpenAI e compatíveis). SDK da Anthropic e Claude Code: \`${base}\` (eles acrescentam o \`/v1\`). SDK do Google e Gemini CLI: \`${base}\` (eles acrescentam o \`/v1beta\`).
- **Saúde:** \`GET ${base}/api/health\` (público): \`200\` com \`{"status":"ok"}\` ou \`503\`.

## Chave

A chave começa com \`mr_live_\` e é criada no painel do roteador (Chaves de API) por quem o administra. Ela aparece uma
vez só: quem não tem a chave pede a essa pessoa. Cada chave tem alcance próprio (quais contas, quais modelos, limites e
orçamento), então duas chaves podem ver listas de modelos diferentes.

Vai num destes cabeçalhos (todos valem em qualquer rota):

${tabela(['Cabeçalho', 'Quem usa'], [['`Authorization: Bearer mr_live_…`', 'OpenAI, Codex, Cursor, OpenCode, a maioria'], ['`x-api-key: mr_live_…`', 'Anthropic, Claude Code'], ['`x-goog-api-key: mr_live_…`', 'Google, Gemini CLI'], ['`xi-api-key: mr_live_…`', 'SDK do ElevenLabs']])}

Regras para o agente: a chave entra por variável de ambiente (\`MR_KEY\`) ou arquivo fora do repositório, nunca num
arquivo versionado, num comando que fica no histórico ou numa resposta. Não grave a configuração global da ferramenta
(\`~/.claude/settings.json\`, \`~/.codex/config.toml\`, \`~/.gemini/settings.json\`): use um perfil isolado, como nos passos abaixo.

## Primeiro teste

${bloco('bash', `export MR_KEY="mr_live_…"   # a chave que a pessoa passar

# O que esta chave pode chamar agora (ids para o campo "model")
curl -s ${v1}/models -H "Authorization: Bearer $MR_KEY"

# Uma pergunta, formato OpenAI (sem "stream", a resposta é JSON)
curl -s ${v1}/chat/completions \\
  -H "Authorization: Bearer $MR_KEY" -H "content-type: application/json" \\
  -d '{"model":"ID-DA-LISTA","messages":[{"role":"user","content":"Diga olá"}]}' -i`)}

Nos cabeçalhos da resposta, \`X-MR-Served\` diz qual conta e qual modelo atenderam.

## Rotas

${tabela(['Método', 'Rota', 'Formato', 'Nota'], rotas)}

## Modelos

- **\`GET /v1/models\` é a fonte da verdade:** lista só o que a sua chave pode chamar e que tem conta servindo agora. Não invente id. Antes de mandar imagem, PDF ou áudio, confira o \`attachments\` do modelo: \`image\`, \`pdf\` e \`audio\` dizem por quais formatos de API cada um chega (vazio = não chega).
- **\`prefixo/modelo\`** (\`cc/claude-opus-5-5\`, \`cx/gpt-5.5\`): o prefixo é o provedor. Sem prefixo, o roteador procura quem sirva o modelo.
- **Nome de combo ou de modelo virtual** (criados no painel): o roteador percorre os estágios dele, trocando de conta ou de modelo só quando o combo prevê, e sempre diz em \`X-MR-Served\` e \`X-MR-Route\`.
- **Sufixo \`[1m]\`** (o marcador de contexto do Claude Code) pode ir: o roteador tira antes de escolher a conta.
- **Escolher a conta** (só se a chave permitir escolher contas; senão, 403 \`seletor_recusado\`):

${tabela(['Modelo pedido', 'Efeito'], seletor)}

## Cabeçalhos X-MR-*

${tabela(['Cabeçalho', 'Sentido', 'Exemplo', 'Efeito'], cabecalhos)}

Para manter uma conversa longa na mesma conta (e no cache de prompt do provedor), mande sempre o mesmo \`X-MR-Session\`
(o Claude Code já manda o dele). O roteador nunca repassa ao provedor a sua chave, cookies nem os cabeçalhos \`X-MR-*\`.

## Como o roteador se comporta

- **Stream só com \`"stream": true\`.** Sem o campo, a resposta é JSON inteiro (como mandam as especificações da OpenAI e da Anthropic). Em \`/v1/messages\` sem stream, a resposta é um \`Message\` da Anthropic.
- **Keep-alive no stream:** em raciocínio longo, chegam \`event: ping\` (Anthropic) ou comentários \`: keep-alive\` (OpenAI) a cada poucos segundos. Os SDKs ignoram; um leitor próprio de SSE também deve ignorar.
- **Troca de conta só antes do primeiro byte.** Falha no meio de um stream chega ao cliente como está: repita o pedido.
- **Nada some calado:** imagem só vai para modelo com visão; pedido maior que o contexto do modelo pula a conta; JSON schema vai no campo nativo do provedor (\`X-MR-Schema: nativo\`) ou o pedido volta 400.
- **\`usage\` com margem:** o \`usage\` devolvido vem com 2.000 tokens a mais (margem para o cliente compactar antes de estourar). O custo de verdade fica no registro do roteador.
- **Cancelar vale:** fechar a conexão cancela o pedido ao provedor (o registro anota 499).

## Erros

O corpo vem no formato do cliente: OpenAI (o código abaixo em \`error.code\`) no resto, Anthropic em \`/v1/messages\` e
Google em \`/v1beta\` (nesses dois, o tipo do erro e a mensagem, que diz o motivo). Todo erro traz \`X-MR-Request-Id\`:
é ele que quem administra procura no painel (Requisições).

${tabela(['HTTP', 'Código', 'O que fazer'], ERROS)}

## Apontar as ferramentas

Perfis isolados: cada ferramenta abre por uma pasta própria em \`~/.marreira/\`, com a chave num arquivo à parte. Sem a
variável do perfil, a ferramenta abre como sempre. Troque \`cc/claude-sonnet-5-5\` por um id de \`GET /v1/models\`.

### Claude Code

${perfil('claude-code')}

### Codex CLI

${perfil('codex')}

### OpenCode

${perfil('opencode')}

### Gemini CLI

${perfil('gemini-cli')}

### Ferramentas de colar (endereço, chave e modelo na tela delas)

Base URL \`${v1}\`, a chave \`mr_live_…\` e um id de \`GET /v1/models\`, no lugar de uma API compatível com OpenAI:

${colar.map((f) => `- **${f.nome}:** ${f.onde}.`).join('\n')}

### SDKs

${bloco('python', `import os

# OpenAI (Python)
from openai import OpenAI
cliente = OpenAI(base_url="${v1}", api_key=os.environ["MR_KEY"])

# Anthropic (Python): base SEM o /v1
from anthropic import Anthropic
cliente = Anthropic(base_url="${base}", api_key=os.environ["MR_KEY"])

# Google GenAI (Python): base SEM o /v1beta
from google import genai
cliente = genai.Client(api_key=os.environ["MR_KEY"], http_options={"base_url": "${base}"})`)}

${bloco('ts', `// OpenAI (TypeScript)
import OpenAI from 'openai';
const cliente = new OpenAI({ baseURL: '${v1}', apiKey: process.env.MR_KEY });

// Anthropic (TypeScript): base SEM o /v1
import Anthropic from '@anthropic-ai/sdk';
const claude = new Anthropic({ baseURL: '${base}', apiKey: process.env.MR_KEY });`)}

### ElevenLabs completo (API nativa)

Fala e transcrição também passam pelas rotas compatíveis (\`/v1/audio/*\`). Todo o resto do ElevenLabs (clonar e criar
voz, música, efeitos, troca de voz, isolamento, dublagem, agentes, histórico) passa por \`${v1}/elevenlabs\`, que
repassa a chamada da API oficial como veio, com a conta do roteador. É o SDK oficial, só com outro endereço:

${bloco('python', `import os
from elevenlabs.client import ElevenLabs
cliente = ElevenLabs(base_url="${v1}/elevenlabs", api_key=os.environ["MR_KEY"])`)}

${bloco('ts', `import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
const eleven = new ElevenLabsClient({ baseUrl: '${v1}/elevenlabs', apiKey: process.env.MR_KEY });`)}

- A chave precisa da API nativa ligada: "Só gerar" (ler e gerar) ou "Tudo" (também criar e apagar vozes, dublagens e
  agentes). Sem ela, 403 \`elevenlabs_desligado\`.
- Vozes, dublagens e agentes moram numa conta do ElevenLabs. Com mais de uma conta, fixe a conta com
  \`X-MR-Accounts: <apelido>\` (a chave precisa deixar o cliente escolher conta). Só a geração troca de conta se uma
  falhar.
- WebSocket não passa (texto em tempo real, Scribe em tempo real, conversa com agente). Peça pela passagem a URL
  assinada ou o token de uso único (\`/v1/convai/conversation/get-signed-url\`, \`/v1/single-use-token/...\`) e
  conecte direto no ElevenLabs.
- Erro do pedido (400, 404, 422) volta como o ElevenLabs mandou. O consumo é em créditos da conta, que o painel mostra.

## Depurar

1. Leia \`X-MR-Served\`, \`X-MR-Route\` e \`X-MR-Attempts\` da resposta: dizem quem atendeu e quantas tentativas houve.
2. Guarde o \`X-MR-Request-Id\` e passe para quem administra: o painel mostra o rastro inteiro da decisão.
3. Com o **diagnóstico** ligado na chave (opção da chave no painel), \`X-MR-Dry-Run: 1\` devolve o plano sem chamar
   provedor nenhum, e \`X-MR-Explain: 1\` devolve o rastro no cabeçalho \`X-MR-Trace\` (JSON com escape de URL).
4. \`GET ${base}/api/health\` diz se o roteador e o banco dele estão de pé.
`,
};

export type TextosDaSkill = typeof skill;
