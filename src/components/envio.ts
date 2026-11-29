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
import { idiomaDaPagina } from '@/i18n/cliente';
import { IDIOMA_PADRAO, IDIOMAS, type Idioma } from '@/i18n/idioma';
import { textosDosModais } from '@/i18n/modais';

/** Sem `codigo`: código é de recusa que veio do servidor (`Desfecho`), e aqui o servidor não respondeu. */
export type FalhaDeEnvio = { ok: false; codigo?: undefined; titulo: string; mensagem: string };

// Uma falha por idioma, sempre o MESMO objeto: `semResposta` reconhece pela identidade, não pelo texto.
const FALHAS = Object.fromEntries(IDIOMAS.map((i) => [i, { ok: false, ...textosDosModais[i].semResposta }])) as Record<Idioma, FalhaDeEnvio>;

/** A falha em pt-BR (o que `tentar` devolve fora do navegador e numa página em português). */
export const SEM_RESPOSTA: FalhaDeEnvio = FALHAS[IDIOMA_PADRAO];

/** A chamada não teve resposta? (Para quem chama algo que não devolve `ok`, como o cliente de login.) */
export const semResposta = (r: unknown): r is FalhaDeEnvio => IDIOMAS.some((i) => FALHAS[i] === r);

/** Roda a chamada e troca a rejeição por uma falha que a tela sabe mostrar. Para quem não tem botão a destravar. */
export async function tentar<R>(fazer: () => Promise<R>): Promise<R | FalhaDeEnvio> {
  try {
    return await fazer();
  } catch (erro) {
    // Redirecionamento e "não encontrado" do Next viajam como exceção: esses seguem o caminho deles.
    unstable_rethrow(erro);
    return FALHAS[idiomaDaPagina()];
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
