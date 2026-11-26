'use client';
// O contrato único de desfecho de ação (modal de resultado) e os avisos leves (toast). Quem grava formulário chama
// `mostrar()`; quem só muda um estado de um toque chama `avisar()`, e só quando falha.
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Dialogo } from './dialogo';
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
};

type Aviso = { id: number; texto: string; tipo: 'go' | 'stop' | 'info'; saindo: boolean };

type Api = {
  mostrar: (r: Resultado) => void;
  avisar: (texto: string, tipo?: Aviso['tipo']) => void;
  /** Confere os obrigatórios do formulário; se faltar algo, mostra a lista e devolve false. */
  conferir: (formulario: HTMLFormElement) => boolean;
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

  const avisar = useCallback((texto: string, tipo: Aviso['tipo'] = 'go') => {
    const id = proximoAviso.current++;
    setAvisos((a) => [...a, { id, texto, tipo, saindo: false }]);
    setTimeout(() => setAvisos((a) => a.map((x) => (x.id === id ? { ...x, saindo: true } : x))), 2600);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 2800);
  }, []);

  const conferir = useCallback(
    (formulario: HTMLFormElement) => {
      const faltando = camposFaltando(formulario);
      if (!faltando.length) return true;
      mostrar({
        ok: false,
        tipo: 'caution',
        titulo: faltando.length === 1 ? 'Falta 1 campo' : `Faltam ${faltando.length} campos`,
        mensagem: 'Preencha o que está listado abaixo. Clique num item para ir até ele.',
        itens: faltando.map((f) => ({ rotulo: `${f.rotulo}: ${f.motivo}`, elemento: f.elemento })),
      });
      return false;
    },
    [mostrar],
  );

  const api = useMemo(() => ({ mostrar, avisar, conferir }), [mostrar, avisar, conferir]);
  const fechar = () => setResultado(null);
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
            </div>
            <footer className="dlg__foot">
              <button type="button" className={`btn${r.ok ? ' btn--primary' : ''}`} onClick={fechar} autoFocus>
                {r.botao ?? (r.ok ? 'Fechar' : 'Entendi')}
              </button>
            </footer>
          </>
        )}
      </Dialogo>
      <div className="toasts" role="status" aria-live="polite">
        {avisos.map((a) => (
          <div key={a.id} className={`toast toast--${a.tipo}${a.saindo ? ' is-leaving' : ''}`}>
            <Icone nome={a.tipo === 'stop' ? 'x-circle' : a.tipo === 'info' ? 'info' : 'check-circle'} />
            <span>{a.texto}</span>
          </div>
        ))}
      </div>
    </Contexto.Provider>
  );
}

export function useResultado(): Api {
  const api = useContext(Contexto);
  if (!api) throw new Error('useResultado fora do ProvedorDeResultado');
  return api;
}
