// A skill pública: formato de SKILL.md, montada das fontes únicas, sem nada da instância além do endereço.
import { describe, expect, it } from 'vitest';
import { IDIOMAS } from '@/i18n/idioma';
import { cabecalhosDaApi, rotasDaApi } from './api-publica';
import { textoDaSkill } from './skill';

describe.each(IDIOMAS)('skill para agentes (%s)', (idioma) => {
  const texto = textoDaSkill('https://roteador.exemplo.com/', idioma);

  it('é um SKILL.md: frontmatter com name e description, e o endereço da instância', () => {
    expect(texto.startsWith('---\nname: marreira-router\ndescription: ')).toBe(true);
    expect(texto.split('\n---\n')[0]).not.toContain('\n\n');
    expect(texto).toContain('https://roteador.exemplo.com/v1');
    expect(texto).not.toContain('exemplo.com//');
  });

  it('cobre toda rota e todo cabeçalho da API (a lista vem de api-publica.ts)', () => {
    for (const r of rotasDaApi(idioma)) expect(texto).toContain(`\`${r.caminho}\``);
    for (const c of cabecalhosDaApi(idioma)) expect(texto).toContain(`\`${c.nome}\``);
  });

  it('não leva chave de verdade: só a máscara', () => {
    expect(texto).toContain('mr_live_…');
    expect(texto).not.toMatch(/mr_live_[A-Za-z0-9]{32}/);
  });

  it('ensina o perfil isolado das ferramentas, nunca a configuração global', () => {
    expect(texto).toContain('CLAUDE_CONFIG_DIR');
    expect(texto).toContain('CODEX_HOME');
    expect(texto).toContain('GEMINI_CLI_HOME');
    expect(texto).not.toMatch(/cat > ~\/\.claude\/settings\.json|cat > ~\/\.codex\/config\.toml|cat > ~\/\.gemini\/settings\.json/);
  });
});

describe('os dois idiomas da skill', () => {
  const pt = textoDaSkill('https://roteador.exemplo.com', 'pt-BR');
  const en = textoDaSkill('https://roteador.exemplo.com', 'en');

  it('dizem as mesmas coisas: as mesmas seções, os mesmos códigos de erro e os mesmos endereços', () => {
    const secoes = (t: string) => [...t.matchAll(/^#{1,3} /gm)].length;
    expect(secoes(en)).toBe(secoes(pt));
    const codigos = (t: string) => [...new Set([...t.matchAll(/`([a-z0-9]+(?:_[a-z0-9]+)+)`/g)].map((m) => m[1]))].sort();
    expect(codigos(en)).toEqual(codigos(pt));
    const enderecos = (t: string) => [...new Set([...t.matchAll(/https:\/\/roteador\.exemplo\.com[\w/.-]*/g)].map((m) => m[0].replace(/\.$/, '')))].sort();
    expect(enderecos(en)).toEqual(enderecos(pt));
  });

  it('o inglês não deixa palavra em português', () => {
    const semCodigo = en.replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '');
    expect(semCodigo).not.toMatch(/[áéíóúâêôãõç]/i);
  });
});
