'use client';
// Ações de uma chave já criada (menu da linha e botões do detalhe): rotacionar, com a janela de troca, e revogar, com
// os 4 últimos caracteres digitados (não tem volta). O valor novo aparece UMA vez, na revelação.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BlocoDeCodigo, CopiaEmLinha } from '@/components/copiar';
import { Dialogo } from '@/components/dialogo';
import { Icone } from '@/components/icone';
import { MenuDeAcoes } from '@/components/menu-de-acoes';
import { tentar, useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { acaoRevogarChave, acaoRotacionarChave } from './acoes';

export type ChaveParaAcoes = { id: string; nome: string; ultimos4: string; status: string };

const JANELAS = [
  { horas: 0, rotulo: 'Encerrar já' },
  { horas: 1, rotulo: '1 hora' },
  { horas: 24, rotulo: '24 horas' },
  { horas: 168, rotulo: '7 dias' },
];

/** Mostra o valor da chave uma única vez, com o jeito de usar, e só fecha depois de "Guardei". */
export function useRevelarSegredo(enderecoDaApi: string) {
  const { mostrar } = useResultado();
  return (valor: string, titulo: string, antes = '') =>
    mostrar({
      ok: true,
      titulo,
      mensagem: `${antes}Copie agora. Depois de fechar, só os últimos 4 caracteres ficam visíveis.`,
      conteudo: (
        <>
          <div className="secret-box">
            <CopiaEmLinha texto={valor} rotulo="Copiar chave" />
          </div>
          <BlocoDeCodigo titulo="Variáveis de ambiente (clientes compatíveis com OpenAI)" terminal codigo={`export OPENAI_BASE_URL="${enderecoDaApi}"\nexport OPENAI_API_KEY="${valor}"`} />
        </>
      ),
      exigirMarcacao: 'Guardei a chave num lugar seguro',
      botao: 'Concluir',
    });
}

function DialogoDeRotacao({ chave, aberto, aoFechar, enderecoDaApi }: { chave: ChaveParaAcoes; aberto: boolean; aoFechar: () => void; enderecoDaApi: string }) {
  const roteador = useRouter();
  const { mostrar } = useResultado();
  const revelar = useRevelarSegredo(enderecoDaApi);
  const [horas, setHoras] = useState(24);
  const [enviando, chamar] = useEnvio();

  async function gerar() {
    const r = await chamar(async () => await acaoRotacionarChave(chave.id, horas));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível rotacionar', mensagem: r.mensagem });
    aoFechar();
    const quando = r.dados.anteriorAte ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(r.dados.anteriorAte)) : null;
    revelar(r.dados.valor, 'Chave rotacionada', quando ? `O valor anterior para de funcionar em ${quando}. ` : 'O valor anterior já parou de funcionar. ');
    roteador.refresh();
  }

  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} rotuloId="dlg-rotacao">
      <header className="dlg__head">
        <div className="grow">
          <h2 id="dlg-rotacao">Rotacionar “{chave.nome}”</h2>
          <p>Gera um valor novo com o mesmo escopo, limites e histórico. O valor atual pode continuar valendo por um tempo, para você trocar sem derrubar ninguém.</p>
        </div>
        <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={aoFechar}>
          <Icone nome="x" />
        </button>
      </header>
      <div className="dlg__body">
        <div className="stack-4">
          <fieldset className="field">
            <legend className="field__label">O valor atual continua valendo por</legend>
            <div className="seg" role="radiogroup">
              {JANELAS.map((j) => (
                <label key={j.horas}>
                  <input type="radio" name="janela" value={j.horas} checked={horas === j.horas} onChange={() => setHoras(j.horas)} />
                  {j.rotulo}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="callout">
            <Icone nome="info" />
            <div className="callout__body">
              <span>Durante a janela, o valor antigo autentica como esta mesma chave: escopo, limites e orçamento continuam um só.</span>
            </div>
          </div>
        </div>
      </div>
      <footer className="dlg__foot">
        <button type="button" className="btn" onClick={aoFechar}>
          Cancelar
        </button>
        <button type="button" className="btn btn--primary" onClick={gerar} disabled={enviando}>
          <Icone nome="refresh" />
          {enviando ? 'Gerando…' : 'Gerar valor novo'}
        </button>
      </footer>
    </Dialogo>
  );
}

function useRevogar(chave: ChaveParaAcoes, depois?: () => void) {
  const roteador = useRouter();
  const { mostrar, confirmar } = useResultado();
  return async () => {
    const sim = await confirmar({
      titulo: `Revogar “${chave.nome}”?`,
      mensagem: 'Toda requisição com esta chave passa a receber 401 na hora, inclusive com o valor anterior de uma rotação. Não dá para desfazer: para voltar, crie uma chave nova.',
      rotulo: 'Revogar chave',
      perigo: true,
      digitar: chave.ultimos4,
    });
    if (!sim) return;
    const r = await tentar(() => acaoRevogarChave(chave.id));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível revogar', mensagem: r.mensagem });
    mostrar({ ok: true, titulo: 'Chave revogada', mensagem: `“${chave.nome}” não autentica mais. Ela continua no histórico para auditoria.` });
    depois?.();
    roteador.refresh();
  };
}

export function MenuDaChave({ chave, enderecoDaApi, podeGerenciar }: { chave: ChaveParaAcoes; enderecoDaApi: string; podeGerenciar: boolean }) {
  const [rotacao, setRotacao] = useState(false);
  const revogar = useRevogar(chave);
  const ativa = chave.status === 'active';
  return (
    <>
      <MenuDeAcoes
        rotulo={`Ações da chave ${chave.nome}`}
        itens={[
          { rotulo: 'Ver detalhes', icone: 'eye', href: `/chaves/${chave.id}` },
          ...(ativa && podeGerenciar
            ? ([
                { rotulo: 'Editar escopo', icone: 'pencil', href: `/chaves/${chave.id}/editar` },
                { rotulo: 'Rotacionar', icone: 'refresh', aoEscolher: () => setRotacao(true) },
                '-',
                { rotulo: 'Revogar', icone: 'ban', perigo: true, aoEscolher: revogar },
              ] as const)
            : []),
        ]}
      />
      {ativa && podeGerenciar && <DialogoDeRotacao chave={chave} aberto={rotacao} aoFechar={() => setRotacao(false)} enderecoDaApi={enderecoDaApi} />}
    </>
  );
}

export function BotoesDaChave({ chave, enderecoDaApi }: { chave: ChaveParaAcoes; enderecoDaApi: string }) {
  const [rotacao, setRotacao] = useState(false);
  const revogar = useRevogar(chave);
  return (
    <>
      <Link className="btn" href={`/chaves/${chave.id}/editar`}>
        <Icone nome="pencil" />
        Editar escopo
      </Link>
      <button type="button" className="btn" onClick={() => setRotacao(true)}>
        <Icone nome="refresh" />
        Rotacionar
      </button>
      <button type="button" className="btn btn--danger" onClick={revogar}>
        <Icone nome="ban" />
        Revogar
      </button>
      <DialogoDeRotacao chave={chave} aberto={rotacao} aoFechar={() => setRotacao(false)} enderecoDaApi={enderecoDaApi} />
    </>
  );
}
