import Link from 'next/link';
import { Icone } from '@/components/icone';
import { CabecalhoDaPagina } from '@/components/pecas';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { listarRegras } from '@/server/painel/regras';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDasRegras } from '@/i18n/regras';
import { textosDe } from '@/i18n/servidor';
import { BotaoNovaRegra, FilaDeRegras } from './regras';
import { tituloDaTela } from '../titulo';

export const generateMetadata = tituloDaTela('rules');

export default async function Regras() {
  const [cabecalhos, t] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDasRegras)]);
  const usuario = await exigirPermissao('painel.ver');
  const { regras, opcoes } = await listarRegras(agoraDaRequisicao());
  const podeEditar = pode(usuario.papel, 'roteamento.editar');

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        {...cabecalhos.regras}
        acoes={
          <>
            <Link className="btn" href="/simulador">
              <Icone nome="flask" />
              {t.testarNoSimulador}
            </Link>
            {podeEditar ? <BotaoNovaRegra opcoes={opcoes} /> : null}
          </>
        }
      />
      <FilaDeRegras regras={regras} opcoes={opcoes} podeEditar={podeEditar} />
    </div>
  );
}
