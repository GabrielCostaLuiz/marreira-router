'use client';
// "Economia de tokens" da instância: a base da cadeia do compressor (chave, combo e provedor podem ter a própria).
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useEnvio } from '@/components/envio';
import { PoliticaDeCompressao } from '@/components/politica-de-compressao';
import { useResultado } from '@/components/resultado';
import type { PoliticaDaInstancia } from '@/engine/esquemas';
import { useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { textosDaCompressao } from '@/i18n/compressao';
import { acaoSalvarCompressao } from './acoes';

export function EconomiaDeTokens({ inicial, podeEditar }: { inicial: PoliticaDaInstancia; podeEditar: boolean }) {
  const t = useTextos(textosDaCompressao);
  const c = useTextos(textosComuns);
  const roteador = useRouter();
  const { mostrar } = useResultado();
  const [valor, setValor] = useState(inicial);
  const [enviando, chamar] = useEnvio();

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const r = await chamar(() => acaoSalvarCompressao(valor));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? c.naoFoiPossivelSalvar, mensagem: r.mensagem });
    mostrar({ ok: true, titulo: t.cartao.salva, mensagem: t.cartao.salvaTexto(t.modo[valor.modo], t.perfil[valor.perfil], t.concisa[valor.concisa]) });
    roteador.refresh();
  }

  return (
    <form className="card" noValidate onSubmit={salvar}>
      <header className="card__head">
        <div className="card__title">
          <h2>{t.cartao.titulo}</h2>
          <p>{t.cartao.instancia}</p>
        </div>
      </header>
      <div className="card__body">
        <PoliticaDeCompressao id="ec" valor={valor} aoMudar={setValor} desabilitado={!podeEditar} />
        <p className="t-xs t-faint">{t.cartao.concisaNota}</p>
      </div>
      {podeEditar ? (
        <div className="card__foot card__foot--actions">
          <button type="submit" className="btn btn--primary" disabled={enviando}>
            {enviando ? c.salvando : t.cartao.salvar}
          </button>
        </div>
      ) : null}
    </form>
  );
}
