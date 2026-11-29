// Estado que precisa ser UM por processo.
//
// O build do Next (webpack) compila o servidor em TRÊS camadas, e cada uma recebe a própria cópia de todo módulo que
// importa: (1) páginas e rotas, inclusive o proxy `/v1`; (2) ações do servidor chamadas pelos formulários do painel;
// (3) a instrumentação, onde rodam as tarefas de fundo e o desligamento. Uma variável no topo de um módulo vira três
// variáveis. Conferido no build de 29/11/2026: `foto.ts` aparecia em três chunks, e
//   - `invalidarFoto()` chamada pela ação de salvar não alcançava a foto que o proxy e as páginas leem (a mudança só
//     valia quando o prazo de 10 s vencia);
//   - o desligamento mandava gravar a fila do registro da cópia DELE, vazia: a fila do proxy, com o último segundo de
//     requisições, se perdia a cada deploy.
// No `pnpm dev` e nos testes há uma cópia só, e por isso nada disso aparecia.
//
// Cache, fila, contador, temporizador ou "já iniciei" que o processo inteiro precisa enxergar igual mora aqui:
//
//   const estado = unicoNoProcesso('foto', () => ({ atual: null as Foto | null }));
//
// O guard `unico.test.ts` reprova variável mutável no topo de um módulo do servidor fora deste caminho.
type Guardados = Record<string, unknown>;
const global = globalThis as typeof globalThis & { __mrUnicos?: Guardados };

export function unicoNoProcesso<T>(nome: string, criar: () => T): T {
  const guardados = (global.__mrUnicos ??= {});
  if (!Object.hasOwn(guardados, nome)) guardados[nome] = criar();
  return guardados[nome] as T;
}
