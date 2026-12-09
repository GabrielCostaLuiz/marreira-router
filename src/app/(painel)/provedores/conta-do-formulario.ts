// O objeto de conta nova que o diálogo de conectar manda ao servidor (`conectar.tsx`), montado à parte para poder ser testado
// contra o esquema real. É tipado como `NovaConta`: campo que o esquema passar a exigir e este objeto não tiver deixa de
// compilar. A ação do servidor recebe `unknown` (a entrada vem de fora), então sem este tipo o compilador não via nada: foi
// assim que `maxSimultaneas`, obrigatório desde 01/12/2026, ficou de fora e quebrou toda conexão por chave de API.
import type { NovaConta } from '@/server/painel/provedores';
import type { MetodoDeConexao } from '@/upstream/catalogo';

export const lista = (texto: string, separador: RegExp) =>
  texto
    .split(separador)
    .map((x) => x.trim())
    .filter(Boolean);

export function numeroOuNulo(texto: FormDataEntryValue | null): number | null {
  const t = String(texto ?? '').trim().replace(',', '.');
  return t ? Number(t) : null;
}

/**
 * `metodo` é como a conta conecta; `compativel` é o provedor próprio (OpenAI/Anthropic compatível), onde a chave é opcional.
 * O teto de simultâneas nasce em 0 (sem limite): quem quer um limite o põe em "Editar conta".
 */
export function contaDoFormulario(fd: Pick<FormData, 'get'>, metodo: MetodoDeConexao, compativel: boolean): NovaConta {
  const chave = String(fd.get('chave') ?? '').trim();
  const idDaConta = String(fd.get('idDaConta') ?? '').trim();
  return {
    alias: String(fd.get('alias') ?? '').trim(),
    rotulo: String(fd.get('rotulo') ?? '').trim(),
    etiquetas: lista(String(fd.get('etiquetas') ?? ''), /,/),
    peso: 100,
    tetoMensalUsd: numeroOuNulo(fd.get('teto')),
    maxSimultaneas: 0,
    credencial:
      metodo === 'servidor-local'
        ? { tipo: 'servidor-local', url: String(fd.get('url') ?? '').trim() }
        : metodo === 'sem-credencial' || (compativel && !chave)
          ? { tipo: 'sem-credencial' }
          : { tipo: 'chave', valor: chave, ...(idDaConta ? { idDaConta } : {}) },
  };
}
