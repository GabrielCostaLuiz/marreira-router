// Esqueleto da Segurança da conta: os dois cartões (duas etapas e chaves de acesso) com os títulos de verdade.
import { EsqueletoDeBotao, EsqueletoDeCampos, Osso, TelaCarregando } from '@/components/esqueleto';
import { CabecalhoDaPagina } from '@/components/pecas';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';

export default async function CarregandoSeguranca() {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  return (
    <TelaCarregando>
      <CabecalhoDaPagina {...cabecalhos.seguranca} />
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>Verificação em duas etapas</h2>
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
            <h2>Chaves de acesso</h2>
            <p>Biometria ou chave física (passkey): entra sem senha e sem código, e não pode ser roubada por um site falso.</p>
          </div>
        </div>
        <div className="card__body">
          <Osso largura="40%" />
          <div className="row row-wrap row-end">
            <div className="grow campo-largo">
              <EsqueletoDeCampos campos={['Nome da chave (opcional)']} />
            </div>
            <EsqueletoDeBotao largura={230} />
          </div>
        </div>
      </section>
    </TelaCarregando>
  );
}
