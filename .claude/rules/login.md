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
| `primeiro-acesso.ts` | token de uso único no log enquanto não há usuário; cria o proprietário com trava de transação |
| `usuarios.ts` | cria usuário + credencial (cadastro público está desligado) |
| `papeis.ts` | os 5 papéis e `pode(papel, permissao)`: fonte única, ninguém compara `role` solto |
| `src/lib/senha.ts` | régua de força (mínimo 12, nível "Razoável"), a mesma no medidor da tela e no servidor |

## Decidido

- **Sem senha padrão.** A primeira conta nasce em `/primeiro-acesso` com o token impresso no log. Reinício gera outro.
- **Segredo do login** = HKDF da `MR_MASTER_KEY` (`cofre().segredoDoLogin()`): nada novo para guardar. Trocar a
  chave-mestra derruba as sessões e invalida o TOTP de todo mundo (o segredo TOTP é cifrado com ele).
- **Trava por conta, não por IP:** forjar `X-Forwarded-For` não ajuda a adivinhar senha. A passkey continua entrando
  (quem erra de propósito não tranca o dono do lado de fora).
- **IP do limite de tentativas** é o nosso (`ipDoCliente`), posto pelo handler em `x-mr-ip-do-cliente` por cima do
  que o cliente mandar. Exposto direto, todos caem no balde "desconhecido": não dá para contornar o limite.
- **A conta de login é `AuthAccount`** (o `Account` do schema é a conta num provedor de IA): `account.modelName`.
- **Testar pelo handler HTTP** (`auth().handler(new Request(...))`): chamando `auth.api.*` direto, o erro lançado num
  hook sobe como exceção em vez de virar resposta.
- **Seed de dev** (`SEED_PASSWORD="$(cat ~/.secrets/seed-password.txt)" pnpm db:seed`): a senha do cofre é anterior
  à régua de 12, então o seed pula a régua de força (mínimo 8) e SE RECUSA a rodar contra banco que não seja local.
- O login do better-auth não confere tamanho de senha (só o cadastro): a conta de seed entra.
