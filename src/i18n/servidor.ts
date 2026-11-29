// O idioma do pedido, no servidor. O cookie e o cabeçalho são lidos uma vez por pedido (`cache` do React): layout,
// página e ações do mesmo pedido enxergam o mesmo idioma.
import { cookies, headers } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
import { cache } from 'react';
import { formatoDe, type Formato } from '@/lib/formato';
import { rotulosDe, type Rotulos } from '@/lib/rotulos';
import { idiomaDaInstancia } from '@/server/foto';
import { COOKIE_DO_IDIOMA, escolherIdioma, idiomaDoNavegador, idiomaValido, type Idioma, type Tabela } from './idioma';

export { idiomaDaInstancia };

/**
 * Cookie `mr-idioma` → `Accept-Language` → idioma da instância. Fora de um pedido (tarefa de fundo, script, teste) não
 * há cookie nem cabeçalho para ler: vale o da instância.
 */
export const idiomaDoPedido = cache(async (): Promise<Idioma> => {
  let cookie: string | undefined;
  let acceptLanguage: string | null = null;
  try {
    const [biscoitos, cabecalhos] = await Promise.all([cookies(), headers()]);
    cookie = biscoitos.get(COOKIE_DO_IDIOMA)?.value;
    acceptLanguage = cabecalhos.get('accept-language');
  } catch (erro) {
    // O aviso do Next de que a rota é dinâmica viaja como exceção: esse segue o caminho dele.
    unstable_rethrow(erro);
  }
  // A instância só é consultada quando nem o cookie nem o navegador decidem.
  if (idiomaValido(cookie) || idiomaDoNavegador(acceptLanguage)) return escolherIdioma({ cookie, acceptLanguage });
  return idiomaDaInstancia();
});

/** Os textos de uma área, no idioma de quem pediu. Para componente de servidor e ação. */
export async function textosDe<T>(tabela: Tabela<T>): Promise<T> {
  return tabela[await idiomaDoPedido()];
}

/** Números, dinheiro, durações e datas no idioma de quem pediu. */
export async function formatoDoPedido(): Promise<Formato> {
  return formatoDe(await idiomaDoPedido());
}

/** Estratégia, portão, estado de conta e motivo no idioma de quem pediu. */
export async function rotulosDoPedido(): Promise<Rotulos> {
  return rotulosDe(await idiomaDoPedido());
}
