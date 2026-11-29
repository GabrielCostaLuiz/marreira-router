// Auditoria: quem fez o quê, em quê, de onde, com o antes e o depois. Grava de forma que uma falha do banco nunca
// derrube a ação auditada (vira linha de log). Segredo nunca entra em `antes`/`depois`. O detalhe com palavra vem do
// dicionário (`detalhe: (t) => t.chave.alcance(3)`) e fica gravado no idioma da instância.
import { Prisma } from '@/generated/prisma/client';
import { textosDosDetalhes } from '@/i18n/detalhes';
import type { TextosDosDetalhes } from '@/i18n/pt/detalhes';
import { logDaArea } from '@/lib/log';
import { db } from '@/server/db';
import { idiomaDaInstancia } from '@/server/foto';

const log = logDaArea('auditoria');

export type Evento = {
  /** id do usuário do painel; null para o sistema ou para quem ainda não entrou. */
  atorId: string | null;
  /** null = ninguém entrou ainda (senha errada): grava "desconhecido". */
  atorNome: string | null;
  /** `login.ok`, `login.falhou`, `login.travado`, `instancia.criada`, `chave.criada`… */
  acao: string;
  alvo: string;
  /** Texto que não muda de idioma (nome, id) ou a frase do dicionário `detalhes`. */
  detalhe?: string | ((t: TextosDosDetalhes) => string);
  ip?: string | null;
  antes?: unknown;
  depois?: unknown;
};

const json = (v: unknown) => (v === undefined ? undefined : v === null ? Prisma.JsonNull : (v as Prisma.InputJsonValue));

export async function auditar(e: Evento): Promise<void> {
  try {
    const t = textosDosDetalhes[await idiomaDaInstancia()];
    const detalhe = typeof e.detalhe === 'function' ? e.detalhe(t) : (e.detalhe ?? '');
    await db().auditLog.create({
      data: { actorId: e.atorId, actorName: e.atorNome ?? t.desconhecido, action: e.acao, target: e.alvo, detail: detalhe, ip: e.ip ?? null, before: json(e.antes), after: json(e.depois) },
    });
  } catch (erro) {
    log.error({ acao: e.acao, alvo: e.alvo, erro: (erro as Error).message }, 'não foi possível gravar a auditoria');
  }
}
