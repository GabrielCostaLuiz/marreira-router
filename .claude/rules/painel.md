---
paths:
  - "src/app/?painel?/**"
  - "src/app/?login?/**"
  - "src/app/estilos/**"
  - "src/app/layout.tsx"
  - "src/components/**"
  - "src/proxy.ts"
  - "src/lib/tema.ts"
---

# Painel (casca, telas, componentes)

Visual e fluxo vêm do protótipo (`Prototipos/marreira-router`: `index.html`, `js/shell.js`, `css/`). O CSS dele entra
**como está** em `src/app/estilos/`; o que é nosso fica só em `marreira.css`. Os componentes React geram as mesmas
classes do protótipo.

| Arquivo | O que é |
|---|---|
| `src/app/(painel)/navegacao.ts` | **fonte única** de áreas e telas (id, ícone, caminho, permissão). Menu, migalhas e Ctrl+K leem daqui; o NOME de cada uma mora no dicionário (`src/i18n/pt/casca.ts`, tipado pelos ids: tela nova sem nome não compila) |
| `src/app/(painel)/layout.tsx` | confere a sessão no servidor e monta a casca com as telas que o papel alcança |
| `src/components/casca/casca.tsx` | trilho, menu da área, topo, menu da conta (com a troca de idioma), paleta Ctrl+K, tema, sair |
| `src/app/(painel)/[...tela]/page.tsx` | endereço do painel que não é de nenhuma página: responde 404 dentro da casca (já foi a tela provisória da E6; sem `loading.tsx` de propósito) |
| `src/app/(painel)/seguranca/` | 2FA (ligar com QR, desligar, códigos novos) e chaves de acesso |
| `src/components/dialogo.tsx`, `resultado.tsx`, `formulario.ts` | modal nativo, contrato único de resultado (`mostrar`, `avisar`, `conferir`, `confirmar` com palavra digitada), conferência dos obrigatórios |
| `src/components/seletor.tsx`, `seletor-lista.ts`, `seletor-de-modelo.tsx` | **o dropdown do painel** (no lugar de `<select>` e `<datalist>`): `Seletor` (opções simples ou em grupos, opção indisponível com o motivo, busca sozinha acima de 8 opções, `valorLivre`, tamanho `sm`), a parte pura (`linhasPara`, teclado, `posicaoDoPainel`, e os montadores `opcoesSimples`, `opcoesDoMapa`, `itensDasFontes`) e o `SeletorDeModelo` (busca + valor livre, agrupado pela fonte do nome: combo, modelo virtual, modelo, direto no provedor; o servidor entrega `FontesDeModelo`) |
| `src/app/(painel)/combos/construtor.tsx` + `alvo.ts` | construtor de combo. O estágio mostra o essencial (modelo + contas que atendem); estratégia, tempo limite, tentativas e afinidade ficam em "Ajustes do estágio", recolhido, com os valores no resumo. A parte pura mora em `alvo.ts` (`leitorDoConstrutor`): quem serve o modelo (o mesmo critério do `contasQueServem` do servidor), para onde o alvo vai quando o modelo muda (`alvoParaOModelo`: fica enquanto houver UMA conta que sirva; senão passa ao primeiro que serve, do mesmo tipo quando dá, e a linha avisa) e como nasce o estágio seguinte (`proximoEstagio`: o modelo do último e o próximo provedor que o serve e ainda não está na linha) |
| `src/components/envio.ts` | **o jeito único de um componente chamar o servidor**: `useEnvio()` (`[enviando, chamar]`, para quem tem botão a destravar), `tentar(fn)` (para o resto) e `semResposta(r)` (para o cliente de login, que não devolve `ok`) |
| `src/app/(painel)/provedores/buscador-de-modelos.tsx` + `src/server/painel/modelos-do-provedor.ts` | buscador e testador de modelos: no cartão "Modelos servidos" do provedor e no "Buscar nos provedores" da tela Modelos. Lista = ao vivo do provedor (`listarModelosAoVivo`, guardada 5 min por conta) + catálogo do motor + os já servidos; Testar = a sonda mínima (1 token) pela conta escolhida; modelo de fala gera "Teste." com a 1ª voz da conta (6 caracteres do crédito); transcrição não testa daqui (precisa de áudio) (`contaPadraoDoTeste` quando ninguém escolhe); Acrescentar e Remover (lixeira do cartão) gravam na hora. Removido vai para `Provider.hiddenModels` e some do cartão mesmo vindo do catálogo do motor; o aviso traz "Desfazer" (`avisar(texto, tipo, acao)`) |
| `src/app/(painel)/provedores/[id]/vozes.tsx` + `src/server/painel/vozes.ts` | cartão "Vozes" só no provedor ElevenLabs: modal com as vozes da conta (prévia em `<audio>`, copiar o id, apagar as próprias com o nome digitado), "Criar por descrição" (gera até 3 prévias, escolhe uma e dá o nome) e "Clonar voz" (envio pela rota `/api/painel/elevenlabs/clonar`, com a marcação de autorização do dono da voz). Lista guardada 5 min por conta e esquecida quando algo muda. Listar = `contas.operar`; apagar, clonar e criar = `roteamento.editar` |
| `src/server/painel/rota-do-painel.ts` | rota do painel que recebe arquivo (passa do 1 MB das server actions): `recusaDeOrigem` (cabeçalho `x-mr-painel` + `Origin`) antes do `executar` |
| `src/components/pecas.tsx` | as `MR.h.*` do protótipo: cabeçalho, leituras, lâmpada, selo, estado, medidor, vazio, interruptor, cartão |
| `src/components/copiar.tsx`, `menu-de-acoes.tsx` | copiar com aviso leve; menu "…" da linha (flutua dentro de `.table-wrap`) |
| `src/lib/formato.ts` | o `MR.fmt`, por idioma (`formatoDe(idioma)`; `formatoDoPedido()` no servidor, `useFormato()` no cliente): números, tokens, dólar, duração, "há/em" e datas **no fuso da instância** (`noFuso`) |
| `src/lib/rotulos.ts`, `src/lib/selos.ts` | texto de estratégia, portão, estado e circuito, por idioma (`rotulosDe(idioma)`); sigla, cor e logotipo de cada provedor (`seloDoProvedor` → `<Selo>`; logotipo pelo id no Marreira Router, sem ele fica a sigla). Selo de provedor só pelo `<Selo>`, nunca `mono-badge` à mão |
| `src/lib/regras-texto.ts` | como uma regra do motor se lê (campo, operador, ação, valor): fonte única do cartão e do editor de Regras |
| `src/components/rastro.tsx` | rastro da decisão (detalhe da requisição e Simulador) |
| `src/components/mapa-de-rotas.tsx` | o mapa "Por onde o tráfego está indo" da Visão geral (classes `rm-*` do protótipo): dados em `src/server/painel/mapa-de-rotas.ts` (trilhos da configuração + tráfego de 24 h), geometria pura em `src/lib/mapa-de-rotas.ts` |
| `src/lib/auditoria-texto.ts` | rótulo de cada ação da auditoria no idioma de quem olha e os assuntos do filtro (aba Auditoria das Configurações). O guard `auditoria-texto.test.ts` reprova ação gravada pelo servidor sem rótulo |
| `src/components/graficos.tsx` | gráficos do protótipo em SVG de servidor: faísca, barras, faixa de disponibilidade, linhas (hover pelo `<title>`, cor do token, texto na cor de texto) |
| `urlDasRequisicoes` (`src/lib/url.ts`) | fonte única dos links da tela de Requisições (filtros na URL, `?id=` abre o detalhe) |
| `urlDoSimulador` (`src/lib/url.ts`) | fonte única dos links do Simulador (a requisição de teste viaja na URL; o servidor simula com o `planejar` do proxy) |
| `urlDaConversaDeTeste` + `src/server/painel/conversa.ts` | aba "Conversa de teste" do Simulador: a mensagem vai pelo `atender` do proxy com a chave escolhida PELO ID (o banco só tem o hash) e o IP de quem está no painel; volta o que o registro anotou (tokens reais, custo, rastro). Gasta do orçamento da chave: `contas.operar` |
| `src/proxy.ts` | só ADIANTA o redirecionamento de quem não tem cookie de sessão; quem protege é o layout |
| `src/i18n/pt/cabecalhos.ts` (+ `en/`) | **fonte única** do texto fixo do cabeçalho de cada tela: a página e o esqueleto dela leem daqui (`textosDe(textosDosCabecalhos)`); `src/app/(painel)/titulo.ts` tira dali e da navegação o título da aba |
| `src/components/esqueleto.tsx` + `loading.tsx` de cada tela | esqueleto por tipo de seção (`Osso`, leituras, tabela, campos, abas, segmento), com as MESMAS classes da página: texto fixo de verdade, osso só no que vem do banco |
| `src/components/troca-na-url.tsx` | `TrocaNaUrl` + `LinkDaTroca` + `CorpoDaTroca`: navegação que só muda a busca (abas, período, provedor do gráfico) acende na hora e mostra o esqueleto do destino; `EsqueletoPelaBusca` escolhe o esqueleto do loading.tsx pelo `?aba=` |

## Decidido

- **Ação do painel = server action que chama `executar(permissao, fn)`** (`src/server/painel/acao.ts`): confere sessão
  e permissão no servidor, valida com o mesmo Zod da operação e devolve um `Desfecho` para o modal. `Recusa` volta
  com o motivo, no idioma de quem pediu: `throw new Recusa('poolEmUso', { combos, virtuais, chaves })`, com o código e
  o texto em `src/i18n/pt/recusas.ts` (o `Desfecho` leva o `codigo`; a tela decide por ele, nunca pelo título). Erro
  inesperado vai ao log e volta genérico. A operação de verdade mora em `src/server/painel/<área>.ts`
  (testável sem HTTP), audita com antes/depois e invalida o cache do proxy (`invalidarFoto`, `esquecerChaves`).
  Escolhido no lugar do tRPC do plano: sem dependência nova, e as telas leem direto no servidor.
- **Permissão por ação, não por tela:** em Provedores, conectar/editar/trocar credencial/remover/ajustar é
  `roteamento.editar`; testar, pausar, religar e mover a prioridade é `contas.operar` (o operador do dia a dia).
  "Testar conta" (`src/server/painel/testar-conta.ts`) chama o provedor de verdade com a sonda mínima (em provedor só
  de mídia, o teste sem custo: no ElevenLabs, a lista de vozes, que o modal mostra com os ids para `voice`; chave
  restrita sem `voices_read` passa, com a lista vazia e o porquê em `semVozes`) e aplica o
  resultado à rota (`aplicarResultadoDaSonda`), depois lê a cota: é como conta nova ganha medidores antes do 1º uso. A tela mostra
  só o que o papel pode; quem decide é o `executar` da ação.
- **Tela nova** = entrada em `navegacao.ts` (com a permissão) + a página chamando `exigirPermissao(...)`. Esconder do
  menu não protege nada; a tela que o papel não alcança responde 404.
- **Tema e menu recolhido em cookie** (`mr-tema`, `mr-menu-recolhido`), lidos no servidor: a casca já nasce certa,
  sem piscar e sem script inline. Menu do celular aberto é derivado do caminho (navegar fecha sem efeito).
- **Navegar pelo roteador do Next** (`router.push/replace` + `refresh` depois de entrar/sair), nunca
  `window.location` (o lint do Next reclama, e recarregar perde o estado).
- **Toda escrita responde num modal; confirmação destrutiva é o nosso `Dialogo`.** O guard
  `src/components/padrao-de-modais.test.ts` reprova `confirm(`/`alert(`/`prompt(` e `<dialog>`/`showModal` fora do
  `Dialogo`.
- **Lista de opções só pelo `Seletor`** (29/11/2026): o guard `src/components/seletor.test.ts` reprova `<select>`,
  `<optgroup>`, `<datalist>` e `list=` nas telas. Como ele funciona, para não desfazer sem querer:
  - **Overlay pequeno**: sem portal, sem trava de rolagem, sem fundo. O painel é `position: fixed`, na posição que
    `posicaoDoPainel` calcula pelo botão (abre para cima quando embaixo não cabe); dentro de modal e de `.table-wrap`
    um painel `absolute` saía cortado. Acompanha a rolagem e fecha quando o botão sai da tela, por clique fora, Esc
    (dentro de modal fecha só a lista), Tab ou escolha.
  - **Formulário**: com `name`, o valor vai num campo escondido (`FormData`); o obrigatório é `aria-required="true"` +
    `data-valid` no BOTÃO (contrato do `camposFaltando`), e o `rotulo` vira o nome do campo na lista do que falta.
    `form.reset()` devolve o valor inicial.
  - **Componente de servidor monta as opções com as funções de `seletor-lista.ts`** (módulo puro): reexportadas do
    `seletor.tsx` virariam referência de cliente e a chamada quebraria.
  - **Armadilhas já pagas**: painel escondido com `visibility: hidden` enquanto mede recusa o foco da busca (é
    `opacity: 0`); `top: 0` de reserva no CSS prendia no alto o painel ancorado pelo `bottom`; o `.select--sm` do
    protótipo zera o respiro da direita e a seta cai em cima do valor (regra própria em `marreira.css`); a largura é
    medida UMA vez ao abrir, senão a lista muda de largura enquanto a busca filtra.
  - Mono (`mono`, e todo `SeletorDeModelo`) vale para identificador: a opção de valor vazio ("Nenhum", "Todas") sai em
    prosa.
- **Valor do evento se lê NA HORA, numa constante** (29/11/2026): `ev.currentTarget` vira `null` assim que o handler
  retorna. Lido dentro da função entregue a um `setState` (o React a executa no render quando já há atualização
  pendente) ou depois de um `await`, quebra: era o crash do construtor de combo ao trocar a estratégia depois do
  modelo. O guard `src/components/evento-lido-tarde.test.ts` reprova as duas formas pelo AST.
- **Chamada ao servidor sempre por `chamar`/`tentar`** (29/11/2026): ação do servidor e cliente de login REJEITAM
  quando o pedido não chega (rede, proxy, painel atualizado com a página aberta). Com `setEnviando(true); await acao();
  setEnviando(false)`, o botão ficava em "Salvando…" para sempre e nada aparecia. `tentar` troca a rejeição por
  `SEM_RESPOSTA` (um `Desfecho` de recusa, que a tela já sabe mostrar) e deixa passar o redirecionamento do Next. O
  guard `src/components/envio.test.ts` acha as ações pelo `'use server'` do arquivo importado e reprova a chamada solta
  (aceita também `.catch(...)` e `.then(ok, erro)`). Espera longa (o login por código de dispositivo) tenta de novo
  até 5 vezes antes de desistir.
- **Data se escreve no servidor, no fuso da instância** (29/11/2026): componente de cliente não usa `Intl.*` nem
  `toLocale*` (o guard `src/components/data-no-navegador.test.ts` reprova). Formatada no navegador, a data saía no
  fuso de quem olha: o servidor (UTC) e o navegador (Manaus) escreviam dias diferentes, a hidratação divergia e a tela
  discordava do resto do painel. A página entrega o texto pronto (`noFuso(fuso).dataLonga(...)`) ou passa o `fuso`.
- **Fronteira de erro** (29/11/2026): `src/app/(painel)/error.tsx` mostra o cartão de erro DENTRO da casca e manda o
  erro do navegador ao log pelo `erro-da-tela.ts` (só com sessão); `not-found.tsx` do painel e o da raiz, `error.tsx`
  e `global-error.tsx` da raiz cobrem o resto. No Next 16.3+ a prop é `retry` (o `reset` só limpa, sem buscar de novo).
- **`.card` não tem respiro próprio**: o conteúdo vai em `card__head` + `card__body`. Linha com botões leva
  `row-wrap` (sem ele, "Desligar" estourou 70 px a 360 px de largura).
- **`<legend>` não é item flex**: o `gap` do fieldset não chega a ele e o rótulo do grupo saía colado (0 px) no que vem
  embaixo. A distância é `margin-bottom` no `marreira.css`, por classe de fieldset (guard `legenda.test.ts`).
- **`views.css` carrega DEPOIS do `marreira.css`** (o layout do painel o importa): regra nossa que corrige uma classe do
  protótipo precisa de especificidade maior (`.dlg .cond-row`), senão perde o empate em silêncio.
- **Navegação instantânea (27/11/2026).** Sem `loading.tsx`, o Next não pré-carrega página dinâmica e o clique ficava parado
  até o servidor responder (0,4 a 0,9 s até a produção). Agora: toda tela tem `loading.tsx` ao lado do `page.tsx`, e
  **nenhum `loading.tsx` embrulha outra página** (o de uma pasta vale para as subpastas e mostrava o esqueleto errado
  antes de o pré-carregamento terminar): página com subpáginas mora num grupo de rota (`(inicio)`, `(lista)`,
  `(detalhe)`). O guard `src/app/(painel)/esqueletos.test.ts` cobra as duas regras. Trocar só a busca (`?aba=`) não
  mostra o `loading.tsx`: essas telas usam o `TrocaNaUrl`. Medido com proxy de 350 ms: esqueleto em 10-25 ms do clique.
- **Modal mora no `<body>` (portal do `Dialogo`), e o aviso leve mora DENTRO do modal do topo** (27/11/2026). O botão que
  abre um modal fica no cabeçalho ou num cartão: dentro do `.page-head`, a regra `.page-head p` mudava cor e tamanho de
  todo parágrafo do modal, e dentro de um `<form>` o modal virava parte dele. O aviso no documento ficava atrás do fundo
  do modal (top layer) e inerte para leitor de tela; `resultado.tsx` o desenha no diálogo do topo (`dialogoDoTopo`).
- **Testar um modelo não mexe na conta** (`testarModelo`): modelo inexistente ou fora do plano não é defeito da conta.
  Quem aplica o resultado à conta é o "Testar conta". Listar e testar = `contas.operar`; acrescentar = `roteamento.editar`.
- **Passkey em dev exige `http://localhost`** (não `127.0.0.1`): o `rpID` vem do host de `MR_URL_PUBLICA`.

## Conferir antes de dar como pronto

`pnpm build` + `next start`, e no agent-browser: 320, 360, 414, 768, 1024 e 1440 px, claro e escuro. Os testes de servidor
(`pnpm verificar`) limpam o banco `mrouter_teste`: semear de novo antes de olhar a tela. Esqueleto se confere medindo:
proxy local que atrasa cada pedido (mantendo o `Host`, senão a server action cai na proteção de CSRF), clique de verdade
num `Link` já pré-carregado e a altura de cada seção no esqueleto e na página. Estouro
horizontal se mede, não se olha: `document.documentElement.scrollWidth - clientWidth` tem de dar ≤ 0 (o -15 é a
calha reservada da barra de rolagem).
