import type { Metadata } from 'next';
import Link from 'next/link';
import { Icone } from '@/components/icone';
import { CabecalhoDaPagina } from '@/components/pecas';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { listarRegras } from '@/server/painel/regras';
import { CABECALHOS } from '../cabecalhos';
import { BotaoNovaRegra, FilaDeRegras } from './regras';

export const metadata: Metadata = { title: 'Regras' };

export default async function Regras() {
  const usuario = await exigirPermissao('painel.ver');
  const { regras, opcoes } = await listarRegras(agoraDaRequisicao());
  const podeEditar = pode(usuario.papel, 'roteamento.editar');

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        {...CABECALHOS.regras}
        acoes={
          <>
            <Link className="btn" href="/simulador">
              <Icone nome="flask" />
              Testar no simulador
            </Link>
            {podeEditar ? <BotaoNovaRegra opcoes={opcoes} /> : null}
          </>
        }
      />
      <FilaDeRegras regras={regras} opcoes={opcoes} podeEditar={podeEditar} />
    </div>
  );
}
