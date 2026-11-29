// Idiomas do painel. Módulo PURO (sem Next, sem React): o motor, o servidor e o navegador importam daqui.
//
// Como um texto chega à tela:
//   1. mora em `src/i18n/pt/<área>.ts` (a fonte) e em `src/i18n/en/<área>.ts`, que é declarado com `satisfies` do tipo
//      do português: chave faltando ou sobrando no inglês não compila;
//   2. a área exporta uma `Tabela` com os dois (`src/i18n/<área>.ts`);
//   3. o componente de servidor lê com `await textosDe(tabela)`; o de cliente, com `useTextos(tabela)`.
// Um arquivo por área: a tela só carrega o texto dela.

export const IDIOMAS = ['pt-BR', 'en'] as const;
export type Idioma = (typeof IDIOMAS)[number];
export const IDIOMA_PADRAO: Idioma = 'pt-BR';

/** A escolha de quem usa ESTE navegador. Vence o `Accept-Language` e o idioma da instância. */
export const COOKIE_DO_IDIOMA = 'mr-idioma';

/** Como cada idioma se chama, escrito NELE mesmo: é assim que quem procura o seu o reconhece. */
export const NOME_DO_IDIOMA: Record<Idioma, string> = { 'pt-BR': 'Português (Brasil)', en: 'English' };

/** O `locale` do `Intl` (números, datas, moeda) de cada idioma. */
export const LOCALE: Record<Idioma, string> = { 'pt-BR': 'pt-BR', en: 'en-US' };

export const idiomaValido = (valor: unknown): valor is Idioma => typeof valor === 'string' && (IDIOMAS as readonly string[]).includes(valor);

/** O idioma nosso que atende uma etiqueta de idioma (`pt`, `pt-PT`, `en-GB`…), ou null. */
function daEtiqueta(etiqueta: string): Idioma | null {
  const base = etiqueta.trim().toLowerCase().split('-')[0];
  return base === 'pt' ? 'pt-BR' : base === 'en' ? 'en' : null;
}

/** O primeiro idioma nosso na ordem de preferência do `Accept-Language` (peso `q`; `q=0` é "não quero"). */
export function idiomaDoNavegador(acceptLanguage: string | null | undefined): Idioma | null {
  if (!acceptLanguage) return null;
  const itens = acceptLanguage.split(',').map((parte, ordem) => {
    const [etiqueta = '', ...parametros] = parte.split(';');
    const q = parametros.map((p) => p.trim()).find((p) => p.startsWith('q='));
    const peso = q ? Number(q.slice(2)) : 1;
    return { idioma: daEtiqueta(etiqueta), peso: Number.isFinite(peso) ? peso : 0, ordem };
  });
  const aceitos = itens.filter((i): i is typeof i & { idioma: Idioma } => i.idioma !== null && i.peso > 0);
  return aceitos.sort((a, b) => b.peso - a.peso || a.ordem - b.ordem)[0]?.idioma ?? null;
}

/** Quem manda, em ordem: o que a pessoa escolheu (cookie), o navegador dela, o idioma da instância. */
export function escolherIdioma(o: { cookie?: string | null; acceptLanguage?: string | null; instancia?: unknown }): Idioma {
  if (idiomaValido(o.cookie)) return o.cookie;
  return idiomaDoNavegador(o.acceptLanguage) ?? (idiomaValido(o.instancia) ? o.instancia : IDIOMA_PADRAO);
}

/** Os textos de uma área nos dois idiomas. */
export type Tabela<T> = Readonly<Record<Idioma, T>>;
