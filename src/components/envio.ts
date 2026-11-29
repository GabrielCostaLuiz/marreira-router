'use client';
// O jeito único de um formulário chamar uma ação do servidor. A ação devolve um `Desfecho` quando CHEGA ao servidor;
// quando não chega (a rede caiu, o proxy cortou, o painel foi atualizado com a página aberta e a ação antiga já não
// existe), a chamada REJEITA. Sem tratar isso, o `setEnviando(false)` que vinha depois do `await` nunca rodava: o botão
// ficava em "Salvando…" para sempre e nada aparecia na tela.
//
//   const [enviando, chamar] = useEnvio();
//   const r = await chamar(() => acaoSalvar(dados));
//   if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível salvar', mensagem: r.mensagem });
import { unstable_rethrow } from 'next/navigation';
import { useCallback, useState } from 'react';

export type FalhaDeEnvio = { ok: false; titulo: string; mensagem: string };

export const SEM_RESPOSTA: FalhaDeEnvio = {
  ok: false,
  titulo: 'Sem resposta do servidor',
  mensagem: 'O pedido não chegou ao servidor ou a resposta se perdeu. Confira a conexão e tente de novo. Se o painel acabou de ser atualizado, recarregue a página.',
};

/** A chamada não teve resposta? (Para quem chama algo que não devolve `ok`, como o cliente de login.) */
export const semResposta = (r: unknown): r is FalhaDeEnvio => r === SEM_RESPOSTA;

/** Roda a chamada e troca a rejeição por uma falha que a tela sabe mostrar. Para quem não tem botão a destravar. */
export async function tentar<R>(fazer: () => Promise<R>): Promise<R | FalhaDeEnvio> {
  try {
    return await fazer();
  } catch (erro) {
    // Redirecionamento e "não encontrado" do Next viajam como exceção: esses seguem o caminho deles.
    unstable_rethrow(erro);
    return SEM_RESPOSTA;
  }
}

/** `enviando` fica verdadeiro enquanto a chamada roda e SEMPRE volta a falso, com resposta, recusa ou rejeição. */
export function useEnvio(): readonly [boolean, <R>(fazer: () => Promise<R>) => Promise<R | FalhaDeEnvio>] {
  const [enviando, setEnviando] = useState(false);
  const enviar = useCallback(async <R>(fazer: () => Promise<R>): Promise<R | FalhaDeEnvio> => {
    setEnviando(true);
    try {
      return await tentar(fazer);
    } finally {
      setEnviando(false);
    }
  }, []);
  return [enviando, enviar] as const;
}
