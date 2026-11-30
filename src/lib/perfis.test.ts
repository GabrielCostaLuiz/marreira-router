// Perfis isolados: nunca a configuração global da ferramenta, nunca a chave dentro da configuração, e o script gerado
// funciona de verdade (é executado aqui numa pasta temporária, em bash e, no Windows, em PowerShell).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IDIOMAS } from '@/i18n/idioma';
import { FERRAMENTAS, ferramentasDe, passosDoPerfil, type DadosDoPerfil } from './perfis';

const base: DadosDoPerfil = { origem: 'https://router.exemplo.com', modelo: 'dev-pesado', modeloRapido: 'rapido', sistema: 'bash', mascaraDaChave: 'mr_live_ab…wxyz' };
const CHAVE = 'mr_live_chave_de_teste_1234567890';

const temBash = spawnSync('bash', ['-c', 'echo ok'], { encoding: 'utf8' }).stdout?.trim() === 'ok';
const temPowerShell = process.platform === 'win32' && spawnSync('powershell', ['-NoProfile', '-Command', 'echo ok'], { encoding: 'utf8' }).stdout?.trim() === 'ok';

describe('perfis isolados', () => {
  it.each(IDIOMAS)('nenhum passo de nenhuma ferramenta aponta para a configuração global (%s)', (idioma) => {
    for (const f of FERRAMENTAS) {
      for (const sistema of ['bash', 'powershell'] as const) {
        const tudo = passosDoPerfil(f.id, { ...base, sistema }, idioma)
          .map((p) => `${p.arquivo ?? ''}\n${p.codigo}`)
          .join('\n');
        // O `.gemini` DENTRO da pasta do perfil é o do perfil; o proibido é o da pasta pessoal.
        expect(tudo).not.toMatch(/~\/\.claude\b|\\\.claude\\|~\/\.codex\b|\\\.codex\\|\.config\/opencode|~\/\.gemini\b|\$HOME\\\.gemini\b/);
        expect(tudo).not.toContain(CHAVE);
      }
    }
  });

  it('ferramenta de colar diz onde colar, no idioma pedido', () => {
    expect(passosDoPerfil('cursor', base, 'pt-BR')[0]?.texto).toContain('Onde: Configurações › Modelos');
    expect(passosDoPerfil('cursor', base, 'en')[0]?.texto).toContain('Where: Settings › Models');
    for (const f of FERRAMENTAS) if (f.tipo === 'colar') for (const idioma of IDIOMAS) expect(ferramentasDe(idioma).find((x) => x.id === f.id)?.onde, `${f.id} ${idioma}`).toBeTruthy();
  });

  it('Claude Code: base sem /v1, modelos e o token só no comando de abrir', () => {
    const [criar, abrir] = passosDoPerfil('claude-code', base, 'pt-BR');
    expect(criar?.codigo).toContain('"ANTHROPIC_BASE_URL": "https://router.exemplo.com"');
    expect(criar?.codigo).toContain('"ANTHROPIC_DEFAULT_HAIKU_MODEL": "rapido"');
    expect(criar?.codigo).not.toContain('AUTH_TOKEN');
    expect(abrir?.codigo).toContain('CLAUDE_CONFIG_DIR=~/.marreira/claude-code');
    expect(abrir?.codigo).toContain('ANTHROPIC_AUTH_TOKEN="$(cat ~/.marreira/claude-code/chave.txt)"');
  });

  it('Codex: provedor próprio na API Responses, chave pela variável MR_KEY', () => {
    const [criar, abrir] = passosDoPerfil('codex', { ...base, sistema: 'powershell' }, 'pt-BR');
    expect(criar?.codigo).toContain('base_url = "https://router.exemplo.com/v1"');
    expect(criar?.codigo).toContain('wire_api = "responses"');
    expect(criar?.codigo).toContain('env_key = "MR_KEY"');
    expect(abrir?.codigo).toContain('$env:CODEX_HOME = "$HOME\\.marreira\\codex"');
    expect(abrir?.codigo.split('\n').at(-1)).toBe('codex');
  });

  it('Gemini CLI: pasta pessoal própria, entrada por chave de API explícita e base sem /v1beta', () => {
    const [criar, abrir] = passosDoPerfil('gemini-cli', base, 'pt-BR');
    // Sem o tipo explícito, o `gemini -p` recusa a configuração quando o endereço é trocado.
    expect(criar?.codigo).toContain('"selectedType": "gemini-api-key"');
    expect(criar?.arquivo).toBe('~/.marreira/gemini-cli/.gemini/settings.json');
    expect(abrir?.codigo).toContain('GEMINI_CLI_HOME=~/.marreira/gemini-cli ');
    expect(abrir?.codigo).toContain('GOOGLE_GEMINI_BASE_URL=https://router.exemplo.com ');
    expect(abrir?.codigo).toContain('GEMINI_API_KEY="$(cat ~/.marreira/gemini-cli/chave.txt)"');
    expect(abrir?.codigo.split('\n').at(-1)?.trim()).toBe('gemini');
  });

  it('ferramenta de colar: endereço com /v1, a chave só mascarada', () => {
    const [p] = passosDoPerfil('cursor', base, 'pt-BR');
    expect(p?.codigo).toContain('Base URL:  https://router.exemplo.com/v1');
    expect(p?.codigo).toContain('mr_live_ab…wxyz');
    expect(p?.terminal).toBe(false);
  });

  it.skipIf(!temBash).each(IDIOMAS)('bash: o script cria a pasta, a configuração legível e a chave à parte (%s)', (idioma) => {
    const casa = mkdtempSync(join(tmpdir(), 'mr-perfil-'));
    try {
      for (const id of ['claude-code', 'codex', 'opencode', 'gemini-cli'] as const) {
        const [criar] = passosDoPerfil(id, base, idioma);
        const r = spawnSync('bash', ['-c', criar!.codigo], { input: `${CHAVE}\n`, env: { ...process.env, HOME: casa }, encoding: 'utf8' });
        expect(r.status, r.stderr).toBe(0);
        const pasta = join(casa, '.marreira', id);
        expect(readFileSync(join(pasta, 'chave.txt'), 'utf8')).toBe(CHAVE);
        const arquivo = { 'claude-code': 'settings.json', codex: 'config.toml', opencode: 'opencode.json', 'gemini-cli': '.gemini/settings.json' }[id];
        const texto = readFileSync(join(pasta, arquivo), 'utf8');
        expect(texto).not.toContain(CHAVE);
        if (arquivo.endsWith('.json')) expect(() => JSON.parse(texto)).not.toThrow();
        else expect(texto).toContain('[model_providers.marreira]');
      }
    } finally {
      rmSync(casa, { recursive: true, force: true });
    }
  });

  it.skipIf(!temPowerShell).each(IDIOMAS)('PowerShell: o mesmo script, UTF-8 sem BOM (%s)', (idioma) => {
    const casa = mkdtempSync(join(tmpdir(), 'mr-perfil-ps-'));
    try {
      const [criar] = passosDoPerfil('claude-code', { ...base, sistema: 'powershell' }, idioma);
      // $HOME é automática no PowerShell: o teste troca pela pasta temporária. Roda como .ps1 (com BOM: o 5.1 lê arquivo
      // sem BOM como ANSI, e a máscara da chave tem reticências); o Read-Host lê a chave da entrada padrão. O modo
      // `-Command -` não serve: lê linha a linha e não junta a here-string.
      const arquivo = join(casa, 'criar.ps1');
      writeFileSync(arquivo, `﻿${criar!.codigo.replaceAll('$HOME', casa)}`);
      const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', arquivo], { input: `${CHAVE}\n`, encoding: 'utf8' });
      const pasta = join(casa, '.marreira', 'claude-code');
      expect(existsSync(join(pasta, 'settings.json')), r.stderr).toBe(true);
      const bytes = readFileSync(join(pasta, 'settings.json'));
      expect(bytes[0]).not.toBe(0xef);
      expect(JSON.parse(bytes.toString('utf8')).env.ANTHROPIC_MODEL).toBe('dev-pesado');
      expect(readFileSync(join(pasta, 'chave.txt'), 'utf8')).toBe(CHAVE);

      // O Gemini CLI tem o arquivo numa subpasta: o script precisa criá-la.
      const [criarGemini] = passosDoPerfil('gemini-cli', { ...base, sistema: 'powershell' }, idioma);
      writeFileSync(arquivo, `﻿${criarGemini!.codigo.replaceAll('$HOME', casa)}`);
      const g = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', arquivo], { input: `${CHAVE}\n`, encoding: 'utf8' });
      const pastaDoGemini = join(casa, '.marreira', 'gemini-cli');
      expect(existsSync(join(pastaDoGemini, '.gemini', 'settings.json')), g.stderr).toBe(true);
      expect(JSON.parse(readFileSync(join(pastaDoGemini, '.gemini', 'settings.json'), 'utf8')).model.name).toBe('dev-pesado');
      expect(readFileSync(join(pastaDoGemini, 'chave.txt'), 'utf8')).toBe(CHAVE);
    } finally {
      rmSync(casa, { recursive: true, force: true });
    }
  });
});
