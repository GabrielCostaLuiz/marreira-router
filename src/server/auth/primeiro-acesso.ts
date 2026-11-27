// Primeira execução: não existe senha padrão. Enquanto não houver nenhum usuário, o servidor gera um token de uso
// único e o imprime no LOG (quem lê o log do container é quem instalou). A tela de primeiro acesso exige esse token
// para criar o proprietário: alguém que chegue antes pela rede não consegue tomar a instância.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { logDaArea } from '@/lib/log';
import { linkDePrimeiroAcesso, linkPublico } from '@/lib/url';
import { auditar } from '@/server/auditoria';
import { db } from '@/server/db';
import { criarUsuarioComSenha, DadoRecusado } from './usuarios';

const log = logDaArea('primeiro-acesso');

// No globalThis: o instrumentation e as rotas podem ser módulos separados no bundle e precisam ver o mesmo token.
const global = globalThis as typeof globalThis & { __mrTokenDePrimeiroAcesso?: string | null };

export async function precisaDePrimeiroAcesso(): Promise<boolean> {
  return (await db().user.count()) === 0;
}

/** O token atual (gera e imprime no log se ainda não existe). */
export function tokenDePrimeiroAcesso(): string {
  if (!global.__mrTokenDePrimeiroAcesso) {
    global.__mrTokenDePrimeiroAcesso = randomBytes(18).toString('base64url');
    log.warn(
      { url: linkPublico('/primeiro-acesso') },
      `Instância sem nenhum usuário. Para criar o proprietário, abra o link de primeiro acesso (o token já vai nele): ${linkDePrimeiroAcesso(global.__mrTokenDePrimeiroAcesso)} . Token de primeiro acesso, se preferir digitar: ${global.__mrTokenDePrimeiroAcesso}. Vale até criar o proprietário; um reinício gera outro.`,
    );
  }
  return global.__mrTokenDePrimeiroAcesso;
}

/** Na subida do servidor: se não há usuário, já deixa o token no log. */
export async function anunciarPrimeiroAcesso(): Promise<void> {
  try {
    if (await precisaDePrimeiroAcesso()) tokenDePrimeiroAcesso();
  } catch (erro) {
    log.error({ erro: (erro as Error).message }, 'não foi possível conferir se a instância já tem usuário');
  }
}

function tokenConfere(informado: string): boolean {
  const atual = global.__mrTokenDePrimeiroAcesso;
  if (!atual) return false;
  const a = Buffer.from(informado.trim());
  const b = Buffer.from(atual);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function criarProprietario(dados: { token: string; nome: string; email: string; senha: string; ip?: string | null }): Promise<{ id: string }> {
  if (!tokenConfere(dados.token)) throw new DadoRecusado('Token de primeiro acesso inválido. Se a app reiniciou, ele mudou: pegue o link novo no fim do deploy ou no log da app.');
  const criado = await criarUsuarioComSenha({ nome: dados.nome, email: dados.email, senha: dados.senha, papel: 'owner' }, async (tx) => {
    // Trava da transação: dois envios ao mesmo tempo não criam dois proprietários.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(7311)`;
    if ((await tx.user.count()) > 0) throw new DadoRecusado('Esta instância já foi configurada. Entre com a sua conta.');
  });
  global.__mrTokenDePrimeiroAcesso = null;
  await auditar({ atorId: criado.id, atorNome: dados.nome.trim(), acao: 'instancia.criada', alvo: dados.email.trim().toLowerCase(), detalhe: 'proprietário criado no primeiro acesso', ip: dados.ip ?? null });
  log.info('proprietário criado: primeiro acesso encerrado');
  return criado;
}

/** Só para os testes. */
export function esquecerTokenDePrimeiroAcesso(): void {
  global.__mrTokenDePrimeiroAcesso = null;
}
