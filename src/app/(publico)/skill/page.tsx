// /skill — a skill que ensina agentes de IA (Claude Code, Codex e outros) a usar este roteador: como instalar e o texto
// inteiro, o mesmo do /skill.md (fonte única: `src/lib/skill.ts`). Pública: só leva o endereço público da instância.
import type { Metadata } from 'next';
import { BlocoDeCodigo, CopiaEmLinha } from '@/components/copiar';
import { textoDaSkill } from '@/lib/skill';
import { linkPublico, urlPublica } from '@/lib/url';

export const metadata: Metadata = { title: 'Skill para agentes de IA' };

export default function PaginaDaSkill() {
  const texto = textoDaSkill(urlPublica());
  const md = linkPublico('/skill.md');
  return (
    <div className="stack-6">
      <div className="page-head">
        <h1>Skill para agentes de IA</h1>
        <p>
          O que um agente (Claude Code, Codex, OpenCode ou qualquer outro) precisa saber para usar este roteador: endereço, chave, rotas, modelos, cabeçalhos X-MR-*,
          erros e como apontar cada ferramenta. A chave não vem aqui: ela é criada no painel e passada pela pessoa que administra.
        </p>
      </div>

      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>Instalar</h2>
            <p>Como skill do Claude Code (vale para todos os projetos da máquina), ou como instrução de um repositório.</p>
          </div>
        </div>
        <div className="card__body stack-4">
          <BlocoDeCodigo titulo="Claude Code · Linux, macOS, Git Bash" terminal codigo={`mkdir -p ~/.claude/skills/marreira-router\ncurl -fsSL ${md} -o ~/.claude/skills/marreira-router/SKILL.md`} />
          <BlocoDeCodigo
            titulo="Claude Code · PowerShell"
            terminal
            codigo={`New-Item -ItemType Directory -Force "$HOME\\.claude\\skills\\marreira-router" | Out-Null\nInvoke-WebRequest ${md} -OutFile "$HOME\\.claude\\skills\\marreira-router\\SKILL.md"`}
          />
          <p className="t-sm t-faint">
            Codex e outros agentes: cole o texto abaixo no AGENTS.md do repositório, ou peça ao agente para ler o endereço da skill antes de configurar a ferramenta.
          </p>
          <CopiaEmLinha texto={md} rotulo="Copiar endereço da skill" />
        </div>
      </section>

      <BlocoDeCodigo titulo="SKILL.md" codigo={texto} />
    </div>
  );
}
