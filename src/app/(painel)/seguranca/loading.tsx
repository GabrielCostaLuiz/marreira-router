// Esqueleto da Segurança da conta: os dois cartões (duas etapas e chaves de acesso) com os títulos de verdade.
import { EsqueletoDeBotao, EsqueletoDeCampos, Osso, TelaCarregando } from '@/components/esqueleto';
import { CabecalhoDaPagina } from '@/components/pecas';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDaSeguranca } from '@/i18n/seguranca';
import { textosDe } from '@/i18n/servidor';

export default async function CarregandoSeguranca() {
  const [cabecalhos, t] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDaSeguranca)]);
  return (
    <TelaCarregando>
      <CabecalhoDaPagina {...cabecalhos.seguranca} />
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>{t.duasEtapas.titulo}</h2>
            <p>
              <Osso largura="min(60ch, 90%)" />
            </p>
          </div>
        </div>
        <div className="card__body">
          <Osso largura="12ch" />
          <div className="row row-wrap">
            <EsqueletoDeBotao largura={250} />
            <EsqueletoDeBotao largura={100} />
          </div>
        </div>
      </section>
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>{t.chaves.titulo}</h2>
            <p>{t.chaves.texto}</p>
          </div>
        </div>
        <div className="card__body">
          <Osso largura="40%" />
          <div className="row row-wrap row-end">
            <div className="grow campo-largo">
              <EsqueletoDeCampos campos={[t.chaves.nomeDaChave]} />
            </div>
            <EsqueletoDeBotao largura={230} />
          </div>
        </div>
      </section>
    </TelaCarregando>
  );
}
