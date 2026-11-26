// setupFile do projeto `server`: recusa, antes de cada arquivo, qualquer banco que não seja de teste. É a segunda
// trava (a primeira é o globalSetup): um teste que apaga tabelas nunca pode rodar no banco de desenvolvimento.
import { nomeDoBanco, SUFIXO_DE_TESTE } from './banco-de-teste.ts';

const url = process.env.DATABASE_URL;
if (!url || !nomeDoBanco(url).endsWith(SUFIXO_DE_TESTE)) {
  throw new Error(`Teste de servidor recusado: o banco precisa terminar em ${SUFIXO_DE_TESTE}.`);
}
