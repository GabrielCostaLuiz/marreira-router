import { CabecalhoDaPagina, Vazio } from '@/components/pecas';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { listarPools } from '@/server/painel/pools';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';
import { BotaoNovoPool, CartaoDoPool } from './pools';
import { ExplicacaoDoPool } from './explicacao';
import { tituloDaTela } from '../titulo';

export const generateMetadata = tituloDaTela('pools');

export default async function Pools() {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  const usuario = await exigirPermissao('painel.ver');
  const { pools, contas } = await listarPools(agoraDaRequisicao());
  const podeEditar = pode(usuario.papel, 'roteamento.editar');

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        {...cabecalhos.pools}
        acoes={podeEditar && contas.length ? <BotaoNovoPool contas={contas} /> : null}
      />
      <ExplicacaoDoPool />
      {pools.length ? (
        <div className="grid-2">
          {pools.map((p) => (
            <CartaoDoPool key={p.id} pool={p} contas={contas} podeEditar={podeEditar} />
          ))}
        </div>
      ) : (
        <section className="card">
          <div className="card__body">
            <Vazio
              icone="layers"
              titulo="Nenhum pool ainda"
              texto={contas.length ? 'Junte contas que dividem o trabalho (por exemplo, as assinaturas do time) e use o pool como alvo de um combo.' : 'Conecte um provedor primeiro: um pool é feito de contas.'}
            />
          </div>
        </section>
      )}
    </div>
  );
}
