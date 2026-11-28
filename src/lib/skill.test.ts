// A skill pública: formato de SKILL.md, montada das fontes únicas, sem nada da instância além do endereço.
import { describe, expect, it } from 'vitest';
import { CABECALHOS_DA_API, ROTAS_DA_API } from './api-publica';
import { textoDaSkill } from './skill';

const texto = textoDaSkill('https://roteador.exemplo.com/');

describe('skill para agentes', () => {
  it('é um SKILL.md: frontmatter com name e description, e o endereço da instância', () => {
    expect(texto.startsWith('---\nname: marreira-router\ndescription: ')).toBe(true);
    expect(texto.split('\n---\n')[0]).not.toContain('\n\n');
    expect(texto).toContain('https://roteador.exemplo.com/v1');
    expect(texto).not.toContain('exemplo.com//');
  });

  it('cobre toda rota e todo cabeçalho da API (a lista vem de api-publica.ts)', () => {
    for (const r of ROTAS_DA_API) expect(texto).toContain(`\`${r.caminho}\``);
    for (const c of CABECALHOS_DA_API) expect(texto).toContain(`\`${c.nome}\``);
  });

  it('não leva chave de verdade: só a máscara', () => {
    expect(texto).toContain('mr_live_…');
    expect(texto).not.toMatch(/mr_live_[A-Za-z0-9]{32}/);
  });

  it('ensina o perfil isolado das ferramentas, nunca a configuração global', () => {
    expect(texto).toContain('CLAUDE_CONFIG_DIR');
    expect(texto).toContain('CODEX_HOME');
    expect(texto).not.toMatch(/cat > ~\/\.claude\/settings\.json|cat > ~\/\.codex\/config\.toml/);
  });
});
