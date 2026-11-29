import { CabecalhoDaPagina, Vazio } from '@/components/pecas';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { listarPools } from '@/server/painel/pools';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDosPools } from '@/i18n/pools';
import { textosDe } from '@/i18n/servidor';
import { BotaoNovoPool, CartaoDoPool } from './pools';
import { ExplicacaoDoPool } from './explicacao';
import { tituloDaTela } from '../titulo';

export const generateMetadata = tituloDaTela('pools');

export default async function Pools() {
  const [cabecalhos, t] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDosPools)]);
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
              titulo={t.vazio.titulo}
              texto={contas.length ? t.vazio.comContas : t.vazio.semContas}
            />
          </div>
        </section>
      )}
    </div>
  );
}
