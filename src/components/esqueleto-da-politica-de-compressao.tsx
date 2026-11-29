// Esqueleto do cartão "Economia de tokens" (`politica-de-compressao.tsx`), com os rótulos de verdade, para as quatro telas.
import { textosDaCompressao } from '@/i18n/compressao';
import { rico } from '@/i18n/rico';
import { textosDe } from '@/i18n/servidor';
import { EsqueletoDeBotao, EsqueletoDeCampos } from './esqueleto';

export async function EsqueletoDaPoliticaDeCompressao({ nivel }: { nivel: 'instancia' | 'chave' | 'combo' | 'provedor' }) {
  const t = await textosDe(textosDaCompressao);
  return (
    <section className="card">
      <div className="card__head">
        <div className="card__title">
          <h2>{t.cartao.titulo}</h2>
          <p>{t.cartao[nivel]}</p>
        </div>
      </div>
      <div className="card__body">
        <div className="form">
          <EsqueletoDeCampos campos={[t.campos.modo, t.campos.perfil, t.campos.concisa].map((rotulo) => ({ rotulo, dica: nivel === 'combo' || nivel === 'provedor' ? 2 : 1 }))} />
          <p className="t-xs t-faint">{rico(t.cartao.nota)}</p>
        </div>
        {nivel === 'instancia' ? <p className="t-xs t-faint">{t.cartao.concisaNota}</p> : null}
      </div>
      {nivel === 'instancia' ? (
        <div className="card__foot card__foot--actions">
          <EsqueletoDeBotao largura={136} />
        </div>
      ) : null}
    </section>
  );
}
