// /skill — a skill que ensina agentes de IA (Claude Code, Codex e outros) a usar este roteador: como instalar e o texto
// inteiro, o mesmo do /skill.md (fonte única: `src/lib/skill.ts`). Pública: só leva o endereço público da instância.
import type { Metadata } from 'next';
import { BlocoDeCodigo, CopiaEmLinha } from '@/components/copiar';
import { textosPublicos } from '@/i18n/publico';
import { idiomaDoPedido, textosDe } from '@/i18n/servidor';
import { ARQUIVO_DA_SKILL, instalacaoDaSkill, textoDaSkill } from '@/lib/skill';
import { linkPublico, urlPublica } from '@/lib/url';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await textosDe(textosPublicos)).skill.titulo };
}

export default async function PaginaDaSkill() {
  const [idioma, textos] = await Promise.all([idiomaDoPedido(), textosDe(textosPublicos)]);
  const t = textos.skill;
  const texto = textoDaSkill(urlPublica(), idioma);
  // O endereço leva o idioma de quem está olhando: é esse texto que o comando abaixo baixa.
  const md = linkPublico(`/skill.md?lang=${idioma}`);
  return (
    <div className="stack-6">
      <div className="page-head">
        <h1>{t.titulo}</h1>
        <p>{t.texto}</p>
      </div>

      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>{t.instalar}</h2>
            <p>{t.instalarTexto}</p>
          </div>
        </div>
        <div className="card__body stack-4">
          {instalacaoDaSkill(md).map((c) => (
            <BlocoDeCodigo key={c.titulo} titulo={c.titulo} terminal codigo={c.codigo} />
          ))}
          <p className="t-sm t-faint">{t.outrosAgentes}</p>
          <CopiaEmLinha texto={md} rotulo={t.copiarEndereco} />
        </div>
      </section>

      <BlocoDeCodigo titulo={ARQUIVO_DA_SKILL} codigo={texto} />
    </div>
  );
}
