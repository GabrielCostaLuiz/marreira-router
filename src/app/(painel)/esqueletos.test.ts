// Guard dos esqueletos do painel. Duas regras, as duas medidas no navegador:
// 1. Toda tela tem `loading.tsx` na MESMA pasta. Sem ele, o Next não pré-carrega a página dinâmica e o clique fica
//    parado esperando o servidor, sem nada na tela (o "painel travado").
// 2. Um `loading.tsx` só embrulha a SUA página: nenhuma outra página mora abaixo dele. O loading de uma pasta vale para
//    as subpastas, e uma navegação que ainda não terminou de pré-carregar mostrava o esqueleto errado (a Visão geral
//    no lugar da Saúde; o detalhe da chave no lugar de "Editar escopo"). Página com subpáginas vai para um grupo de rota
//    (`(lista)`, `(detalhe)`, `(inicio)`), que não muda a URL.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = join(process.cwd(), 'src', 'app', '(painel)');

/** Página que fica SEM esqueleto, com o motivo. Dispensa que já não acontece reprova. */
const SEM_ESQUELETO: Record<string, string> = {
  '[...tela]': 'só responde 404: ninguém chega por link (não há o que pré-carregar), e sem o esqueleto a resposta sai com o status 404',
};

function pastas(pasta: string): string[] {
  const filhas = readdirSync(pasta)
    .map((nome) => join(pasta, nome))
    .filter((caminho) => statSync(caminho).isDirectory());
  return [pasta, ...filhas.flatMap(pastas)];
}

const nome = (p: string) => relative(RAIZ, p) || '(painel)';

describe('esqueletos do painel', () => {
  const todas = pastas(RAIZ);

  it('toda tela tem loading.tsx ao lado do page.tsx', () => {
    const comPagina = todas.filter((p) => existsSync(join(p, 'page.tsx')));
    expect(comPagina.length).toBeGreaterThan(15);
    const semEsqueleto = comPagina.filter((p) => !existsSync(join(p, 'loading.tsx'))).map(nome);
    expect(semEsqueleto.filter((p) => !(p in SEM_ESQUELETO))).toEqual([]);
    expect(Object.keys(SEM_ESQUELETO).filter((p) => !semEsqueleto.includes(p))).toEqual([]);
  });

  it('nenhum loading.tsx embrulha outra página (subpágina vai para um grupo de rota)', () => {
    const invasoras = todas
      .filter((p) => existsSync(join(p, 'loading.tsx')))
      .flatMap((p) => pastas(p).filter((sub) => sub !== p && existsSync(join(sub, 'page.tsx'))).map((sub) => `${nome(p)} embrulha ${nome(sub)}`));
    expect(invasoras).toEqual([]);
  });
});
