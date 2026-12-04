# Mídia na conversa de teste — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir enviar imagens e áudio na conversa de teste e manter os anexos no histórico enquanto a página estiver aberta.

**Architecture:** O navegador guarda `File`s em memória e envia o histórico como `multipart/form-data` para uma nova rota autenticada do painel. A rota valida o total de até 8 MiB e os formatos, converte os anexos em blocos multimodais OpenAI compatíveis e chama o fluxo de conversa existente. O servidor não persiste os arquivos.

**Tech Stack:** Next.js App Router, React, TypeScript, Zod e os componentes/i18n existentes do painel.

**Spec:** `docs/superpowers/specs/2026-12-04-conversa-teste-multimidia-design.md`

## Global Constraints

- A conversa continua passando pelo roteador real e usando a chave, limites, custo, rastros e registros atuais.
- Imagens aceitas: PNG, JPEG e WebP. Áudios aceitos: MP3 e WAV.
- O total de arquivos mantidos no histórico é limitado a 8 MiB e 20 arquivos; anexos continuam em memória e são descartados ao sair/recarregar/iniciar conversa nova.
- Não elevar o limite global de 1 MiB das Server Actions; usar rota multipart autenticada do painel.
- Não adicionar dependências.

## Review Focus

- Histórico com anexos anteriores precisa conservar texto, ordem e vínculo correto entre cada arquivo e sua fala.
- Arquivos de tipo não aceito ou acima de 8 MiB precisam ser recusados antes de chamar o provedor.
- Sair/recarregar/nova conversa deve limpar os `File`s e revogar URLs de prévia sem vazamento.
- A rota deve exigir origem do painel, sessão e permissão `contas.operar`.
- Conversa só com texto deve conservar o comportamento e formato atuais.

## Mapa de arquivos

- Criar `src/app/api/painel/conversa/route.ts`: entrada multipart do painel, limites, autenticação e resposta padronizada.
- Modificar `src/server/painel/conversa.ts`: validar mensagens com texto/anexos e montar blocos multimodais para o executor existente.
- Modificar `src/app/(painel)/simulador/conversa.tsx`: seletor de arquivos, prévias, remoção, envio multipart e histórico de anexos.
- Modificar `src/i18n/pt/simulador.ts`, `src/i18n/en/simulador.ts`, `src/i18n/{pt,en}/painel.ts` e `src/i18n/{pt,en}/recusas.ts`: rótulos, formatos/tamanho e mensagens de erro.

## Tarefas

### Tarefa 1: Validar e converter conteúdo multimodal no servidor

**Arquivos:** `src/server/painel/conversa.ts`

- [x] Definir tipos e esquema Zod para mensagens de texto e anexos indexados, preservando o máximo de 40 mensagens e textos de até 20.000 caracteres.
- [x] Validar tipos PNG/JPEG/WebP e MP3/WAV, arquivos não vazios, no máximo 20 arquivos e total de até 8 MiB.
- [x] Converter imagens em blocos `image_url` com data URL e áudio em blocos `input_audio` com dados base64/formato; manter mensagens textuais como strings quando não tiverem anexos.
- [x] Atualizar extração da resposta para continuar exibindo apenas o texto do assistente.

### Tarefa 2: Criar a rota multipart autenticada

**Arquivos:** criar `src/app/api/painel/conversa/route.ts`; usar `src/server/painel/rota-do-painel.ts` e `src/server/painel/acao.ts`.

- [x] Criar `POST` dinâmico que verifica `recusaDeOrigem`, exige `contas.operar` por `executar`, permite até 6 MiB para o histórico textual/overhead e impõe o teto de 14 MiB pela leitura do corpo, mesmo sem `Content-Length`.
- [x] Ler `mensagens` como JSON e os campos `arquivos` como `File[]`; passar os dados validados para `conversarDeTeste`.
- [x] Retornar o mesmo formato `Desfecho` das ações e cabeçalho `Cache-Control: no-store`.

### Tarefa 3: Adicionar anexos à interface da conversa

**Arquivos:** `src/app/(painel)/simulador/conversa.tsx`, `src/i18n/pt/simulador.ts`, `src/i18n/en/simulador.ts`.

- [x] Guardar anexos como `File`s junto das mensagens do usuário e preservar sua ordem/vínculo no histórico.
- [x] Adicionar controles para imagem e áudio, limitar seleção a 20 arquivos e 8 MiB, exibir prévia de imagem e player de áudio, e permitir remover anexos antes do envio.
- [x] Enviar `FormData` à rota com cabeçalho `x-mr-painel: 1`; desabilitar envio sem texto e sem anexos, ou enquanto a requisição estiver em curso.
- [x] Limpar a seleção após envio bem-sucedido, limpar todo histórico/anexos em “Nova conversa” e revogar URLs de prévia removidas ou no unmount.
- [x] Mostrar anexos nas bolhas do usuário e adicionar todos os textos traduzidos nos dicionários português e inglês.

### Tarefa 4: Verificação final

- [x] Rodar `node_modules/.bin/tsc --noEmit` e `git diff --check`.
- [x] Revisar o diff para confirmar que nenhum dado de mídia é persistido e que os caminhos de texto sem mídia permanecem válidos.
- [ ] Fazer uma conferência manual da tela: selecionar/remover/pré-visualizar arquivos, enviar mensagem multimodal, continuar conversa com anexo anterior, iniciar nova conversa e navegar para fora.

> A conferência visual local ficou pendente: o navegador não alcançou o servidor de desenvolvimento e o processo não conseguiu conectar ao banco local (`EACCES` em `127.0.0.1:55440`). Nenhuma chamada a provedor foi feita.
