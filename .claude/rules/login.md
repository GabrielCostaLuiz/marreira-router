---
paths:
  - "src/server/auth/**"
  - "src/app/api/auth/**"
  - "src/app/?login?/**"
  - "src/lib/senha.ts"
  - "prisma/seed.ts"
---

# Login do painel (`src/server/auth/` + `/api/auth/*`)

better-auth 1.7 com e-mail e senha, 2FA (TOTP + 10 códigos de recuperação) e passkey. Construído sob demanda por
`auth()`: importar o módulo não abre banco nem cofre (o build importa as rotas sem ambiente).

| Arquivo | O que faz |
|---|---|
| `index.ts` | configuração; hooks da trava em `/sign-in/email` |
| `trava.ts` | `security.lockoutAfter` senhas erradas (padrão 5) travam a CONTA por 15 min; auditoria de cada tentativa |
| `auditoria-do-login.ts` | plugin que audita entrada, saída, 2FA e chaves de acesso (ver "Decidido") |
| `sessao.ts` | `sessaoAtual()` (uma leitura por requisição), `exigirSessao()` e `exigirPermissao()` para as telas |
| `primeiro-acesso.ts` | token de uso único no log enquanto não há usuário; cria o proprietário com trava de transação |
| `usuarios.ts` | cria usuário + credencial (cadastro público está desligado). `DadoRecusado` leva o CÓDIGO do motivo: a ação escreve a mensagem no idioma de quem pediu (`recusas`, em `src/i18n/pt/login.ts`) |
| `papeis.ts` | os 5 papéis e `pode(papel, permissao)`: fonte única, ninguém compara `role` solto |
| `src/lib/senha.ts` | régua de força (mínimo 12, nível "Razoável"), a mesma no medidor da tela e no servidor; `problemaDaSenha` devolve o código da recusa, não o texto |

## Decidido

- **Sem senha padrão.** A primeira conta nasce em `/primeiro-acesso` com o token impresso no log. Reinício gera outro.
  O log e o fim do deploy trazem o **link pronto** (`linkDePrimeiroAcesso`: o token vai no `#fragmento`, que não chega ao
  servidor nem a log de proxy); a tela lê o fragmento (`tokenDoFragmento`) e esconde o campo, com "Digitar outro" para
  link vencido.
- **Segredo do login** = HKDF da `MR_MASTER_KEY` (`cofre().segredoDoLogin()`): nada novo para guardar. Trocar a
  chave-mestra derruba as sessões e invalida o TOTP de todo mundo (o segredo TOTP é cifrado com ele).
- **Trava por conta, não por IP:** forjar `X-Forwarded-For` não ajuda a adivinhar senha. A passkey continua entrando
  (quem erra de propósito não tranca o dono do lado de fora).
- **Rotas do better-auth sem tela ficam desligadas** (`disabledPaths` em `index.ts`): `/update-user` deixava qualquer
  pessoa logada trocar o próprio nome e forjar o "quem fez" da auditoria; `/change-password` e `/set-password` pulavam a
  régua de força. Tela nova que precise de uma delas passa por ação nossa (com `problemaDaSenha` e auditoria).
- **IP do limite de tentativas** é o nosso (`ipDoCliente`), posto pelo handler em `x-mr-ip-do-cliente` por cima do
  que o cliente mandar. Exposto direto, todos caem no balde "desconhecido": não dá para contornar o limite.
- **A conta de login é `AuthAccount`** (o `Account` do schema é a conta num provedor de IA): `account.modelName`.
- **Testar pelo handler HTTP** (`auth().handler(new Request(...))`): chamando `auth.api.*` direto, o erro lançado num
  hook sobe como exceção em vez de virar resposta.
- **Seed de dev** (`SEED_PASSWORD="$(cat ~/.secrets/seed-password.txt)" pnpm db:seed`, com `SEED_EMAIL` e `SEED_NOME` no
  `.env`): nada literal no repositório. A senha do cofre é anterior à régua de 12, então o seed pula a régua de força (mínimo 8) e SE RECUSA a rodar contra banco que não seja local.
- **Senha esquecida em produção: `scripts/redefinir-senha.sh <e-mail>`** (serviço `senha` do compose, na imagem do
  migrador, que tem o código e o `tsx`). O `pnpm senha:redefinir` só roda onde há o repositório instalado: na produção
  Docker não havia caminho nenhum até 29/11/2026.
- O login do better-auth não confere tamanho de senha (só o cadastro): a conta de seed entra.
- **Auditoria do login é um PLUGIN posto depois do `twoFactor` e do `passkey`**, nunca o `hooks.after` da
  configuração: os hooks da configuração rodam ANTES dos hooks dos plugins e não veem o `twoFactorRedirect` (a senha
  certa com 2FA pela frente saía como `login.ok`). Ações: `login.ok` (com o método no detalhe), `login.senha-ok`,
  `login.falhou`, `login.travado`, `login.2fa-falhou`, `login.saiu`, `2fa.ligado`, `2fa.desligado`,
  `2fa.codigos-novos`, `passkey.cadastrada`, `passkey.removida`. O teste `auth.server.test.ts` cobra a trilha inteira.
- **`/two-factor/verify-totp` tem dois usos**: sem cookie de sessão conclui uma entrada; com sessão liga o 2FA (e gira
  a sessão). A auditoria decide pelo cookie de sessão na requisição.
- **A sessão da tela nova abre pelo cliente** (`authCliente.signIn.email`), não por server action: o cookie gravado
  numa ação faz o Next renderizar a página de novo, e o primeiro acesso redirecionava antes dos códigos de recuperação.
- **Gente nova só entra por convite** (`src/server/painel/equipe.ts`, tela em Configurações → Equipe): link de uso único
  `/convite#token=<token>` (`linkDeConvite`: no fragmento, como o primeiro acesso, para não cair em log do proxy; o
  `/convite/<token>` segue valendo para os links antigos; o banco guarda o SHA-256), vence em 3 dias, convidar de novo troca o link. Aceitar cria o usuário
  pela `criarUsuarioComSenha` apagando o convite NA MESMA transação (dois envios juntos: só um passa) e segue os passos
  do primeiro acesso (códigos, autenticador). Ninguém muda o próprio papel; o proprietário não muda nem sai por aqui.
- **Depois de entrar, `router.replace` + `router.refresh`**, nunca `window.location`: o refresh faz o servidor montar o
  painel com o cookie novo. A volta (`?volta=`) passa por `destinoSeguro()` (`src/lib/url.ts`): só caminho interno.