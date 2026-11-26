import type { Metadata } from 'next';
import { Icone } from '@/components/icone';
import { CabecalhoDaPagina, Vazio } from '@/components/pecas';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { listarPools } from '@/server/painel/pools';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { BotaoNovoPool, CartaoDoPool } from './pools';

export const metadata: Metadata = { title: 'Pools de contas' };

export default async function Pools() {
  const usuario = await exigirPermissao('painel.ver');
  const { pools, contas } = await listarPools(agoraDaRequisicao());
  const podeEditar = pode(usuario.papel, 'roteamento.editar');

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        sobretitulo="Roteamento"
        titulo="Pools de contas"
        descricao="Um pool junta contas de um ou vários provedores sob um nome só. Combos, modelos virtuais e chaves apontam para o pool, e quem entra ou sai dele muda em um lugar."
        acoes={podeEditar && contas.length ? <BotaoNovoPool contas={contas} /> : null}
      />
      <div className="callout callout--lamp">
        <Icone nome="layers" />
        <div className="callout__body">
          <strong>Pool × combo</strong>
          <span>O pool responde “quais contas”. O combo responde “qual modelo, em que ordem, e quando desistir”. Um estágio de combo pode mirar um pool inteiro, contas escolhidas ou um provedor.</span>
        </div>
      </div>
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
