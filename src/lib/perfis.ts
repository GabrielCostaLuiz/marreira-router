// Perfis isolados das ferramentas de código (tela de Integrações). Nunca gravam nem pedem para editar a configuração
// global da ferramenta (`~/.claude/settings.json`, `~/.codex/config.toml`): cada perfil mora numa pasta própria em
// `~/.marreira/<ferramenta>`, apontada por `CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `OPENCODE_CONFIG` ou `GEMINI_CLI_HOME`
// só na hora de abrir.
// A chave fica num arquivo da pasta e entra pela variável de ambiente ao abrir: não vai para arquivo de configuração
// nem para o histórico do terminal (é digitada num prompt). O painel não tem o valor da chave (guarda só o hash).
// Puro: roda no cliente e no teste. O que a pessoa lê vem do dicionário (`src/i18n/pt/perfis.ts`), no idioma pedido.
import type { Idioma } from '@/i18n/idioma';
import { textosDosPerfis } from '@/i18n/perfis';
import type { TextosDosPerfis } from '@/i18n/pt/perfis';

export type Sistema = 'powershell' | 'bash';
export type IdDaFerramenta = 'claude-code' | 'codex' | 'opencode' | 'gemini-cli' | 'cursor' | 'cline' | 'roo' | 'continue' | 'kilo';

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

/** Só a estrutura: `onde` é texto e sai no idioma, por `ferramentasDe`. */
export const FERRAMENTAS: Ferramenta[] = [
  { id: 'claude-code', nome: 'Claude Code', sigla: 'CC', cor: '#d97757', formato: 'Anthropic /v1/messages', tipo: 'perfil' },
  { id: 'codex', nome: 'Codex CLI', sigla: 'CX', cor: '#10a37f', formato: 'OpenAI Responses', tipo: 'perfil' },
  { id: 'opencode', nome: 'OpenCode', sigla: 'OC', cor: '#8fa3a0', formato: 'OpenAI /v1/chat/completions', tipo: 'perfil' },
  { id: 'gemini-cli', nome: 'Gemini CLI', sigla: 'GC', cor: '#4285f4', formato: 'Gemini /v1beta', tipo: 'perfil' },
  { id: 'cursor', nome: 'Cursor', sigla: 'CU', cor: '#9a9a9a', formato: 'OpenAI /v1/chat/completions', tipo: 'colar' },
  { id: 'cline', nome: 'Cline', sigla: 'CL', cor: '#5b8def', formato: 'OpenAI /v1/chat/completions', tipo: 'colar' },
  { id: 'roo', nome: 'Roo Code', sigla: 'RO', cor: '#9b6bff', formato: 'OpenAI /v1/chat/completions', tipo: 'colar' },
  { id: 'continue', nome: 'Continue', sigla: 'CN', cor: '#7a8a99', formato: 'OpenAI /v1/chat/completions', tipo: 'colar' },
  { id: 'kilo', nome: 'Kilo Code', sigla: 'KC', cor: '#d9a520', formato: 'OpenAI /v1/chat/completions', tipo: 'colar' },
];

/** As ferramentas com o texto num idioma (onde se cola, nas que não têm perfil isolado). */
export function ferramentasDe(idioma: Idioma): Ferramenta[] {
  const onde: Record<string, string> = textosDosPerfis[idioma].onde;
  return FERRAMENTAS.map((f) => (f.tipo === 'colar' ? { ...f, onde: onde[f.id] } : f));
}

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

const PASTA = { 'claude-code': 'claude-code', codex: 'codex', opencode: 'opencode', 'gemini-cli': 'gemini-cli' } as const;

const separador = (s: Sistema) => (s === 'powershell' ? '\\' : '/');
const pasta = (id: keyof typeof PASTA, s: Sistema) => (s === 'powershell' ? `$HOME\\.marreira\\${PASTA[id]}` : `~/.marreira/${PASTA[id]}`);
/** `nome` pode ter subpasta, escrita com `/` (`.gemini/settings.json`). */
const arquivoNaPasta = (id: keyof typeof PASTA, nome: string, s: Sistema) => `${pasta(id, s)}${separador(s)}${nome.replaceAll('/', separador(s))}`;

/** Script que cria a pasta, grava o arquivo de configuração e pede a chave num prompt (fora do histórico). */
function scriptDeCriacao(id: keyof typeof PASTA, nomeDoArquivo: string, conteudo: string, d: DadosDoPerfil, t: TextosDosPerfis): string {
  // A pasta do arquivo de configuração: a do perfil, ou uma dentro dela. Criá-la cria as duas.
  const completo = arquivoNaPasta(id, nomeDoArquivo, d.sistema);
  const pastaDoArquivo = completo.slice(0, completo.lastIndexOf(separador(d.sistema)));
  if (d.sistema === 'powershell') {
    // Here-string literal (@'…'@): nada dentro é interpretado pelo PowerShell. WriteAllText grava UTF-8 SEM BOM nas duas
    // versões (o Set-Content -Encoding utf8 do 5.1 põe BOM, e JSON/TOML com BOM pode não abrir).
    return [
      `New-Item -ItemType Directory -Force "${pastaDoArquivo}" | Out-Null`,
      `$conteudo = @'`,
      conteudo,
      `'@`,
      `[IO.File]::WriteAllText("${arquivoNaPasta(id, nomeDoArquivo, 'powershell')}", $conteudo)`,
      `$k = Read-Host "${t.coleAChave(d.mascaraDaChave)}"`,
      `[IO.File]::WriteAllText("${arquivoNaPasta(id, 'chave.txt', 'powershell')}", $k.Trim()); Remove-Variable k`,
    ].join('\n');
  }
  return [
    `mkdir -p ${pastaDoArquivo}`,
    `cat > ${arquivoNaPasta(id, nomeDoArquivo, 'bash')} <<'MR_EOF'`,
    conteudo,
    'MR_EOF',
    `read -rsp '${t.coleAChave(d.mascaraDaChave)}: ' K && printf '%s' "$K" > ${arquivoNaPasta(id, 'chave.txt', 'bash')} && unset K && echo`,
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

export function passosDoPerfil(id: IdDaFerramenta, d: DadosDoPerfil, idioma: Idioma): Passo[] {
  const t = textosDosPerfis[idioma];
  const v1 = `${d.origem}/v1`;
  const modelo = d.modelo.trim() || t.semModelo;
  const ps = d.sistema === 'powershell';
  const abrirTexto = ps ? t.soNestaJanela : t.soNestaExecucao;

  if (id === 'claude-code') {
    const config = JSON.stringify({ env: { ANTHROPIC_BASE_URL: d.origem, ANTHROPIC_MODEL: modelo, ANTHROPIC_DEFAULT_HAIKU_MODEL: d.modeloRapido.trim() || modelo } }, null, 2);
    return [
      {
        titulo: t.crie,
        texto: t.claudeCode.criar(pasta('claude-code', d.sistema)),
        arquivo: arquivoNaPasta('claude-code', 'settings.json', d.sistema),
        codigo: scriptDeCriacao('claude-code', 'settings.json', config, d, t),
        terminal: true,
      },
      {
        titulo: t.claudeCode.abra,
        texto: t.claudeCode.abrir(abrirTexto),
        codigo: comandoDeAbrir('claude-code', [['CLAUDE_CONFIG_DIR', 'pasta'], ['ANTHROPIC_AUTH_TOKEN', 'chave']], 'claude', d.sistema),
        terminal: true,
      },
    ];
  }
  if (id === 'codex') {
    const config = [`model = "${modelo}"`, 'model_provider = "marreira"', '', '[model_providers.marreira]', 'name = "Marreira Router"', `base_url = "${v1}"`, 'env_key = "MR_KEY"', 'wire_api = "responses"'].join('\n');
    return [
      {
        titulo: t.crie,
        texto: t.codex.criar(pasta('codex', d.sistema)),
        arquivo: arquivoNaPasta('codex', 'config.toml', d.sistema),
        codigo: scriptDeCriacao('codex', 'config.toml', config, d, t),
        terminal: true,
      },
      {
        titulo: t.codex.abra,
        texto: t.codex.abrir(abrirTexto),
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
        titulo: t.crie,
        texto: t.opencode.criar(pasta('opencode', d.sistema)),
        arquivo: arquivoNaPasta('opencode', 'opencode.json', d.sistema),
        codigo: scriptDeCriacao('opencode', 'opencode.json', config, d, t),
        terminal: true,
      },
      {
        titulo: t.opencode.abra,
        texto: abrirTexto,
        codigo: comandoDeAbrir('opencode', [['OPENCODE_CONFIG', arquivoNaPasta('opencode', 'opencode.json', d.sistema)], ['MR_KEY', 'chave']], 'opencode', d.sistema),
        terminal: true,
      },
    ];
  }
  if (id === 'gemini-cli') {
    // `GEMINI_CLI_HOME` troca a pasta PESSOAL: o CLI lê `<ela>/.gemini/settings.json`. O tipo de entrada vai explícito:
    // com `GOOGLE_GEMINI_BASE_URL` definido o CLI escolhe sozinho o `gateway`, que ele mesmo recusa no `gemini -p`
    // ("Invalid auth method selected.", conferido no código do 0.71.1).
    const config = JSON.stringify({ security: { auth: { selectedType: 'gemini-api-key' } }, model: { name: modelo } }, null, 2);
    return [
      {
        titulo: t.crie,
        texto: t.geminiCli.criar(pasta('gemini-cli', d.sistema)),
        arquivo: arquivoNaPasta('gemini-cli', '.gemini/settings.json', d.sistema),
        codigo: scriptDeCriacao('gemini-cli', '.gemini/settings.json', config, d, t),
        terminal: true,
      },
      {
        titulo: t.geminiCli.abra,
        texto: t.geminiCli.abrir(abrirTexto),
        codigo: comandoDeAbrir('gemini-cli', [['GEMINI_CLI_HOME', 'pasta'], ['GOOGLE_GEMINI_BASE_URL', d.origem], ['GEMINI_API_KEY', 'chave']], 'gemini', d.sistema),
        terminal: true,
      },
    ];
  }
  const f = ferramentasDe(idioma).find((x) => x.id === id);
  return [
    {
      titulo: t.colar.titulo,
      texto: t.colar.texto(f?.onde ?? null, d.mascaraDaChave),
      codigo: [`Base URL:  ${v1}`, `API key:   ${d.mascaraDaChave}  (${t.colar.valorCompleto})`, `${`${t.colar.modelo}:`.padEnd(11)}${modelo}`].join('\n'),
      terminal: false,
    },
  ];
}
