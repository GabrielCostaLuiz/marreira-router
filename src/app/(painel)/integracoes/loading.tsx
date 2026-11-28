// Esqueleto das Integrações: os cartões são os de verdade (a lista de ferramentas é fixa); só o botão espera o banco.
import { EsqueletoDeBotao, TelaCarregando } from '@/components/esqueleto';
import { CabecalhoDaPagina } from '@/components/pecas';
import { CABECALHOS } from '../cabecalhos';
import { GruposDeFerramentas, LinkDaSkill, MolduraDaFerramenta } from './moldura';

export default function CarregandoIntegracoes() {
  return (
    <TelaCarregando>
      <CabecalhoDaPagina {...CABECALHOS.integracoes} acoes={<LinkDaSkill />} />
      <GruposDeFerramentas cartao={(f) => <MolduraDaFerramenta key={f.id} ferramenta={f} acao={<EsqueletoDeBotao pequeno largura={f.tipo === 'perfil' ? 112 : 128} />} />} />
    </TelaCarregando>
  );
}
