---
paths:
  - "src/i18n/**"
  - "src/lib/formato.ts"
  - "src/lib/rotulos.ts"
  - "src/components/troca-de-idioma.tsx"
  - "src/server/auditoria.ts"
  - "src/server/painel/{acao,validacao}.ts"
  - "src/app/layout.tsx"
---

# Idiomas (`src/i18n/`)

O painel sai em **pt-BR e inglês**. Dicionário TypeScript próprio, sem biblioteca: o motor de roteamento também escreve
texto e é puro, uma biblioteca de i18n do Next não entra lá.

| Arquivo | O que é |
|---|---|
| `idioma.ts` | **puro**: `IDIOMAS`, `Idioma`, `IDIOMA_PADRAO`, cookie `mr-idioma`, `idiomaDoNavegador` (lê o `Accept-Language` com peso `q`), `escolherIdioma`, `Tabela<T>` |
| `pt/<área>.ts` | **a fonte** dos textos da área. Exporta o objeto e o tipo dele (`TextosDaCasca`) |
| `en/<área>.ts` | o mesmo objeto em inglês, declarado com `satisfies` do tipo do português: chave faltando ou sobrando não compila |
| `<área>.ts` | a tabela `{ 'pt-BR': pt, en }` que os componentes importam (`textosDaCasca`) |
| `servidor.ts` | `idiomaDoPedido()` (uma leitura por pedido), `textosDe(tabela)`, `formatoDoPedido()`, `rotulosDoPedido()`, `idiomaDaInstancia()` |
| `cliente.tsx` | `ProvedorDeIdioma` (posto pelo layout da raiz), `useIdioma()`, `useTextos(tabela)`, `useFormato()`, `useRotulos()`, `useTrocarIdioma()`, `idiomaDaPagina()` |
| `rico.tsx` | `rico(texto)`: `` `trecho` `` vira `<code>` e `**trecho**` vira `<strong>` (o dicionário guarda só texto) |
| `texto-solto.test.ts` | guard do texto fora do dicionário nos componentes (`.tsx`) |
| `texto-no-servidor.test.ts` | o mesmo para o motor, o proxy, o servidor e os adaptadores (`.ts`): literal com acento reprova, fora log e `new Error` |
| `dicionario.test.ts` | guard de pureza: só `servidor.ts`, `cliente.tsx` e `rico.tsx` tocam em framework |

**Áreas.** Uma por tela (o nome da pasta: `pools`, `combos`, `chaves`, `provedores` + `contas`/`vozes`/`buscador`,
`regras`, `modelos`, `configuracoes`, `seguranca`, `requisicoes`, `saude`, `simulador`, `inicio`, `integracoes`,
`endpoint`, `publico`, `login`) e as transversais:

| Área | O que guarda | Em que idioma sai |
|---|---|---|
| `casca`, `cabecalhos`, `geral`, `comum`, `modais`, `seletor`, `pecas` | navegação, cabeçalho das telas, o que se repete, modais, dropdown, componentes compartilhados | de quem olha |
| `formato`, `rotulos`, `papeis`, `regras-texto`, `auditoria` | palavras dos números e datas; estratégia, estado, motivo; papel; condição de regra; nome da ação auditada | de quem olha |
| `recusas`, `validacao`, `destino` | recusa do servidor, mensagem do Zod, endereço recusado (tudo por código) | de quem pediu |
| `painel` | o que o servidor do painel monta para a tela (avisos da Visão geral, exemplos, importação) | de quem olha |
| `api`, `skill`, `perfis` | o que o roteador diz de si para fora (`/skill.md`, Endpoint, Integrações) | `?lang=` → navegador → instância |
| `motor` | rastro, motivo de exclusão, recusa do plano, último erro da conta | **instância** (Simulador: de quem olha) |
| `proxy` | passos da execução, mensagem dos erros de `/v1` (o `error.code` não muda) | **instância** |
| `compressao` | modo, perfil, etapa e nível do compressor; os passos dele no rastro | telas: de quem olha; rastro: **instância** |
| `upstream` | falha que não veio do provedor, aviso e pendência do catálogo, serviço de mídia | de quem chama |
| `detalhes` | o detalhe gravado na auditoria | **instância** |

## Como um texto chega à tela

```ts
// servidor (página, layout, loading.tsx, ação)
const t = await textosDe(textosDaCasca);
// cliente
const t = useTextos(textosDaCasca);
```

- Texto com variável, plural ou ordem que muda entre idiomas é **função** no dicionário (`falta: (n) => …`), nunca
  concatenação na tela.
- **Tela traduzida de referência: Pools** (`src/app/(painel)/pools/` + `src/i18n/pt/pools.ts`). Um arquivo de
  dicionário por tela, com blocos pelo pedaço da tela (`cartao`, `dialogo`, `gravacao`, `exclusao`).
- Botão e campo de sempre vêm de `comum` (`c.fechar`, `c.cancelar`, `c.salvando`, `c.nome`); o que só existe numa tela
  mora no dicionário dela, mesmo que a palavra pareça genérica.
- Número com a palavra dele: `plural(n, ...c.plural.conta)` (`"3 contas"` / `"3 accounts"`), com o `plural` do
  `useFormato()`. Frase que leva esse pedaço recebe o texto já contado (`resumo(nome, contas)`).
- Separador (` · `, `: `) e pontuação ficam na tela; palavra, nunca.
- Número, dinheiro, duração e data: `formatoDoPedido()` / `useFormato()` (`src/lib/formato.ts`). Rótulo de estratégia,
  portão, estado, circuito e janela de cota: `rotulosDoPedido()` / `useRotulos()` (`src/lib/rotulos.ts`).
- Peça que escreve palavra e serve a servidor e cliente é componente de cliente em `src/components/pecas-com-texto.tsx`,
  reexportado por `pecas.tsx`.
- Título da aba: `export const generateMetadata = tituloDaTela('pools')` ou `tituloDoCabecalho('novaChave')`
  (`src/app/(painel)/titulo.ts`). `metadata` com texto fixo não muda de idioma.
- Código que roda em evento e não tem hook (`tentar`, em `envio.ts`): `idiomaDaPagina()`, que lê o `<html lang>`.

## Decidido

- **Quem escolhe o idioma, em ordem:** cookie `mr-idioma` (o que a pessoa escolheu neste navegador) → `Accept-Language`
  → idioma da instância (`Settings.prefs.idioma`, em Configurações → Geral; nasce com o de quem fez o primeiro acesso, e o fuso também).
  Fora de um pedido (tarefa, script, teste) vale o da instância.
- **Decidido no servidor, como o tema:** o layout da raiz escreve `<html lang>` e entrega o idioma ao
  `ProvedorDeIdioma`. A primeira pintura já sai certa, sem script antes dela.
- **Trocar** = gravar o cookie + `router.refresh()` (`useTrocarIdioma`): a tela muda sem recarregar e sem perder o que
  foi digitado. Onde: menu da conta e paleta (Ctrl+K) no painel; rodapé das telas de entrada (`TrocaDeIdioma`). Cada
  idioma aparece com o próprio nome e o `lang` dele.
- **`loading.tsx` é `async`** e lê o dicionário como a página: o esqueleto pré-carregado já vem no idioma (conferido
  no payload do pré-carregamento).
- **Recusa do servidor leva código, não texto** (`DadoRecusado`, no login): a ação monta a mensagem com
  `textosDe(...)`; o `message` do erro fica em pt-BR, para o log e para script.
- **No painel é a `Recusa`** (`src/server/painel/acao.ts`): `new Recusa('<código>', { …dados })`, com o título e a
  mensagem em `src/i18n/pt/recusas.ts` (mensagem com dado é função dos parâmetros; o tipo cobra o parâmetro certo). O
  `executar` monta o texto no idioma do pedido e devolve o `codigo` no `Desfecho`. O servidor entrega DADO (nomes,
  números); a palavra que o acompanha ("combo", "chave") é escrita no dicionário. A tela decide por `r.codigo`, nunca por
  `r.titulo`. Guard: `acao.test.ts` (toda recusa lançada é código do dicionário; todo código é usado).
- **Validação (Zod):** a mensagem própria é `regra('<código>', { …dados })` (`src/server/painel/validacao.ts`); o
  `executar` a reescreve no idioma do pedido pelo `textoDoProblema`, que também traduz o limite sem mensagem própria e o
  caminho do campo. Nunca `z.config` global (valeria para o processo inteiro).
- **Auditoria:** `auditar({ detalhe: (t) => t.chave.alcance(3) })`. Nome ou id que não muda de idioma vai como texto.
- **O motor lê o idioma da foto** (`foto.padroes.idioma`, ao lado do fuso): continua puro, e quem quer outro idioma troca
  o campo (`simularRota`).
- **Nada se decide comparando texto:** a conta fora do escopo leva `foraDoEscopo`, o passo de uma regra leva `regraId`, a
  economia leva `fonte`, o catálogo leva o código do aviso e da pendência.
- **Dado gravado em português fica em português** (rótulo da janela de cota, identificação "chave …1234", etiqueta
  `importada`, sufixo `-copia`): é chave ou seletor. A tela traduz ao mostrar (`janelaDeCota`, `identificacao`).
- **`global-error.tsx` fica fora do provedor** (substitui o layout da raiz): lê o idioma direto do navegador
  (`useIdiomaDoNavegador`).
- **O idioma da instância é lido da foto** (`src/server/foto.ts`): gravar em Configurações invalida a foto e vale na
  hora para todas as rotas.

## Armadilhas

- `src/i18n/pt/*.ts` e `en/*.ts` não importam Next, React nem `src/server` (só tipo): o motor lê daqui. Precisa de
  JSX no texto? Marque o trecho e passe por `rico()`.
- A chave do dicionário é identificador (sem acento); o VALOR em português segue acentuado.
- Texto novo num `.tsx` fora do dicionário reprova o `texto-solto.test.ts`; num `.ts`, o `texto-no-servidor.test.ts`.
- Rastro e auditoria ficam no idioma em que foram gravados: quem usa o painel num idioma diferente do da instância vê
  esses dois trechos no da instância.
- Teste que troca o idioma da instância (`Settings.prefs.idioma`) devolve a configuração no fim: a linha é de todos.
- Componente de cliente continua sem `Intl.*` (guard `data-no-navegador.test.ts`): o `Formato` vem de `useFormato()`.

## Acrescentar um idioma

1. `IDIOMAS`, `NOME_DO_IDIOMA` e `LOCALE` em `idioma.ts`, e o ramo em `daEtiqueta`.
2. Uma pasta `src/i18n/<código>/` com um arquivo por área, cada um com `satisfies` do tipo do português.
3. O idioma novo em cada tabela `src/i18n/<área>.ts` (o tipo `Tabela` cobra todos).
