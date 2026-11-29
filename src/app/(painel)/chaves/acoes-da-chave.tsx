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
import { useTextos } from '@/i18n/cliente';
import { textosDasChaves } from '@/i18n/chaves';
import { textosComuns } from '@/i18n/comum';
import { acaoRevogarChave, acaoRotacionarChave } from './acoes';

export type ChaveParaAcoes = { id: string; nome: string; ultimos4: string; status: string };

/** Por quanto tempo o valor atual continua valendo depois da rotação (o texto de cada janela mora no dicionário). */
const JANELAS = [
  { horas: 0, id: 'encerrarJa' },
  { horas: 1, id: 'umaHora' },
  { horas: 24, id: 'umDia' },
  { horas: 168, id: 'umaSemana' },
] as const;

/** Mostra o valor da chave uma única vez, com o jeito de usar, e só fecha depois de "Guardei". */
export function useRevelarSegredo(enderecoDaApi: string) {
  const t = useTextos(textosDasChaves).chave.revelar;
  const { mostrar } = useResultado();
  return (valor: string, titulo: string, antes = '') =>
    mostrar({
      ok: true,
      titulo,
      mensagem: t.mensagem(antes),
      conteudo: (
        <>
          <div className="secret-box">
            <CopiaEmLinha texto={valor} rotulo={t.copiarChave} />
          </div>
          <BlocoDeCodigo titulo={t.variaveis} terminal codigo={`export OPENAI_BASE_URL="${enderecoDaApi}"\nexport OPENAI_API_KEY="${valor}"`} />
        </>
      ),
      exigirMarcacao: t.guardei,
      botao: t.concluir,
    });
}

function DialogoDeRotacao({ chave, aberto, aoFechar, enderecoDaApi }: { chave: ChaveParaAcoes; aberto: boolean; aoFechar: () => void; enderecoDaApi: string }) {
  const t = useTextos(textosDasChaves).chave.rotacao;
  const c = useTextos(textosComuns);
  const roteador = useRouter();
  const { mostrar } = useResultado();
  const revelar = useRevelarSegredo(enderecoDaApi);
  const [horas, setHoras] = useState(24);
  const [enviando, chamar] = useEnvio();

  async function gerar() {
    const r = await chamar(async () => await acaoRotacionarChave(chave.id, horas));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.naoFoiPossivel, mensagem: r.mensagem });
    aoFechar();
    const quando = r.dados.anteriorAte;
    revelar(r.dados.valor, t.rotacionada, quando ? t.anteriorParaEm(quando) : t.anteriorJaParou);
    roteador.refresh();
  }

  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} rotuloId="dlg-rotacao">
      <header className="dlg__head">
        <div className="grow">
          <h2 id="dlg-rotacao">{t.titulo(chave.nome)}</h2>
          <p>{t.texto}</p>
        </div>
        <button type="button" className="btn btn--ghost btn--icon" aria-label={c.fechar} onClick={aoFechar}>
          <Icone nome="x" />
        </button>
      </header>
      <div className="dlg__body">
        <div className="stack-4">
          <fieldset className="field">
            <legend className="field__label">{t.janela}</legend>
            <div className="seg" role="radiogroup">
              {JANELAS.map((j) => (
                <label key={j.horas}>
                  <input type="radio" name="janela" value={j.horas} checked={horas === j.horas} onChange={() => setHoras(j.horas)} />
                  {t.janelas[j.id]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="callout">
            <Icone nome="info" />
            <div className="callout__body">
              <span>{t.aviso}</span>
            </div>
          </div>
        </div>
      </div>
      <footer className="dlg__foot">
        <button type="button" className="btn" onClick={aoFechar}>
          {c.cancelar}
        </button>
        <button type="button" className="btn btn--primary" onClick={gerar} disabled={enviando}>
          <Icone nome="refresh" />
          {enviando ? t.gerando : t.gerar}
        </button>
      </footer>
    </Dialogo>
  );
}

function useRevogar(chave: ChaveParaAcoes, depois?: () => void) {
  const t = useTextos(textosDasChaves).chave.revogacao;
  const roteador = useRouter();
  const { mostrar, confirmar } = useResultado();
  return async () => {
    const sim = await confirmar({
      titulo: t.pergunta(chave.nome),
      mensagem: t.consequencia,
      rotulo: t.botao,
      perigo: true,
      digitar: chave.ultimos4,
    });
    if (!sim) return;
    const r = await tentar(() => acaoRevogarChave(chave.id));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.naoFoiPossivel, mensagem: r.mensagem });
    mostrar({ ok: true, titulo: t.revogada, mensagem: t.resumo(chave.nome) });
    depois?.();
    roteador.refresh();
  };
}

export function MenuDaChave({ chave, enderecoDaApi, podeGerenciar }: { chave: ChaveParaAcoes; enderecoDaApi: string; podeGerenciar: boolean }) {
  const t = useTextos(textosDasChaves).chave;
  const [rotacao, setRotacao] = useState(false);
  const revogar = useRevogar(chave);
  const ativa = chave.status === 'active';
  return (
    <>
      <MenuDeAcoes
        rotulo={t.acoes(chave.nome)}
        itens={[
          { rotulo: t.verDetalhes, icone: 'eye', href: `/chaves/${chave.id}` },
          ...(ativa && podeGerenciar
            ? ([
                { rotulo: t.editarEscopo, icone: 'pencil', href: `/chaves/${chave.id}/editar` },
                { rotulo: t.rotacionar, icone: 'refresh', aoEscolher: () => setRotacao(true) },
                '-',
                { rotulo: t.revogar, icone: 'ban', perigo: true, aoEscolher: revogar },
              ] as const)
            : []),
        ]}
      />
      {ativa && podeGerenciar && <DialogoDeRotacao chave={chave} aberto={rotacao} aoFechar={() => setRotacao(false)} enderecoDaApi={enderecoDaApi} />}
    </>
  );
}

export function BotoesDaChave({ chave, enderecoDaApi }: { chave: ChaveParaAcoes; enderecoDaApi: string }) {
  const t = useTextos(textosDasChaves).chave;
  const [rotacao, setRotacao] = useState(false);
  const revogar = useRevogar(chave);
  return (
    <>
      <Link className="btn" href={`/chaves/${chave.id}/editar`}>
        <Icone nome="pencil" />
        {t.editarEscopo}
      </Link>
      <button type="button" className="btn" onClick={() => setRotacao(true)}>
        <Icone nome="refresh" />
        {t.rotacionar}
      </button>
      <button type="button" className="btn btn--danger" onClick={revogar}>
        <Icone nome="ban" />
        {t.revogar}
      </button>
      <DialogoDeRotacao chave={chave} aberto={rotacao} aoFechar={() => setRotacao(false)} enderecoDaApi={enderecoDaApi} />
    </>
  );
}
