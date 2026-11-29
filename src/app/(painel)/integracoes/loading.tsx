// Esqueleto das Integrações: os cartões são os de verdade (a lista de ferramentas é fixa); só o botão espera o banco.
import { EsqueletoDeBotao, TelaCarregando } from '@/components/esqueleto';
import { CabecalhoDaPagina } from '@/components/pecas';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';
import { GruposDeFerramentas, LinkDaSkill, MolduraDaFerramenta } from './moldura';

export default async function CarregandoIntegracoes() {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  return (
    <TelaCarregando>
      <CabecalhoDaPagina {...cabecalhos.integracoes} acoes={<LinkDaSkill />} />
      <GruposDeFerramentas cartao={(f) => <MolduraDaFerramenta key={f.id} ferramenta={f} acao={<EsqueletoDeBotao pequeno largura={f.tipo === 'perfil' ? 112 : 128} />} />} />
    </TelaCarregando>
  );
}
