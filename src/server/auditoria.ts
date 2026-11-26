// Auditoria: quem fez o quê, em quê, de onde, com o antes e o depois. Grava de forma que uma falha do banco nunca
// derrube a ação auditada (vira linha de log). Segredo nunca entra em `antes`/`depois`.
import { Prisma } from '@/generated/prisma/client';
import { logDaArea } from '@/lib/log';
import { db } from '@/server/db';

const log = logDaArea('auditoria');

export type Evento = {
  /** id do usuário do painel; null para o sistema ou para quem ainda não entrou. */
  atorId: string | null;
  atorNome: string;
  /** `login.ok`, `login.falhou`, `login.travado`, `instancia.criada`, `chave.criada`… */
  acao: string;
  alvo: string;
  detalhe?: string;
  ip?: string | null;
  antes?: unknown;
  depois?: unknown;
};

const json = (v: unknown) => (v === undefined ? undefined : v === null ? Prisma.JsonNull : (v as Prisma.InputJsonValue));

export async function auditar(e: Evento): Promise<void> {
  try {
    await db().auditLog.create({
      data: { actorId: e.atorId, actorName: e.atorNome, action: e.acao, target: e.alvo, detail: e.detalhe ?? '', ip: e.ip ?? null, before: json(e.antes), after: json(e.depois) },
    });
  } catch (erro) {
    log.error({ acao: e.acao, alvo: e.alvo, erro: (erro as Error).message }, 'não foi possível gravar a auditoria');
  }
}
