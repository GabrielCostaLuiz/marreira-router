// O jeito único de uma ação do painel (server action) rodar: confere sessão e permissão NO SERVIDOR (o botão escondido
// não protege nada), dá à ação quem fez e de onde, e transforma qualquer saída num `Desfecho` que a tela mostra no
// modal. Recusa prevista (dado inválido, item que não existe) volta com o motivo, no idioma de quem pediu; erro
// inesperado vai ao log e volta com uma mensagem genérica, sem vazar detalhe interno.
import { headers } from 'next/headers';
import { ZodError } from 'zod';
import { recusas as recusasEmPortugues, type TextosDasRecusas } from '@/i18n/pt/recusas';
import { textosDasRecusas } from '@/i18n/recusas';
import { textosDe } from '@/i18n/servidor';
import { logDaArea } from '@/lib/log';
import { pode, type Permissao } from '@/server/auth/papeis';
import { sessaoAtual, type UsuarioDoPainel } from '@/server/auth/sessao';
import { ipDoCliente, saltosDeProxy } from '@/server/proxy/pedido-http';
import { recusaDoBanco } from './erro-do-banco';

const log = logDaArea('painel');

/** O código de uma recusa: a chave dela em `src/i18n/pt/recusas.ts`. */
export type CodigoDeRecusa = keyof TextosDasRecusas;
/** O que a mensagem de uma recusa precisa receber (o parâmetro da função do dicionário); `undefined` quando é texto fixo. */
export type ParametrosDaRecusa<K extends CodigoDeRecusa> = TextosDasRecusas[K]['mensagem'] extends (p: infer P) => string ? P : undefined;

/** `codigo` vem nas recusas que já saíram do texto solto: é por ele, nunca pelo título, que a tela decide o que fazer. */
export type Desfecho<T = undefined> = { ok: true; dados: T } | { ok: false; codigo?: CodigoDeRecusa; titulo?: string; mensagem: string };

/** O título e a mensagem de uma recusa num idioma. */
export function textoDaRecusa<K extends CodigoDeRecusa>(textos: TextosDasRecusas, codigo: K, parametros: ParametrosDaRecusa<K>): { titulo?: string; mensagem: string } {
  const entrada = textos[codigo] as { titulo?: string; mensagem: string | ((p: ParametrosDaRecusa<K>) => string) };
  return { titulo: entrada.titulo, mensagem: typeof entrada.mensagem === 'function' ? entrada.mensagem(parametros) : entrada.mensagem };
}

/**
 * Recusa prevista. Leva o CÓDIGO e os dados que a mensagem precisa (`new Recusa('poolEmUso', { combos, … })`); o texto
 * é montado no idioma de quem pediu, pelo `executar`. A `message` do erro fica em português: é o que vai ao log e o
 * que os testes conferem.
 */
export class Recusa<K extends CodigoDeRecusa = CodigoDeRecusa> extends Error {
  readonly codigo: K | null;
  readonly parametros: ParametrosDaRecusa<K> | undefined;
  readonly titulo: string | undefined;

  constructor(codigo: K, ...parametros: ParametrosDaRecusa<K> extends undefined ? [] : [parametros: ParametrosDaRecusa<K>]);
  /** @deprecated Texto solto, só em pt-BR: troque por um código de `src/i18n/pt/recusas.ts`. Some quando o último sair. */
  constructor(mensagem: string, titulo?: string);
  constructor(primeiro: string, segundo?: unknown) {
    const codigo = Object.hasOwn(recusasEmPortugues, primeiro) ? (primeiro as K) : null;
    const texto = codigo ? textoDaRecusa(recusasEmPortugues, codigo, segundo as ParametrosDaRecusa<K>) : { mensagem: primeiro, titulo: segundo as string | undefined };
    super(texto.mensagem);
    this.codigo = codigo;
    this.parametros = codigo ? (segundo as ParametrosDaRecusa<K>) : undefined;
    this.titulo = texto.titulo;
  }
}

export type Ator = UsuarioDoPainel & { ip: string | null };

export async function executar<T>(permissao: Permissao, fazer: (ator: Ator) => Promise<T>): Promise<Desfecho<T>> {
  const textos = await textosDe(textosDasRecusas);
  const recusar = <K extends CodigoDeRecusa>(codigo: K, ...parametros: ParametrosDaRecusa<K> extends undefined ? [] : [ParametrosDaRecusa<K>]) => ({ ok: false as const, codigo, ...textoDaRecusa(textos, codigo, parametros[0] as ParametrosDaRecusa<K>) });

  const usuario = await sessaoAtual();
  if (!usuario) return recusar('sessaoEncerrada');
  if (!pode(usuario.papel, permissao)) return recusar('semPermissao');
  try {
    const ip = ipDoCliente(await headers(), saltosDeProxy());
    return { ok: true, dados: await fazer({ ...usuario, ip }) };
  } catch (erro) {
    if (erro instanceof Recusa) {
      // Recusa ainda em texto solto (pt-BR): volta como veio, sem código.
      if (!erro.codigo) return { ok: false, titulo: erro.titulo, mensagem: erro.message };
      return { ok: false, codigo: erro.codigo, ...textoDaRecusa(textos, erro.codigo, erro.parametros as ParametrosDaRecusa<CodigoDeRecusa>) };
    }
    if (erro instanceof ZodError) {
      const problema = erro.issues[0];
      const onde = problema?.path.length ? `${problema.path.join('.')}: ` : '';
      return recusar('dadosInvalidos', { problema: problema ? `${onde}${problema.message}` : null });
    }
    const doBanco = recusaDoBanco(erro);
    if (doBanco) {
      log.warn({ permissao, codigo: doBanco.codigo, erro: (erro as Error).message }, 'ação do painel recusada por uma restrição do banco');
      return { ok: false, codigo: doBanco.recusa, ...textoDaRecusa(textos, doBanco.recusa, undefined) };
    }
    log.error({ permissao, erro: (erro as Error).message, pilha: (erro as Error).stack }, 'ação do painel falhou');
    return recusar('falhaInterna');
  }
}
