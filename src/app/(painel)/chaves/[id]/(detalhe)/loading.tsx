// Esqueleto do detalhe da chave: 4 leituras, alcance + últimas requisições à esquerda e limites, segurança e "Como
// usar" à direita. O nome da chave vem do banco (osso); os títulos dos cartões são os de verdade.
import { EsqueletoDeBotao, EsqueletoDeCabecalho, EsqueletoDeLeituras, EsqueletoDeLinhas, EsqueletoDeTabela, Osso, OssoDeSelo, TelaCarregando } from '@/components/esqueleto';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';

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
  const cabecalhos = await textosDe(textosDosCabecalhos);
  return (
    <TelaCarregando>
      <EsqueletoDeCabecalho
        sobretitulo={cabecalhos.chave.sobretitulo}
        descricao="osso"
        acoes={
          <>
            <EsqueletoDeBotao largura={140} />
            <EsqueletoDeBotao largura={130} />
            <EsqueletoDeBotao largura={104} />
          </>
        }
      />
      <EsqueletoDeLeituras leituras={[{ rotulo: 'Requisições · 24 h', meta: false }, { rotulo: 'Tokens · 24 h' }, { rotulo: 'Gasto no mês' }, { rotulo: 'Último uso' }]} />
      <div className="grid-main-side">
        <div className="stack-6">
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>Alcance</h2>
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
                <h2>Últimas requisições desta chave</h2>
              </div>
              <EsqueletoDeBotao pequeno largura={130} />
            </div>
            <div className="card__body card__body--flush">
              <EsqueletoDeTabela linhas={5} colunas={['Hora', 'Pedido', 'Rota', 'Status']} celula={(c) => (c === 3 ? <OssoDeSelo /> : null)} />
            </div>
          </section>
        </div>
        <aside className="stack-6">
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>Limites</h2>
              </div>
            </div>
            <div className="card__body">
              <ParesEmOsso rotulos={['Por minuto', 'Simultâneas', 'Teto diário']} />
              <span className="meter">
                <Osso largura="60%" />
                <Osso bloco altura={8} />
              </span>
            </div>
          </section>
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>Segurança</h2>
              </div>
            </div>
            <div className="card__body">
              <ParesEmOsso rotulos={['Expira', 'IPs', 'Conteúdo']} />
            </div>
          </section>
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>Como usar</h2>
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
