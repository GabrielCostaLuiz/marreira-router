// Os `paths` do `tsconfig.json` são a fonte única dos aliases. O Next lê o tsconfig sozinho; o Vitest não aplica
// `paths` a arquivos fora do `include` (o `vendor/9router/` é excluído do typecheck de propósito, mas o motor dele
// importa `@/lib/usageDb.js` e `open-sse/...`). Então o `vitest.config.ts` converte os mesmos `paths` em aliases aqui.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export type Alias = { find: RegExp; replacement: string };

function escapar(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

export function aliasesDoTsconfig(raiz: string): Alias[] {
  const tsconfig = JSON.parse(readFileSync(join(raiz, 'tsconfig.json'), 'utf8')) as {
    compilerOptions?: { paths?: Record<string, string[]> };
  };
  const paths = tsconfig.compilerOptions?.paths ?? {};
  const entradas = Object.entries(paths).map(([chave, destinos]) => {
    const destino = destinos[0];
    if (!destino) throw new Error(`tsconfig.json: o path "${chave}" não tem destino.`);
    const curinga = chave.indexOf('*');
    if (curinga < 0) {
      return { exato: true, prefixo: chave, alias: { find: new RegExp(`^${escapar(chave)}$`), replacement: join(raiz, destino) } };
    }
    const prefixo = chave.slice(0, curinga);
    const sufixo = chave.slice(curinga + 1);
    const base = join(raiz, destino.slice(0, destino.indexOf('*')));
    return {
      exato: false,
      prefixo,
      alias: { find: new RegExp(`^${escapar(prefixo)}(.*)${escapar(sufixo)}$`), replacement: `${base}$1` },
    };
  });
  // Mesma precedência do TypeScript: exato antes de curinga, e o prefixo mais longo vence.
  entradas.sort((a, b) => (a.exato === b.exato ? b.prefixo.length - a.prefixo.length : a.exato ? -1 : 1));
  return entradas.map((e) => e.alias);
}
