#!/usr/bin/env node
// Sincroniza a cópia do motor do 9router em `vendor/9router/` com uma tag (ou commit) do upstream.
//
//   node scripts/sync-9router.mjs --ref v0.5.124            # clona o upstream numa pasta temporária
//   node scripts/sync-9router.mjs --ref v0.5.124 --from <clone local já baixado>
//
// O que entra é a lista COPIAR abaixo (fonte única). A cópia é VERBATIM; a única mudança no código do upstream são
// os patches de `vendor/patches/*.patch`, aplicados em ordem depois da cópia (cada um documenta o defeito que corrige
// e é candidato a PR no upstream). Patch que não encaixa mais faz o sync FALHAR: o upstream mudou aquele trecho, e é
// preciso decidir se o patch ainda é necessário. O que é nosso dentro de `vendor/9router/` está em NOSSOS e nunca é
// sobrescrito. Depois do sync: revisar o diff e rodar `pnpm test` (a suíte de contrato em `src/upstream/`).
//
// Os logotipos dos provedores (`public/providers` do upstream, um arquivo por id do motor) vão para o `public/logos/` do
// app, e o mapa "id do provedor no Gabriel Router → arquivo" é gerado em `src/lib/logos-dos-provedores.json`.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = 'https://github.com/decolua/9router.git';
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const DESTINO = join(RAIZ, 'vendor', '9router');
const PATCHES = join(RAIZ, 'vendor', 'patches');

/** Caminhos do upstream copiados para `vendor/9router/`, com o mesmo layout (os imports relativos dele dependem disso). */
export const COPIAR = [
  'LICENSE',
  'open-sse',
  'src/lib/oauth',
  'src/lib/qoder',
  'src/shared/utils/ssrfGuard.js',
  'src/mitm/antigravityIdeVersion.js',
  'src/shared/constants/providers.js',
  'src/shared/constants/providersDisplay.js',
];

/** Logotipos: pasta do upstream → pasta do app servida em `/logos/` (fora de `vendor/`: o Next só serve o `public/`). */
export const LOGOS = { de: 'public/providers', para: 'public/logos' };
const MAPA_DE_LOGOS = join(RAIZ, 'src', 'lib', 'logos-dos-provedores.json');
/** Ordem de preferência quando o mesmo id tem mais de um formato. */
const FORMATOS_DE_LOGO = ['svg', 'png', 'webp', 'jpg'];

/** Arquivos NOSSOS dentro de `vendor/9router/` (adaptadores que o upstream importa por caminho relativo). */
export const NOSSOS = ['src/lib/db/helpers/kvStore.js', 'package.json', 'UPSTREAM.json', 'NOTICE.md'];

function argumento(nome) {
  const i = process.argv.indexOf(nome);
  return i > 0 ? process.argv[i + 1] : undefined;
}

function git(dir, ...args) {
  return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();
}

/**
 * Fim de linha LF em todo arquivo de texto copiado. O upstream é LF, mas um clone feito no Windows com
 * `core.autocrlf=true` (o padrão do Git for Windows) entrega CRLF; aí os patches, gerados sobre LF, não encaixam e
 * o diff do sync acusa o arquivo inteiro. Binário (com byte nulo) fica como está.
 */
function normalizarFimDeLinha(caminho) {
  if (statSync(caminho).isDirectory()) {
    for (const nome of readdirSync(caminho)) normalizarFimDeLinha(join(caminho, nome));
    return;
  }
  const bytes = readFileSync(caminho);
  if (bytes.includes(0)) return;
  const texto = bytes.toString('utf8');
  if (texto.includes('\r\n')) writeFileSync(caminho, texto.replace(/\r\n/g, '\n'));
}

/** Aplica `vendor/patches/*.patch` em ordem de nome. Os caminhos do patch são relativos a `vendor/9router/`. */
function aplicarPatches() {
  if (!existsSync(PATCHES)) return [];
  const arquivos = readdirSync(PATCHES).filter((nome) => nome.endsWith('.patch')).sort();
  for (const nome of arquivos) {
    const caminho = join(PATCHES, nome);
    const args = ['apply', '--directory=vendor/9router', '--whitespace=nowarn'];
    try {
      execFileSync('git', [...args, '--check', caminho], { cwd: RAIZ, stdio: 'pipe' });
    } catch (erro) {
      const detalhe = erro.stderr?.toString().trim() ?? String(erro);
      throw new Error(`O patch ${nome} não encaixa mais no upstream (o trecho mudou). Revisar o patch.\n${detalhe}`);
    }
    execFileSync('git', [...args, caminho], { cwd: RAIZ, stdio: 'inherit' });
    console.log(`patch aplicado: ${nome}`);
  }
  return arquivos;
}

/**
 * Copia os logotipos e gera o mapa. A chave principal é o PREFIXO (`uiAlias || alias`, o id do provedor no Gabriel Router
 * Router, como em `src/upstream/catalogo.ts`); os outros apelidos e os ids sem entrada no registro entram só onde a
 * chave está livre, para o prefixo de um provedor nunca pegar o logotipo de outro.
 */
async function copiarLogos(origem) {
  const de = join(origem, LOGOS.de);
  if (!existsSync(de)) throw new Error(`O upstream não tem mais ${LOGOS.de}: revisar LOGOS.`);
  const para = join(RAIZ, LOGOS.para);
  rmSync(para, { recursive: true, force: true });
  cpSync(de, para, { recursive: true });

  const porId = new Map();
  for (const nome of readdirSync(para).sort()) {
    const m = /^(.+)\.([a-z]+)$/.exec(nome);
    if (!m || !FORMATOS_DE_LOGO.includes(m[2])) continue;
    const atual = porId.get(m[1]);
    const formatoAtual = atual?.split('.').pop();
    if (!atual || FORMATOS_DE_LOGO.indexOf(m[2]) < FORMATOS_DE_LOGO.indexOf(formatoAtual)) porId.set(m[1], nome);
  }
  const registro = join(DESTINO, 'open-sse', 'providers', 'registry', 'index.js');
  const { default: REGISTRY } = await import(pathToFileURL(registro).href);
  const mapa = {};
  for (const e of REGISTRY) {
    const prefixo = e.uiAlias || e.alias || e.id;
    if (porId.has(e.id)) mapa[prefixo] = porId.get(e.id);
  }
  for (const e of REGISTRY) {
    if (!porId.has(e.id)) continue;
    for (const apelido of [e.id, e.alias, e.uiAlias]) if (apelido && !(apelido in mapa)) mapa[apelido] = porId.get(e.id);
  }
  for (const [id, nome] of porId) if (!(id in mapa)) mapa[id] = nome;
  const ordenado = Object.fromEntries(Object.entries(mapa).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(MAPA_DE_LOGOS, `${JSON.stringify(ordenado, null, 2)}\n`);
  return porId.size;
}

async function principal() {
  const ref = argumento('--ref');
  if (!ref) {
    console.error('Uso: node scripts/sync-9router.mjs --ref <tag ou commit> [--from <clone local>]');
    process.exit(2);
  }

  let origem = argumento('--from');
  let temporaria;
  if (!origem) {
    temporaria = mkdtempSync(join(tmpdir(), 'mr-sync-9router-'));
    console.log(`Clonando ${REPO} (${ref}) em ${temporaria}…`);
    execFileSync('git', ['-c', 'core.autocrlf=false', 'clone', '--quiet', '--depth', '1', '--branch', ref, REPO, temporaria], { stdio: 'inherit' });
    origem = temporaria;
  }

  const commit = git(origem, 'rev-parse', 'HEAD');
  const data = git(origem, 'log', '-1', '--format=%cI');
  const versao = JSON.parse(readFileSync(join(origem, 'package.json'), 'utf8')).version;

  // Guarda os arquivos nossos antes de limpar.
  const guardados = new Map();
  for (const rel of NOSSOS) {
    const caminho = join(DESTINO, rel);
    if (existsSync(caminho)) guardados.set(rel, readFileSync(caminho));
  }

  for (const rel of COPIAR) {
    const de = join(origem, rel);
    if (!existsSync(de)) throw new Error(`O upstream ${ref} não tem mais ${rel}: revisar a lista COPIAR.`);
    const para = join(DESTINO, rel);
    rmSync(para, { recursive: true, force: true });
    mkdirSync(dirname(para), { recursive: true });
    cpSync(de, para, { recursive: true });
    normalizarFimDeLinha(para);
  }

  for (const [rel, conteudo] of guardados) {
    mkdirSync(dirname(join(DESTINO, rel)), { recursive: true });
    writeFileSync(join(DESTINO, rel), conteudo);
  }

  const aplicados = aplicarPatches();
  const logos = await copiarLogos(origem);

  // package.json da cópia: o `appConstants.js` lê `../../package.json` para saber a versão. SEM `type`, como no
  // upstream: quase tudo é ESM, mas `src/mitm/antigravityIdeVersion.js` é CommonJS, e `type: module` faria o bundler
  // ler esse arquivo como ESM ("o módulo não tem exports"). Sem o campo, o formato é detectado arquivo a arquivo.
  writeFileSync(
    join(DESTINO, 'package.json'),
    `${JSON.stringify({ name: '9router-vendored', version: versao, private: true }, null, 2)}\n`,
  );
  writeFileSync(
    join(DESTINO, 'UPSTREAM.json'),
    `${JSON.stringify({ repo: REPO, ref, commit, data, versao, copiado: COPIAR, patches: aplicados }, null, 2)}\n`,
  );

  if (temporaria) rmSync(temporaria, { recursive: true, force: true });

  console.log(`\n9router ${versao} (${ref}, ${commit.slice(0, 7)}) copiado em ${relative(RAIZ, DESTINO)}; ${logos} logotipos em ${LOGOS.para}.`);
  try {
    console.log(git(RAIZ, 'diff', '--stat', '--', 'vendor/9router') || '(sem diferença no que já estava versionado)');
  } catch {
    // fora de um repositório git: só não mostra o diff
  }
  console.log('\nPróximo passo: revisar o diff e rodar `pnpm test` (suíte de contrato em src/upstream/).');
}

await principal();
