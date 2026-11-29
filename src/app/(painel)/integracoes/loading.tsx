// Esqueleto das Integrações: os cartões são os de verdade (a lista de ferramentas é fixa); só o botão espera o banco.
import { EsqueletoDeBotao, TelaCarregando } from '@/components/esqueleto';
import { CabecalhoDaPagina } from '@/components/pecas';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDasIntegracoes } from '@/i18n/integracoes';
import { textosDe } from '@/i18n/servidor';
import { GruposDeFerramentas, LinkDaSkill, MolduraDaFerramenta } from './moldura';

export default async function CarregandoIntegracoes() {
  const [cabecalhos, t] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDasIntegracoes)]);
  return (
    <TelaCarregando>
      <CabecalhoDaPagina {...cabecalhos.integracoes} acoes={<LinkDaSkill texto={t.skill} />} />
      <GruposDeFerramentas titulos={t.grupos} cartao={(f) => <MolduraDaFerramenta key={f.id} ferramenta={f} descricao={t.moldura[f.tipo]} acao={<EsqueletoDeBotao pequeno largura={f.tipo === 'perfil' ? 112 : 128} />} />} />
    </TelaCarregando>
  );
}
