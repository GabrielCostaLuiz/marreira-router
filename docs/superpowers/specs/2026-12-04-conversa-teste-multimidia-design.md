# Design: mídia na conversa de teste

## Intenção

Permitir enviar imagens e áudio na conversa de teste do simulador e manter esses anexos no histórico para perguntas de acompanhamento. A meta é validar pelo próprio painel como o roteador e o provedor escolhidos lidam com conteúdo multimodal.

## Abordagens

- **Anexo apenas na mensagem atual:** implementação menor, mas anexos deixam de estar disponíveis quando a conversa continua.
- **Anexos no histórico (recomendada):** cada mensagem do usuário mantém texto e arquivos associados; mensagens anteriores preservam seus anexos nos pedidos seguintes. A experiência combina melhor com uma conversa de teste.

## Escopo e comportamento

- Permitir selecionar imagem e áudio na caixa de mensagem, exibir prévia de imagens e controles de áudio, e remover arquivos antes do envio. Formatos de entrada serão PNG/JPEG/WebP e MP3/WAV.
- Mostrar anexos nas mensagens do usuário e preservá-los ao montar o histórico enviado ao servidor.
- Converter o histórico para os blocos multimodais aceitos pelo endpoint OpenAI compatível do roteador; respostas do assistente continuam como texto.
- Limitar a soma dos anexos mantidos no histórico a 8 MiB e o número de arquivos a 20, com erro legível antes do envio. O teto de tamanho considera que o histórico multimodal é reenviado em cada turno.
- O envio continua passando pela conversa de teste e pelo roteamento real; custos, limites, rastros e registros permanecem iguais aos atuais.

## Fora de escopo

- Gravar ou enviar áudio pelo microfone.
- Vídeo, documentos, upload persistente fora da sessão do navegador ou conversão de formatos.
- Alterar o endpoint público ou o roteamento de produção.

## Restrições e decisões de implementação

- Hoje a UI guarda apenas `{ papel, texto }`; a ação valida texto simples e o servidor monta `messages[].content` como string. Esses três pontos precisam aceitar conteúdo estruturado sem perder o histórico textual existente.
- Anexos ficam em memória no estado da página e são enviados novamente como parte do histórico; iniciar nova conversa os descarta.
- A Server Action do Next limita o corpo a 1 MiB por padrão. Para evitar elevar esse limite global, o envio usará uma rota autenticada multipart do painel, com teto de 8 MiB para os arquivos e 14 MiB para o corpo total, imposto durante a leitura mesmo sem `Content-Length`; o servidor monta blocos multimodais para o proxy.
- Implementação preserva a pilha e os componentes já usados pelo simulador, sem adicionar dependências.

## Validação

- Conferir visualmente seleção, prévia, remoção, envio e persistência dos anexos no histórico.
- Confirmar que mensagens somente de texto continuam funcionando e que mensagens com imagem/áudio chegam ao roteador no formato esperado.
- Rodar a checagem de tipos; testes específicos de formatos e limites acompanham as convenções existentes do projeto.
