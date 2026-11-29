'use client';
// O contrato único de desfecho de ação (modal de resultado) e os avisos leves (toast). Quem grava formulário chama
// `mostrar()`; quem só muda um estado de um toque chama `avisar()`, e só quando falha.
import { createContext, useCallback, useContext, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { assinarDialogos, Dialogo, dialogoDoTopo } from './dialogo';
import { camposFaltando, irParaOCampo } from './formulario';
import { Icone } from './icone';

export type Resultado = {
  ok: boolean;
  /** `caution` = recusa leve (falta campo); o resto das recusas é `stop`. */
  tipo?: 'caution' | 'stop';
  titulo?: string;
  mensagem?: ReactNode;
  itens?: Array<{ rotulo: string; elemento?: HTMLElement }>;
  botao?: string;
  /** Conteúdo extra abaixo da mensagem (o segredo revelado uma vez, um bloco de código). */
  conteudo?: ReactNode;
  /** O botão só libera depois desta caixa marcada ("Guardei a chave num lugar seguro"). */
  exigirMarcacao?: string;
};

/** Confirmação nossa (nunca `confirm()`): diz o que vai acontecer; ação sem volta exige digitar a palavra. */
export type Confirmacao = { titulo: string; mensagem: ReactNode; rotulo?: string; perigo?: boolean; digitar?: string };

/** Ação do aviso ("Desfazer"): o aviso com ação fica mais tempo na tela e sai ao clicar. */
export type AcaoDoAviso = { rotulo: string; fazer: () => void };
type Aviso = { id: number; texto: string; tipo: 'go' | 'stop' | 'info'; saindo: boolean; acao?: AcaoDoAviso };

type Api = {
  mostrar: (r: Resultado) => void;
  avisar: (texto: string, tipo?: Aviso['tipo'], acao?: AcaoDoAviso) => void;
  /** Confere os obrigatórios do formulário; se faltar algo, mostra a lista e devolve false. */
  conferir: (formulario: HTMLFormElement) => boolean;
  confirmar: (c: Confirmacao) => Promise<boolean>;
};

const Contexto = createContext<Api | null>(null);

export function ProvedorDeResultado({ children }: { children: ReactNode }) {
  const [resultado, setResultado] = useState<Resultado | null>(null);
  // Contador de aberturas: a MESMA recusa duas vezes seguidas precisa reabrir o modal.
  const [vez, setVez] = useState(0);
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const proximoAviso = useRef(1);

  const mostrar = useCallback((r: Resultado) => {
    setResultado(r);
    setVez((v) => v + 1);
  }, []);

  const avisar = useCallback((texto: string, tipo: Aviso['tipo'] = 'go', acao?: AcaoDoAviso) => {
    const id = proximoAviso.current++;
    // Com ação, o aviso fica 6 s: dá tempo de ler e clicar em "Desfazer".
    const fica = acao ? 6000 : 2800;
    setAvisos((a) => [...a, { id, texto, tipo, saindo: false, acao }]);
    setTimeout(() => setAvisos((a) => a.map((x) => (x.id === id ? { ...x, saindo: true } : x))), fica - 200);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), fica);
  }, []);

  const conferir = useCallback(
    (formulario: HTMLFormElement) => {
      const faltando = camposFaltando(formulario);
      if (!faltando.length) return true;
      mostrar({
        ok: false,
        tipo: 'caution',
        // Só "Falta" quando tudo é campo vazio; valor fora da faixa ou do formato é "Revise".
        ...(faltando.every((f) => f.motivo === 'obrigatório')
          ? { titulo: faltando.length === 1 ? 'Falta 1 campo' : `Faltam ${faltando.length} campos`, mensagem: 'Preencha o que está listado abaixo. Clique num item para ir até ele.' }
          : { titulo: faltando.length === 1 ? 'Revise 1 campo' : `Revise ${faltando.length} campos`, mensagem: 'Corrija o que está listado abaixo. Clique num item para ir até ele.' }),
        itens: faltando.map((f) => ({ rotulo: `${f.rotulo}: ${f.motivo}`, elemento: f.elemento })),
      });
      return false;
    },
    [mostrar],
  );

  const [pergunta, setPergunta] = useState<(Confirmacao & { responder: (sim: boolean) => void }) | null>(null);
  const [vezDaPergunta, setVezDaPergunta] = useState(0);
  const [digitado, setDigitado] = useState('');
  // Quem ainda espera resposta. Uma pergunta nova com outra aberta responde "não" à anterior: sem isso a promessa dela
  // nunca resolvia, e quem a esperava (com um "carregando" ligado, por exemplo) ficava parado para sempre.
  const esperando = useRef<((sim: boolean) => void) | null>(null);
  const confirmar = useCallback(
    (c: Confirmacao) =>
      new Promise<boolean>((resolver) => {
        esperando.current?.(false);
        esperando.current = resolver;
        setDigitado('');
        setPergunta({ ...c, responder: resolver });
        setVezDaPergunta((v) => v + 1);
      }),
    [],
  );
  const responder = (sim: boolean) => {
    esperando.current = null;
    pergunta?.responder(sim);
    setPergunta(null);
  };

  const [marcado, setMarcado] = useState(false);
  const api = useMemo(() => ({ mostrar, avisar, conferir, confirmar }), [mostrar, avisar, conferir, confirmar]);

  // Com um modal aberto, os avisos moram dentro dele: no documento, ficariam atrás do fundo do modal (top layer).
  const topo = useSyncExternalStore(assinarDialogos, dialogoDoTopo, () => null);
  const regiaoDosAvisos = (
    <div className="toasts" role="status" aria-live="polite">
      {avisos.map((a) => (
        <div key={a.id} className={`toast toast--${a.tipo}${a.saindo ? ' is-leaving' : ''}`}>
          <Icone nome={a.tipo === 'stop' ? 'x-circle' : a.tipo === 'info' ? 'info' : 'check-circle'} />
          <span>{a.texto}</span>
          {a.acao ? (
            <button
              type="button"
              className="toast__acao"
              onClick={() => {
                setAvisos((lista) => lista.filter((x) => x.id !== a.id));
                a.acao!.fazer();
              }}
            >
              {a.acao.rotulo}
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
  const fechar = () => {
    setResultado(null);
    setMarcado(false);
  };
  const r = resultado;
  const icone = !r ? 'check' : r.ok ? 'check' : r.tipo === 'caution' ? 'alert' : 'x';

  return (
    <Contexto.Provider value={api}>
      {children}
      <Dialogo key={vez} aberto={!!r} aoFechar={fechar} rotuloId="dlg-resultado">
        {r && (
          <>
            <div className="dlg__result">
              <span className={`dlg__result-icon${r.ok ? '' : r.tipo === 'caution' ? ' dlg__result-icon--caution' : ' dlg__result-icon--stop'}`}>
                <Icone nome={icone} />
              </span>
              <h2 id="dlg-resultado">{r.titulo ?? (r.ok ? 'Pronto' : 'Não foi possível concluir')}</h2>
              {r.mensagem && <p>{r.mensagem}</p>}
              {r.itens?.length ? (
                <ul>
                  {r.itens.map((item, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        onClick={() => {
                          fechar();
                          if (item.elemento) setTimeout(() => irParaOCampo(item.elemento as HTMLElement), 60);
                        }}
                      >
                        <Icone nome="arrow-right" />
                        {item.rotulo}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              {r.conteudo}
              {r.exigirMarcacao && (
                <label className="check">
                  <input type="checkbox" checked={marcado} onChange={(e) => setMarcado(e.currentTarget.checked)} />
                  {r.exigirMarcacao}
                </label>
              )}
            </div>
            <footer className="dlg__foot">
              <button type="button" className={`btn${r.ok ? ' btn--primary' : ''}`} onClick={fechar} autoFocus disabled={!!r.exigirMarcacao && !marcado}>
                {r.botao ?? (r.ok ? 'Fechar' : 'Entendi')}
              </button>
            </footer>
          </>
        )}
      </Dialogo>
      <Dialogo key={`p${vezDaPergunta}`} aberto={!!pergunta} aoFechar={() => responder(false)} rotuloId="dlg-confirmar">
        {pergunta && (
          <>
            <header className="dlg__head">
              <div className="grow">
                <h2 id="dlg-confirmar">{pergunta.titulo}</h2>
                <p>{pergunta.mensagem}</p>
              </div>
            </header>
            {pergunta.digitar && (
              <div className="dlg__body">
                <div className="field">
                  <label htmlFor="cf-digitar">
                    Para confirmar, digite <code>{pergunta.digitar}</code>
                  </label>
                  <input id="cf-digitar" className="input input--mono" autoComplete="off" spellCheck={false} value={digitado} onChange={(e) => setDigitado(e.currentTarget.value)} autoFocus />
                </div>
              </div>
            )}
            <footer className="dlg__foot">
              <button type="button" className="btn" onClick={() => responder(false)} autoFocus={!pergunta.digitar}>
                Cancelar
              </button>
              <button type="button" className={`btn ${pergunta.perigo ? 'btn--danger-solid' : 'btn--primary'}`} disabled={!!pergunta.digitar && digitado.trim() !== pergunta.digitar} onClick={() => responder(true)}>
                {pergunta.rotulo ?? 'Confirmar'}
              </button>
            </footer>
          </>
        )}
      </Dialogo>
      {topo ? createPortal(regiaoDosAvisos, topo) : regiaoDosAvisos}
    </Contexto.Provider>
  );
}

export function useResultado(): Api {
  const api = useContext(Contexto);
  if (!api) throw new Error('useResultado fora do ProvedorDeResultado');
  return api;
}
