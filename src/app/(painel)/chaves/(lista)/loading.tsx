// Esqueleto da lista de chaves: 4 leituras e a tabela de 8 colunas com o rodapé do hash.
import { EsqueletoDeBotao, EsqueletoDeCabecalho, EsqueletoDeLeituras, EsqueletoDeTabela, Osso, TelaCarregando } from '@/components/esqueleto';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDasChaves } from '@/i18n/chaves';
import { textosDe } from '@/i18n/servidor';

export default async function CarregandoChaves() {
  const [cabecalhos, t] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDasChaves)]);
  const { leituras, colunas } = t.lista;
  return (
    <TelaCarregando>
      <EsqueletoDeCabecalho {...cabecalhos.chaves} acoes={<EsqueletoDeBotao largura={144} />} />
      <EsqueletoDeLeituras leituras={[
          { rotulo: leituras.ativas },
          { rotulo: leituras.comEscopo, meta: leituras.comEscopoMeta },
          { rotulo: leituras.comIp, meta: leituras.comIpMeta },
          { rotulo: leituras.expiram, meta: leituras.expiramMeta },
        ]} />
      <section className="card">
        <div className="card__body card__body--flush table-wrap">
          <EsqueletoDeTabela
            semEnvelope
            linhas={4}
            colunas={[colunas.chave, colunas.alcance, colunas.modelos, colunas.orcamento, colunas.ultimoUso, colunas.expira, colunas.estado, { rotulo: '', acoes: true }]}
            celula={(c) =>
              c === 0 || c === 4 ? (
                <span className="cell-main">
                  <Osso largura="12ch" />
                  <Osso largura="16ch" />
                </span>
              ) : c === 1 ? (
                <Osso largura={70} altura={26} redondo />
              ) : c === 3 ? (
                <span className="meter">
                  <Osso largura="60%" />
                  <Osso bloco altura={8} />
                </span>
              ) : null
            }
          />
        </div>
        <div className="card__foot">
          <Osso largura="min(70ch, 90%)" />
        </div>
      </section>
    </TelaCarregando>
  );
}
