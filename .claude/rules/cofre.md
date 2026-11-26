---
paths:
  - "src/server/cofre/**"
  - "src/server/chaves-de-api.ts"
---

# Cofre de credenciais e chaves de API

- **Hierarquia:** `MR_MASTER_KEY` (só no ambiente) → HKDF → KEK (embrulha as chaves de dados da tabela `DataKey`) e
  pepper (HMAC das chaves de API). A chave mestra nunca cifra dado direto. Detalhe em `src/server/cofre/cripto.ts`.
- **Credencial ligada à conta (AAD `conta:<id>`):** o id da conta precisa existir ANTES de cifrar. Gere o id
  (`randomUUID()`) no código, cifre com ele e só então insira a linha. Copiar o `credentials` de uma conta para outra
  faz a decifragem falhar, de propósito.
- **Rotação:** `rotacionarChaveDeDados()` aposenta a ativa; o que foi cifrado antes segue abrindo pela `dataKeyId` da
  linha. Re-cifrar as contas antigas é tarefa de fundo (não existe ainda). Trocar a chave MESTRA = re-embrulhar cada
  `DataKey` com a KEK nova (também não existe ainda: não troque a `MR_MASTER_KEY` de uma instância com dados).
- **Nunca** devolver credencial decifrada numa resposta da API, no log ou no rastro. O painel mostra só "conectada",
  e-mail e validade do token.
- Chave de API do roteador: `mr_live_` + 32 base62. O valor aparece uma vez; o banco guarda `hash` (HMAC), `prefix`
  e `last4`. A busca na requisição é por igualdade no índice de `hash`, depois de `pareceChaveDeApi()`.
- Testes: `cripto.test.ts` e `cofre.test.ts` são puros; `repositorio.server.test.ts` roda no Postgres de teste.
