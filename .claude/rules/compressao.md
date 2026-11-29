---
paths:
  - "src/server/proxy/compressao/**"
  - "src/server/proxy/compressao*.ts"
  - "src/engine/compressao.ts"
  - "src/upstream/rtk.ts"
  - "src/i18n/*/compressao.ts"
  - "src/components/politica-de-compressao.tsx"
  - "src/app/?painel?/endpoint/**"
---

# Compressor (`src/server/proxy/compressao/`)

Troca o texto de **saída de ferramenta** por um menor antes de o pedido ir ao motor, e mede o que economizou. Nasce
desligado. `observar` calcula e grava o que economizaria, sem mexer no pedido: é por onde se começa.

| Arquivo | O que é |
|---|---|
| `@/engine/compressao` | `politicaEfetiva`: cabeçalho (só desliga) > chave > combo > provedor > instância, cada campo herdando sozinho, com a origem. Pura |
| `blocos.ts` | acha o texto em cada formato (Anthropic, OpenAI chat, Responses); `aplicarEdicoes` (cópia de caminho), `copiaDasMensagens` |
| `leitura.ts` | "isto é leitura de arquivo?" (nome da ferramenta, comando, numeração de linha) |
| `etapas.ts` | as etapas e a `VERSAO` (subir ao mudar o resultado de qualquer uma) |
| `dedupe.ts` | saída idêntica a uma anterior vira ponteiro |
| `lru.ts` | resultado por bloco, limitado a 24 MB |
| `index.ts` | `comprimirCorpo` e `ETAPAS_DO_PERFIL` |
| `economia.ts` | tokens e US$ economizados, para o registro |
| `../tamanho` | caracteres de texto e mídias do corpo, contados uma vez no executor (a estimativa de tokens usa a mesma conta) |
| `@/upstream/rtk` | filtros de saída de comando do RTK, com reconhecimento próprio |

Quem chama: `executor.ts` (`compressaoDaTentativa` resolve a política de CADA conta; `corpoDaTentativa` monta o corpo).

Onde se define: `PoliticaDeCompressao` (`src/components/politica-de-compressao.tsx`) é o campo dos quatro níveis.

| Nível | Tela | Onde grava |
|---|---|---|
| instância | Endpoint (`configuracoes.editar`) | `Settings.data.compressao` (`salvarCompressao`) |
| provedor | Ajustes do provedor (some em provedor só de mídia) | `Provider.config.compressao`, mesclado: o `baseUrl` mora no mesmo JSON |
| combo | Construtor | `Combo.options.compressao` (duplicar e renomear levam junto) |
| chave | Formulário da chave | `ApiKey.security.compressao`: o formulário manda o objeto `seguranca` inteiro, campo esquecido volta a herdar |

## Princípios (cobrados por `index.test.ts`)

1. **Determinístico por bloco.** O texto novo depende só do bloco (e, na cópia, dos anteriores). Nada de relógio, idade da
   mensagem, orçamento de tempo ou do que vem depois: o prefixo do turno N é byte a byte o do N+1, e o cache de prompt do
   provedor continua valendo. Mexer no prefixo a cada chamada custa mais do que economiza (gravar cache 1,25×, ler 0,1×).
2. **Só troca texto.** Nunca cria, remove, funde nem move bloco ou mensagem (`cache_control`, pareamento, sessão).
3. **Não toca no que o agente vai editar.** Leitura de arquivo (ou ferramenta desconhecida) passa como veio: o trecho que
   ele mandar trocar precisa casar com o arquivo. Errar para "é leitura" só deixa de economizar.
4. **Falha aberta.** Exceção numa etapa deixa o bloco sem ela; nada devolve bloco maior.
5. **Sem opção decorativa.** Campo da política que o proxy não lê reprova (`compressao.server.test.ts`).

## Perfis

| Perfil | Etapas | Perda |
|---|---|---|
| `seguro` | `ansi`, `json`, `linhas` + cópia entre turnos | nenhuma |
| `equilibrado` | + `resumo` (RTK: git-diff, git-log, grep, find, search-list, ls) | moderada |
| `agressivo` | + `corte` (meio de saída com 250 linhas ou mais) | alta |

Saída marcada como erro só passa pelas etapas sem perda. **Resposta concisa** é à parte (`cavemanEnabled` do motor: uma
instrução no system, reduz a SAÍDA) e vale mesmo com o modo desligado.

## Decidido

- **A poda do histórico em degraus não existe** (29/11/2026): cada salto reescreve o prefixo inteiro a 1,25× para
  economizar tokens que custavam 0,1×.
- **Leitura de arquivo nunca é cortada**, nem no `agressivo`: o agente relê o trecho, é cortado de novo e entra em laço.
  Por isso o `read-numbered` do RTK ficou de fora.
- **Filtros do RTK só por `@/upstream/rtk`**, que não usa `compressMessages` (muda no lugar), `safeApply` (escreve no
  console) nem `autoDetectFilter` (log com hora vira `grep` e perde linha). Filtro novo de um sync reprova até ser
  classificado no `rtk.test.ts`; três têm defeito reproduzido lá (git-status, tree, build-output).
- **A cópia não vira ponteiro** quando o provedor pode apagar a primeira (`context_management` que limpa ferramenta,
  `truncation: auto`).
- **As marcas ficam em inglês** em qualquer idioma da instância: são para o modelo, e trocar de idioma refaria o cache.
- **Economia medida** = caracteres tirados × (tokens de entrada que o provedor relatou ÷ caracteres enviados). Em US$, pelo
  que a entrada custou de verdade, cache incluso. Sem uso relatado: caracteres ÷ 4, marcada `estimado`, sem preço.
  `savedTokens`/`savedEquivUsd` só contam o que foi aplicado; o potencial do `observar` fica no JSON `compression`.
- **Fora:** mídia, passagem nativa do ElevenLabs, Gemini, `/v1/responses/compact`, sondagem e "Testar conta". O planejador
  e o limitador continuam vendo o tamanho original.
- **`x-9router-token-saver` não segue ao motor:** ele desligaria a resposta concisa por fora da política.

## Armadilhas

- **O motor muda o corpo no lugar** (mídia que o modelo não lê, `cache_control`, instrução no system). Toda tentativa
  recebe `copiaDasMensagens`; `aplicarEdicoes` confere o texto de agora antes de trocar.
- **Política gravada com valor desconhecido vale como `herdar`** (`.catch` em `esquemas.ts`): reprovar o JSON da chave
  levaria junto a lista de IPs.
- Trocar o resultado de uma etapa refaz o cache de prompt de toda sessão aberta uma vez. Suba a `VERSAO`.
