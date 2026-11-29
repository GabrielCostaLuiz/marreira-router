// A mensagem de uma validação (Zod) no idioma de quem pediu. O esquema é escrito uma vez e o erro sai com texto pronto;
// por isso a mensagem própria de um campo nasce em português pelo `regra(...)`, que guarda de qual código ela veio, e o
// `executar` a reescreve no idioma do pedido (`textoDoProblema`). Limite sem mensagem própria (o "Too big: expected
// string to have <=60 characters" do Zod) sai do dicionário pelo código do problema.
import type { z } from 'zod';
import { textosDoDestino } from '@/i18n/destino';
import type { Idioma } from '@/i18n/idioma';
import type { ProblemaDoDestino } from '@/i18n/pt/destino';
import { validacao as emPortugues, type TextosDaValidacao } from '@/i18n/pt/validacao';
import { textosDaValidacao } from '@/i18n/validacao';

type Regras = TextosDaValidacao['regras'];
export type CodigoDeRegra = keyof Regras;
type Parametros<K extends CodigoDeRegra> = Regras[K] extends (p: infer P) => string ? P : undefined;

function texto(regras: Regras, codigo: CodigoDeRegra, parametros: unknown): string {
  const entrada = regras[codigo] as string | ((p: unknown) => string);
  return typeof entrada === 'function' ? entrada(parametros) : entrada;
}

/** De qual regra veio cada mensagem já escrita. Cresce só na carga dos módulos (um item por regra usada num esquema). */
const DE_ONDE_VEIO = new Map<string, { codigo: CodigoDeRegra; parametros: unknown }>();

/** A mensagem de uma regra, para pôr no esquema: `z.string().min(1, regra('nomeDaChave'))`. */
export function regra<K extends CodigoDeRegra>(codigo: K, ...parametros: Parametros<K> extends undefined ? [] : [Parametros<K>]): string {
  const mensagem = texto(emPortugues.regras, codigo, parametros[0]);
  DE_ONDE_VEIO.set(mensagem, { codigo, parametros: parametros[0] });
  return mensagem;
}

/** Os limites que o Zod mede em caracteres, em itens ou no próprio número. */
function limite(t: TextosDaValidacao['padrao'], origem: string, valor: number, lado: 'minimo' | 'maximo'): string {
  if (origem === 'string') return lado === 'minimo' ? t.minimoDeCaracteres(valor) : t.maximoDeCaracteres(valor);
  if (origem === 'array' || origem === 'set') return lado === 'minimo' ? t.minimoDeItens(valor) : t.maximoDeItens(valor);
  return lado === 'minimo' ? t.minimo(valor) : t.maximo(valor);
}

function mensagem(problema: z.core.$ZodIssue, textos: TextosDaValidacao, idioma: Idioma): string {
  const propria = DE_ONDE_VEIO.get(problema.message);
  if (propria) return texto(textos.regras, propria.codigo, propria.parametros);
  const t = textos.padrao;
  switch (problema.code) {
    case 'invalid_type':
      // O `input` não vem no problema publicado: quem faltou chega como "received undefined" na mensagem do Zod.
      return problema.expected === 'int' ? t.numeroInteiro : /received (undefined|null)\b/.test(problema.message) ? t.obrigatorio : t.valorInvalido;
    case 'too_small':
      return limite(t, problema.origin, Number(problema.minimum), 'minimo');
    case 'too_big':
      return limite(t, problema.origin, Number(problema.maximum), 'maximo');
    case 'invalid_format':
      return t.formatoInvalido;
    case 'invalid_value':
      return t.opcaoDesconhecida;
    case 'invalid_union':
    case 'invalid_key':
    case 'invalid_element':
    case 'not_multiple_of':
      return t.valorInvalido;
    case 'unrecognized_keys':
      return t.campoQueNaoExiste(problema.keys.join(', '));
    case 'custom': {
      // Endereço recusado: o esquema manda o problema por código, junto com a frase em português.
      const destino = problema.params?.destino as ProblemaDoDestino | undefined;
      return destino ? textosDoDestino[idioma][destino.codigo](destino.host) : problema.message;
    }
  }
}

/** "estágio 2 › modelo": o caminho do campo como a pessoa o conhece (posição a partir de 1). */
function campo(caminho: readonly PropertyKey[], textos: TextosDaValidacao): string {
  const nomes = textos.campos as Record<string, string>;
  return caminho
    .map((parte) => (typeof parte === 'number' ? String(parte + 1) : Object.hasOwn(nomes, String(parte)) ? (nomes[String(parte)] as string) : String(parte)))
    .join(' › ')
    .replace(/ › (\d+)/g, ' $1');
}

/** O problema de validação como frase, no idioma pedido: o campo (quando há) e o que há com ele. */
export function textoDoProblema(problema: z.core.$ZodIssue, idioma: Idioma): string {
  const textos = textosDaValidacao[idioma];
  const onde = problema.path.length ? `${campo(problema.path, textos)}: ` : '';
  return `${onde}${mensagem(problema, textos, idioma)}`;
}
