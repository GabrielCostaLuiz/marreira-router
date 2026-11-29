---
paths:
  - "src/i18n/**"
  - "src/lib/formato.ts"
  - "src/lib/rotulos.ts"
  - "src/components/troca-de-idioma.tsx"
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
| `texto-solto.test.ts` | guard do texto fora do dicionário, com a lista `AINDA_EM_PT_BR` |
| `dicionario.test.ts` | guard de pureza: só `servidor.ts`, `cliente.tsx` e `rico.tsx` tocam em framework |

Áreas que já existem: `casca` (trilho, menu, topo, paleta, menu da conta, nome de cada área e tela), `cabecalhos`
(texto fixo do cabeçalho de cada tela), `login`, `modais`, `geral` (erro, 404, descrição do site), `papeis`, `rotulos`,
`formato`, `seletor` (o dropdown: busca, "Usar …", nada encontrado, grupos do campo de modelo), `recusas` (o que o servidor
responde quando recusa uma ação do painel, por código), `comum` (o que se repete em
toda tela: Fechar, Cancelar, Salvando…, Nome, Descrição, e os pares singular/plural) e uma por tela já traduzida
(`pools`).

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
  portão, estado e circuito: `rotulosDe(idioma)` (`src/lib/rotulos.ts`). As funções e constantes soltas desses dois
  arquivos são a versão pt-BR, para as telas que ainda não foram traduzidas.
- Título da aba: `export const generateMetadata = tituloDaTela('pools')` ou `tituloDoCabecalho('novaChave')`
  (`src/app/(painel)/titulo.ts`). `metadata` com texto fixo não muda de idioma.
- Código que roda em evento e não tem hook (`tentar`, em `envio.ts`): `idiomaDaPagina()`, que lê o `<html lang>`.

## Decidido

- **Quem escolhe o idioma, em ordem:** cookie `mr-idioma` (o que a pessoa escolheu neste navegador) → `Accept-Language`
  → idioma da instância (`Settings.prefs.idioma`, em Configurações → Geral; nasce com o de quem fez o primeiro acesso).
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
  números); a palavra que o acompanha ("combo", "chave") é escrita no dicionário. A forma antiga,
  `new Recusa('texto', 'título')`, ainda compila e sai só em pt-BR: some quando a última migrar.
- **`global-error.tsx` fica fora do provedor** (substitui o layout da raiz): lê o idioma direto do navegador
  (`useIdiomaDoNavegador`).
- **O idioma da instância é lido da foto** (`src/server/foto.ts`): gravar em Configurações invalida a foto e vale na
  hora para todas as rotas.

## Armadilhas

- `src/i18n/pt/*.ts` e `en/*.ts` não importam Next, React nem `src/server` (só tipo): o motor lê daqui. Precisa de
  JSX no texto? Marque o trecho e passe por `rico()`.
- A chave do dicionário é identificador (sem acento); o VALOR em português segue acentuado.
- Texto novo num `.tsx` fora do dicionário reprova o `texto-solto.test.ts`. Não acrescente o arquivo à
  `AINDA_EM_PT_BR`: a lista só encolhe (ela é o que falta traduzir).
- Componente de cliente continua sem `Intl.*` (guard `data-no-navegador.test.ts`): o `Formato` vem de `useFormato()`.

## Acrescentar um idioma

1. `IDIOMAS`, `NOME_DO_IDIOMA` e `LOCALE` em `idioma.ts`, e o ramo em `daEtiqueta`.
2. Uma pasta `src/i18n/<código>/` com um arquivo por área, cada um com `satisfies` do tipo do português.
3. O idioma novo em cada tabela `src/i18n/<área>.ts` (o tipo `Tabela` cobra todos).

## O que falta (Fase 6 do plano)

As telas da lista `AINDA_EM_PT_BR`, as recusas de `src/server/painel/*` que ainda levam texto (`Recusa` → código +
parâmetros; Pools e o próprio `executar` já migraram), as mensagens do Zod, e o texto que o motor e o proxy escrevem (rastro, auditoria, erros de `/v1`, `/skill.md`), que sai no idioma da
instância.
