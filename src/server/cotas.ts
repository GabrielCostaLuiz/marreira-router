// Cota de uma conta: lê no provedor (pelo motor do 9router) e grava as janelas em QuotaWindow, de onde leem a
// estratégia "Cliente de cota", os medidores do provedor e o "Cotas que acabam primeiro" da Visão geral. Usada pela
// tarefa de fundo, pelo "Testar conta" e depois de um reset. Janela que o provedor deixou de informar some junto. O
// plano que o provedor informa (o `tier` do ElevenLabs, o plano do Claude) vai para a conta, e os resets de limite
// (Codex e Claude) também: leitura que não fala deles não apaga o que se sabia.
import { Prisma } from '@/generated/prisma/client';
import type { Idioma } from '@/i18n/idioma';
import { textosDoUpstream } from '@/i18n/upstream';
import type { JanelaLida } from '@/upstream';
import { lerCotaNoProvedor } from '@/upstream';
import { db } from '@/server/db';
import { garantirTokenValido, lerCredenciais } from '@/server/proxy/credenciais';

/** A leitura de cota é um GET simples: quem não responde em 20 s não segura a tarefa. */
const PRAZO_MS = 20_000;

export type CotaDaConta = { janelas: JanelaLida[] } | { semLeitura: string };

export async function atualizarCotaDaConta(contaId: string, upstreamId: string, idioma: Idioma): Promise<CotaDaConta> {
  const credenciais = await garantirTokenValido(upstreamId, contaId, await lerCredenciais(contaId));
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<never>((_, falhar) => {
    relogio = setTimeout(() => falhar(new Error(textosDoUpstream[idioma].cota.semRespostaEm(PRAZO_MS / 1000))), PRAZO_MS);
  });
  const lida = await Promise.race([lerCotaNoProvedor(upstreamId, credenciais, idioma), prazo]).finally(() => clearTimeout(relogio));
  if ('semLeitura' in lida) return lida;
  // Dois rótulos do provedor podem virar o mesmo em pt-BR ("session" e "session (5h)"): fica o mais apertado.
  const porRotulo = new Map<string, JanelaLida>();
  for (const j of lida.janelas) if ((porRotulo.get(j.rotulo)?.usadoPct ?? -1) < j.usadoPct) porRotulo.set(j.rotulo, j);
  const janelas = [...porRotulo.values()];
  await db().$transaction([
    db().quotaWindow.deleteMany({ where: { accountId: contaId, label: { notIn: janelas.map((j) => j.rotulo) } } }),
    ...janelas.map((j) =>
      db().quotaWindow.upsert({
        where: { accountId_label: { accountId: contaId, label: j.rotulo } },
        create: { accountId: contaId, label: j.rotulo, usedPct: j.usadoPct, used: j.usado, total: j.total, resetsAt: j.renovaEm },
        update: { usedPct: j.usadoPct, used: j.usado, total: j.total, resetsAt: j.renovaEm },
      }),
    ),
    ...(lida.plano || lida.resets !== undefined
      ? [
          db().account.update({
            where: { id: contaId },
            data: {
              ...(lida.plano ? { plan: lida.plano.slice(0, 80) } : {}),
              ...(lida.resets !== undefined ? { limitResets: lida.resets ?? Prisma.DbNull } : {}),
            },
          }),
        ]
      : []),
  ]);
  return { janelas };
}
