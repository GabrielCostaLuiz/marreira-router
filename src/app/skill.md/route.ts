// GET /skill.md — a skill do roteador em texto cru (formato SKILL.md, com frontmatter), para um agente baixar e instalar
// (`~/.claude/skills/marreira-router/SKILL.md`) ou ler direto. Pública: só leva o endereço público da instância.
//
// O idioma: `?lang=en` ou `?lang=pt-BR` → o `Accept-Language` de quem pede → o da instância. Sem cookie: quem baixa é um
// programa, e o cookie é da pessoa que usa o painel neste navegador.
import { idiomaDoNavegador } from '@/i18n/idioma';
import { idiomaDaInstancia } from '@/i18n/servidor';
import { textoDaSkill } from '@/lib/skill';
import { urlPublica } from '@/lib/url';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const lang = new URL(request.url).searchParams.get('lang');
  const idioma = idiomaDoNavegador(lang) ?? idiomaDoNavegador(request.headers.get('accept-language')) ?? (await idiomaDaInstancia());
  return new Response(textoDaSkill(urlPublica(), idioma), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Language': idioma,
      'Cache-Control': 'public, max-age=300',
      Vary: 'Accept-Language',
      'Content-Disposition': 'inline; filename="SKILL.md"',
    },
  });
}
