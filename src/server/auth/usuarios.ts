// Criação de usuário do painel pelo servidor (o cadastro público do better-auth está desligado): primeiro acesso,
// seed de desenvolvimento e, depois, convite. A senha passa pela mesma régua da tela e vira hash pelo próprio
// better-auth, então o login dele confere sem adaptação.
import { randomUUID } from 'node:crypto';
import type { Papel } from '@/generated/prisma/client';
import { login, type CodigoDeRecusa } from '@/i18n/pt/login';
import { problemaDaSenha } from '@/lib/senha';
import { db } from '@/server/db';
import { auth } from './index';

/**
 * Dado que a pessoa mandou e o servidor recusa. Leva o CÓDIGO do motivo: a ação monta o texto no idioma de quem pediu
 * (`recusas`, em `src/i18n/pt/login.ts`). `message` fica em pt-BR, para o log e para quem roda um script.
 */
export class DadoRecusado extends Error {
  constructor(
    readonly codigo: CodigoDeRecusa,
    mensagem: string = recusas[codigo],
  ) {
    super(mensagem);
  }
}

const { recusas } = login;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type NovoUsuario = { nome: string; email: string; senha: string; papel: Papel };

/**
 * Valida e devolve os dados normalizados (ou lança `DadoRecusado` com a mensagem para a tela). `semReguaDeForca` só
 * para o seed de desenvolvimento (que se recusa a rodar fora de banco local): a senha de seed do cofre é anterior à
 * régua de 12 caracteres.
 */
export function validarNovoUsuario(u: NovoUsuario, opcoes: { semReguaDeForca?: boolean } = {}): NovoUsuario {
  const nome = u.nome.trim();
  const email = u.email.trim().toLowerCase();
  if (nome.length < 2) throw new DadoRecusado('nome');
  if (!EMAIL.test(email)) throw new DadoRecusado('email');
  if (opcoes.semReguaDeForca) {
    // Só o seed de desenvolvimento passa por aqui: a mensagem é para quem roda o script.
    if (u.senha.length < 8) throw new DadoRecusado('senhaCurta', 'Use pelo menos 8 caracteres.');
    return { ...u, nome, email };
  }
  const problema = problemaDaSenha(u.senha, email);
  if (problema) throw new DadoRecusado(problema);
  return { ...u, nome, email };
}

/**
 * Cria usuário + credencial de senha. `dentroDe` recebe a transação para quem precisa de trava (primeiro acesso).
 * O hash sai ANTES da transação: o scrypt é lento e não deve segurar a trava.
 */
export async function criarUsuarioComSenha(
  dados: NovoUsuario,
  dentroDe?: (tx: Parameters<Parameters<ReturnType<typeof db>['$transaction']>[0]>[0]) => Promise<void>,
  opcoes: { semReguaDeForca?: boolean } = {},
): Promise<{ id: string }> {
  const u = validarNovoUsuario(dados, opcoes);
  const contexto = await auth().$context;
  const hash = await contexto.password.hash(u.senha);
  const id = randomUUID();
  await db().$transaction(async (tx) => {
    if (dentroDe) await dentroDe(tx);
    if (await tx.user.findUnique({ where: { email: u.email }, select: { id: true } })) throw new DadoRecusado('emailEmUso');
    await tx.user.create({ data: { id, name: u.nome, email: u.email, emailVerified: true, role: u.papel } });
    await tx.authAccount.create({ data: { id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: hash } });
  });
  return { id };
}
