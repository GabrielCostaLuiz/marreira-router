// O texto da skill pública (`/skill` e `/skill.md`): ensina um agente de IA (Claude Code, Codex, qualquer outro) a usar
// ESTE roteador: endereço, chave, rotas, modelos, cabeçalhos, erros e como apontar as ferramentas. Sai no formato de
// SKILL.md (frontmatter `name` + `description`), para instalar como skill; o mesmo texto serve de instrução colada no
// AGENTS.md de um repositório. A prosa mora no dicionário (`src/i18n/pt/skill.ts`); aqui ela recebe o que vem das fontes
// únicas (`api-publica.ts`, `perfis.ts`). Nunca leva dado da instância além do endereço público (nem contas, nem
// provedores, nem chave). Puro: roda no servidor e no teste.
import type { Idioma } from '@/i18n/idioma';
import { textosDaSkill } from '@/i18n/skill';
import { cabecalhosDaApi, rotasDaApi, sintaxeDoSeletor } from './api-publica';
import { ferramentasDe, passosDoPerfil } from './perfis';

const MASCARA = 'mr_live_…';

const tabela = (cabecalho: string[], linhas: string[][]) =>
  [`| ${cabecalho.join(' | ')} |`, `|${cabecalho.map(() => '---').join('|')}|`, ...linhas.map((l) => `| ${l.map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`)].join('\n');

const bloco = (linguagem: string, codigo: string) => `\`\`\`${linguagem}\n${codigo}\n\`\`\``;
const codigo = (texto: string) => `\`${texto}\``;

export function textoDaSkill(origem: string, idioma: Idioma): string {
  const base = origem.replace(/\/+$/, '');
  return textosDaSkill[idioma].documento({
    host: new URL(base).host,
    base,
    v1: `${base}/v1`,
    tabela,
    bloco,
    rotas: rotasDaApi(idioma).map((r) => [r.metodo, codigo(r.caminho), r.formato, r.nota]),
    seletor: sintaxeDoSeletor(idioma).map((s) => [codigo(s.exemplo), s.efeito]),
    cabecalhos: cabecalhosDaApi(idioma).map((c) => [codigo(c.nome), c.sentidoTexto, codigo(c.exemplo), c.efeito]),
    perfil: (id) =>
      passosDoPerfil(id, { origem: base, modelo: 'cc/claude-sonnet-5-5', modeloRapido: '', sistema: 'bash', mascaraDaChave: MASCARA }, idioma)
        .map((p) => `${p.titulo}. ${p.texto}\n\n${bloco('bash', p.codigo)}`)
        .join('\n\n'),
    colar: ferramentasDe(idioma).flatMap((f) => (f.tipo === 'colar' ? [{ nome: f.nome, onde: f.onde ?? '' }] : [])),
  });
}

export const ARQUIVO_DA_SKILL = 'SKILL.md';

/** Os comandos que instalam a skill no Claude Code a partir do endereço dela (aspas: o `?` do endereço é curinga no shell). */
export const instalacaoDaSkill = (md: string): Array<{ titulo: string; codigo: string }> => [
  {
    titulo: 'Claude Code · Linux, macOS, Git Bash',
    codigo: `mkdir -p ~/.claude/skills/marreira-router\ncurl -fsSL '${md}' -o ~/.claude/skills/marreira-router/${ARQUIVO_DA_SKILL}`,
  },
  {
    titulo: 'Claude Code · PowerShell',
    codigo: `New-Item -ItemType Directory -Force "$HOME\\.claude\\skills\\marreira-router" | Out-Null\nInvoke-WebRequest '${md}' -OutFile "$HOME\\.claude\\skills\\marreira-router\\${ARQUIVO_DA_SKILL}"`,
  },
];
