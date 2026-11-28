// GET /skill.md — a skill do roteador em texto cru (formato SKILL.md, com frontmatter), para um agente baixar e instalar
// (`~/.claude/skills/marreira-router/SKILL.md`) ou ler direto. Pública: só leva o endereço público da instância.
import { textoDaSkill } from '@/lib/skill';
import { urlPublica } from '@/lib/url';

export const dynamic = 'force-dynamic';

export function GET(): Response {
  return new Response(textoDaSkill(urlPublica()), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'Content-Disposition': 'inline; filename="SKILL.md"' },
  });
}
