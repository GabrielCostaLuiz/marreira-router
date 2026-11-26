// Perfis isolados das ferramentas de código (tela de Integrações). Nunca gravam nem pedem para editar a configuração
// global da ferramenta (`~/.claude/settings.json`, `~/.codex/config.toml`): cada perfil mora numa pasta própria em
// `~/.marreira/<ferramenta>`, apontada por `CLAUDE_CONFIG_DIR`, `CODEX_HOME` ou `OPENCODE_CONFIG` só na hora de abrir.
// A chave fica num arquivo da pasta e entra pela variável de ambiente ao abrir: não vai para arquivo de configuração
// nem para o histórico do terminal (é digitada num prompt). O painel não tem o valor da chave (guarda só o hash).
// Puro: roda no cliente e no teste.

export type Sistema = 'powershell' | 'bash';
export type IdDaFerramenta = 'claude-code' | 'codex' | 'opencode' | 'cursor' | 'cline' | 'roo' | 'continue' | 'kilo';

export type Ferramenta = {
  id: IdDaFerramenta;
  nome: string;
  sigla: string;
  cor: string;
  /** Formato que ela fala com o roteador. */
  formato: string;
  /** `perfil`: pasta isolada + comando para abrir. `colar`: a pessoa cola endereço, chave e modelo na tela dela. */
  tipo: 'perfil' | 'colar';
  /** Onde se cola (ferramentas `colar`). */
  onde?: string;
};

export const FERRAMENTAS: Ferramenta[] = [
  { id: 'claude-code', nome: 'Claude Code', sigla: 'CC', cor: '#d97757', formato: 'Anthropic /v1/messages', tipo: 'perfil' },
  { id: 'codex', nome: 'Codex CLI', sigla: 'CX', cor: '#10a37f', formato: 'OpenAI Responses', tipo: 'perfil' },
  { id: 'opencode', nome: 'OpenCode', sigla: 'OC', cor: '#8fa3a0', formato: 'OpenAI /v1/chat/completions', tipo: 'perfil' },
  { id: 'cursor', nome: 'Cursor', sigla: 'CU', cor: '#9a9a9a', formato: 'OpenAI /v1/chat/completions', tipo: 'colar', onde: 'Configurações › Modelos › OpenAI API Key, com "Override OpenAI Base URL"' },
  { id: 'cline', nome: 'Cline', sigla: 'CL', cor: '#5b8def', formato: 'OpenAI /v1/chat/completions', tipo: 'colar', onde: 'VS Code › Cline › API Provider: "OpenAI Compatible"' },
  { id: 'roo', nome: 'Roo Code', sigla: 'RO', cor: '#9b6bff', formato: 'OpenAI /v1/chat/completions', tipo: 'colar', onde: 'VS Code › Roo Code › API Provider: "OpenAI Compatible"' },
  { id: 'continue', nome: 'Continue', sigla: 'CN', cor: '#7a8a99', formato: 'OpenAI /v1/chat/completions', tipo: 'colar', onde: 'config do Continue: provider "openai" com apiBase' },
  { id: 'kilo', nome: 'Kilo Code', sigla: 'KC', cor: '#d9a520', formato: 'OpenAI /v1/chat/completions', tipo: 'colar', onde: 'VS Code › Kilo Code › API Provider: "OpenAI Compatible"' },
];

export type Passo = { titulo: string; texto: string; arquivo?: string; codigo: string; terminal: boolean };

export type DadosDoPerfil = {
  /** Origem pública do roteador, sem barra no fim (`https://router.exemplo.com`). */
  origem: string;
  modelo: string;
  /** Modelo das tarefas de fundo do Claude Code (título da sessão, resumos). Vazio = o mesmo do principal. */
  modeloRapido: string;
  sistema: Sistema;
  /** `mr_live_ab…wxyz`: só para lembrar qual chave colar. */
  mascaraDaChave: string;
};

const PASTA = { 'claude-code': 'claude-code', codex: 'codex', opencode: 'opencode' } as const;

const pasta = (id: keyof typeof PASTA, s: Sistema) => (s === 'powershell' ? `$HOME\\.marreira\\${PASTA[id]}` : `~/.marreira/${PASTA[id]}`);
const arquivoNaPasta = (id: keyof typeof PASTA, nome: string, s: Sistema) => `${pasta(id, s)}${s === 'powershell' ? '\\' : '/'}${nome}`;

/** Script que cria a pasta, grava o arquivo de configuração e pede a chave num prompt (fora do histórico). */
function scriptDeCriacao(id: keyof typeof PASTA, nomeDoArquivo: string, conteudo: string, d: DadosDoPerfil): string {
  if (d.sistema === 'powershell') {
    // Here-string literal (@'…'@): nada dentro é interpretado pelo PowerShell. WriteAllText grava UTF-8 SEM BOM nas duas
    // versões (o Set-Content -Encoding utf8 do 5.1 põe BOM, e JSON/TOML com BOM pode não abrir).
    return [
      `New-Item -ItemType Directory -Force "${pasta(id, 'powershell')}" | Out-Null`,
      `$conteudo = @'`,
      conteudo,
      `'@`,
      `[IO.File]::WriteAllText("${arquivoNaPasta(id, nomeDoArquivo, 'powershell')}", $conteudo)`,
      `$k = Read-Host "Cole a chave ${d.mascaraDaChave}"`,
      `[IO.File]::WriteAllText("${arquivoNaPasta(id, 'chave.txt', 'powershell')}", $k.Trim()); Remove-Variable k`,
    ].join('\n');
  }
  return [
    `mkdir -p ${pasta(id, 'bash')}`,
    `cat > ${arquivoNaPasta(id, nomeDoArquivo, 'bash')} <<'MR_EOF'`,
    conteudo,
    'MR_EOF',
    `read -rsp 'Cole a chave ${d.mascaraDaChave}: ' K && printf '%s' "$K" > ${arquivoNaPasta(id, 'chave.txt', 'bash')} && unset K && echo`,
    `chmod 600 ${arquivoNaPasta(id, 'chave.txt', 'bash')}`,
  ].join('\n');
}

/** Comando que abre a ferramenta com o perfil: as variáveis valem só para esta execução (bash) ou esta janela (PowerShell). */
function comandoDeAbrir(id: keyof typeof PASTA, variaveis: Array<[string, 'pasta' | 'chave' | string]>, programa: string, s: Sistema): string {
  const valor = (v: string) => (v === 'pasta' ? pasta(id, s) : v === 'chave' ? null : v);
  if (s === 'powershell') {
    const linhas = variaveis.map(([nome, v]) => (v === 'chave' ? `$env:${nome} = (Get-Content -Raw "${arquivoNaPasta(id, 'chave.txt', 'powershell')}").Trim()` : `$env:${nome} = "${valor(v)}"`));
    return [...linhas, programa].join('\n');
  }
  const partes = variaveis.map(([nome, v]) => (v === 'chave' ? `${nome}="$(cat ${arquivoNaPasta(id, 'chave.txt', 'bash')})"` : `${nome}=${valor(v)}`));
  return `${partes.join(' \\\n  ')} \\\n  ${programa}`;
}

export function passosDoPerfil(id: IdDaFerramenta, d: DadosDoPerfil): Passo[] {
  const v1 = `${d.origem}/v1`;
  const modelo = d.modelo.trim() || 'escolha-um-modelo';
  const ps = d.sistema === 'powershell';
  const abrirTexto = ps ? 'As variáveis valem só para esta janela do PowerShell; o resto do sistema não muda.' : 'As variáveis valem só para esta execução; o resto do sistema não muda.';

  if (id === 'claude-code') {
    const config = JSON.stringify({ env: { ANTHROPIC_BASE_URL: d.origem, ANTHROPIC_MODEL: modelo, ANTHROPIC_DEFAULT_HAIKU_MODEL: d.modeloRapido.trim() || modelo } }, null, 2);
    return [
      {
        titulo: 'Crie o perfil',
        texto: `Pasta nova em ${pasta('claude-code', d.sistema)}, com o settings.json do perfil (endereço e modelos) e a chave num arquivo à parte. O seu ~/.claude não é tocado.`,
        arquivo: arquivoNaPasta('claude-code', 'settings.json', d.sistema),
        codigo: scriptDeCriacao('claude-code', 'settings.json', config, d),
        terminal: true,
      },
      {
        titulo: 'Abra o Claude Code pelo perfil',
        texto: `${abrirTexto} Sem o CLAUDE_CONFIG_DIR, o Claude Code abre como sempre, com a sua conta.`,
        codigo: comandoDeAbrir('claude-code', [['CLAUDE_CONFIG_DIR', 'pasta'], ['ANTHROPIC_AUTH_TOKEN', 'chave']], 'claude', d.sistema),
        terminal: true,
      },
    ];
  }
  if (id === 'codex') {
    const config = [`model = "${modelo}"`, 'model_provider = "marreira"', '', '[model_providers.marreira]', 'name = "Marreira Router"', `base_url = "${v1}"`, 'env_key = "MR_KEY"', 'wire_api = "responses"'].join('\n');
    return [
      {
        titulo: 'Crie o perfil',
        texto: `Pasta nova em ${pasta('codex', d.sistema)}, com um config.toml que só conhece o roteador. O seu ~/.codex não é tocado; a chave entra pela variável MR_KEY.`,
        arquivo: arquivoNaPasta('codex', 'config.toml', d.sistema),
        codigo: scriptDeCriacao('codex', 'config.toml', config, d),
        terminal: true,
      },
      {
        titulo: 'Abra o Codex pelo perfil',
        texto: `${abrirTexto} Sem o CODEX_HOME, o Codex abre como sempre.`,
        codigo: comandoDeAbrir('codex', [['CODEX_HOME', 'pasta'], ['MR_KEY', 'chave']], 'codex', d.sistema),
        terminal: true,
      },
    ];
  }
  if (id === 'opencode') {
    const config = JSON.stringify(
      {
        $schema: 'https://opencode.ai/config.json',
        provider: { marreira: { npm: '@ai-sdk/openai-compatible', name: 'Marreira Router', options: { baseURL: v1, apiKey: '{env:MR_KEY}' }, models: { [modelo]: {} } } },
        model: `marreira/${modelo}`,
      },
      null,
      2,
    );
    return [
      {
        titulo: 'Crie o perfil',
        texto: `Pasta nova em ${pasta('opencode', d.sistema)}, com um opencode.json só do roteador. A configuração global do OpenCode não é tocada.`,
        arquivo: arquivoNaPasta('opencode', 'opencode.json', d.sistema),
        codigo: scriptDeCriacao('opencode', 'opencode.json', config, d),
        terminal: true,
      },
      {
        titulo: 'Abra o OpenCode pelo perfil',
        texto: abrirTexto,
        codigo: comandoDeAbrir('opencode', [['OPENCODE_CONFIG', arquivoNaPasta('opencode', 'opencode.json', d.sistema)], ['MR_KEY', 'chave']], 'opencode', d.sistema),
        terminal: true,
      },
    ];
  }
  const f = FERRAMENTAS.find((x) => x.id === id);
  return [
    {
      titulo: 'Cole na ferramenta',
      texto: `${f?.onde ? `Onde: ${f.onde}. ` : ''}A chave é a que você copiou ao criá-la (${d.mascaraDaChave}); o painel não mostra o valor de novo.`,
      codigo: [`Base URL:  ${v1}`, `API key:   ${d.mascaraDaChave}  (cole o valor completo)`, `Modelo:    ${modelo}`].join('\n'),
      terminal: false,
    },
  ];
}
