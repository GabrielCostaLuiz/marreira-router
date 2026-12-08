// Esqueleto do detalhe da chave: 4 leituras, alcance + últimas requisições à esquerda e limites, segurança e "Como
// usar" à direita. O nome da chave vem do banco (osso); os títulos dos cartões são os de verdade.
import { EsqueletoDeBotao, EsqueletoDeCabecalho, EsqueletoDeLeituras, EsqueletoDeLinhas, EsqueletoDeTabela, Osso, OssoDeSelo, TelaCarregando } from '@/components/esqueleto';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDasChaves } from '@/i18n/chaves';
import { textosDe } from '@/i18n/servidor';
import { EsqueletoDoCartaoDeUso } from './uso';

function ParesEmOsso({ rotulos }: { rotulos: string[] }) {
  return (
    <dl className="kv kv--compact">
      {rotulos.map((r) => (
        <div key={r} className="kv-par">
          <dt>{r}</dt>
          <dd>
            <Osso largura="70%" />
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default async function CarregandoChave() {
  const [cabecalhos, t] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDasChaves)]);
  const { leituras, alcance, recentes, limites, seguranca, comoUsar } = t.detalhe;
  return (
    <TelaCarregando>
      <EsqueletoDeCabecalho
        sobretitulo={cabecalhos.chave.sobretitulo}
        descricao={<Osso largura="52ch" />}
        acoes={
          <>
            <EsqueletoDeBotao largura={140} />
            <EsqueletoDeBotao largura={130} />
            <EsqueletoDeBotao largura={104} />
          </>
        }
      />
      <EsqueletoDeLeituras leituras={[{ rotulo: leituras.requisicoes, meta: false }, { rotulo: leituras.tokens }, { rotulo: leituras.gasto }, { rotulo: leituras.ultimoUso }]} />
      <EsqueletoDoCartaoDeUso />
      <div className="grid-main-side">
        <div className="stack-6">
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>{alcance.titulo}</h2>
                <p>
                  <Osso largura="min(40ch, 80%)" />
                </p>
              </div>
            </div>
            <div className="card__body">
              <EsqueletoDeLinhas quantidade={5} />
            </div>
          </section>
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>{recentes.titulo}</h2>
              </div>
              <EsqueletoDeBotao pequeno largura={130} />
            </div>
            <div className="card__body card__body--flush">
              <EsqueletoDeTabela linhas={5} colunas={[recentes.hora, recentes.pedido, recentes.rota, recentes.status]} celula={(c) => (c === 3 ? <OssoDeSelo /> : null)} />
            </div>
          </section>
        </div>
        <aside className="stack-6">
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>{limites.titulo}</h2>
              </div>
            </div>
            <div className="card__body">
              <ParesEmOsso rotulos={[limites.porMinuto, limites.simultaneas, limites.tetoDiario]} />
              <span className="meter">
                <Osso largura="60%" />
                <Osso bloco altura={8} />
              </span>
            </div>
          </section>
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>{seguranca.titulo}</h2>
              </div>
            </div>
            <div className="card__body">
              <ParesEmOsso rotulos={[seguranca.expira, seguranca.ips, seguranca.conteudo]} />
            </div>
          </section>
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>{comoUsar.titulo}</h2>
              </div>
            </div>
            <div className="card__body">
              <Osso bloco altura={95} />
              <Osso bloco altura={120} />
            </div>
          </section>
        </aside>
      </div>
    </TelaCarregando>
  );
}
