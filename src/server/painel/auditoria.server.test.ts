// Registro de auditoria contra o Postgres de teste: filtro por assunto (prefixo da ação) e pessoa, páginas de 50 pelo
// cursor e o CSV com os mesmos filtros.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditar } from '@/server/auditoria';
import { db } from '@/server/db';
import { invalidarFoto } from '@/server/foto';
import { auditoriaEmCsv, filtrosDaAuditoria, ITENS_POR_PAGINA, listarAuditoria } from './auditoria';

const AGORA = Date.now();

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "AuditLog" RESTART IDENTITY CASCADE');
  await db().auditLog.createMany({
    data: [
      ...Array.from({ length: ITENS_POR_PAGINA + 5 }, (_, i) => ({ at: new Date(AGORA - i * 60_000), actorName: 'Paulo', action: 'conta.pausada', target: `cc@c${i}`, ip: '10.0.0.1', before: { status: 'ok' }, after: { status: 'paused' } })),
      { at: new Date(AGORA - 3_600_000 * 5), actorName: 'Ana', action: 'chave.criada', target: 'notebook', detail: '=SOMA(1)' },
      { at: new Date(AGORA - 3_600_000 * 6), actorName: 'Ana', action: 'login.ok', target: 'ana@exemplo.com' },
    ],
  });
});

afterAll(async () => {
  await db().$disconnect();
});

describe('registro de auditoria', () => {
  it('página de 50, do mais novo ao mais antigo, com o cursor da seguinte', async () => {
    const p1 = await listarAuditoria(filtrosDaAuditoria({}), 'pt-BR');
    expect(p1.itens).toHaveLength(ITENS_POR_PAGINA);
    expect(p1.itens[0]).toMatchObject({ quem: 'Paulo', acao: 'conta.pausada', rotulo: 'Pausou uma conta', alvo: 'cc@c0' });
    expect(p1.pessoas).toEqual(['Ana', 'Paulo']);
    const p2 = await listarAuditoria(filtrosDaAuditoria({ antes: p1.proximo! }), 'pt-BR');
    expect(p2.itens.map((i) => i.alvo)).toEqual(['cc@c50', 'cc@c51', 'cc@c52', 'cc@c53', 'cc@c54', 'notebook', 'ana@exemplo.com']);
    expect(p2.proximo).toBeNull();
  });

  it('filtra por assunto (prefixo da ação) e por pessoa; assunto desconhecido vira "tudo"', async () => {
    expect((await listarAuditoria(filtrosDaAuditoria({ assunto: 'acesso' }), 'pt-BR')).itens.map((i) => i.acao)).toEqual(['login.ok']);
    // Assunto que não existe (inclusive nome herdado de Object, que passava no `in` e dava 500) = sem filtro.
    expect(filtrosDaAuditoria({ assunto: 'constructor' }).assunto).toBeNull();
    expect(filtrosDaAuditoria({ assunto: 'inexistente' }).assunto).toBeNull();
    expect((await listarAuditoria(filtrosDaAuditoria({ pessoa: 'Ana' }), 'pt-BR')).itens).toHaveLength(2);
    expect(filtrosDaAuditoria({ assunto: 'qualquer' }).assunto).toBeNull();
  });

  it('CSV com os filtros, rótulo em pt-BR e fórmula de planilha neutralizada', async () => {
    const csv = await auditoriaEmCsv(filtrosDaAuditoria({ pessoa: 'Ana' }), 'pt-BR');
    const linhas = csv.split('\n');
    expect(linhas[0]).toBe('quando,quem,acao,o_que,alvo,detalhe,ip,antes,depois');
    expect(linhas).toHaveLength(3);
    expect(linhas[1]).toContain("Criou uma chave de API,notebook,'=SOMA(1)");
  });

  it('o detalhe fica no idioma da instância; quem não entrou é "desconhecido"', async () => {
    const antes = await db().settings.findUnique({ where: { id: 1 } });
    await db().settings.upsert({ where: { id: 1 }, create: { id: 1, data: { prefs: { idioma: 'en' } } }, update: { data: { prefs: { idioma: 'en' } } } });
    invalidarFoto();
    await auditar({ atorId: null, atorNome: null, acao: 'login.falhou', alvo: 'Dono', detalhe: (t) => t.acesso.senhaErrada(1, 5) });
    expect(await db().auditLog.findFirstOrThrow({ where: { action: 'login.falhou', target: 'Dono' } })).toMatchObject({ actorName: 'unknown', detail: 'wrong password (1 of 5)' });
    // A configuração é de todos os testes: volta como estava.
    if (antes) await db().settings.update({ where: { id: 1 }, data: { data: antes.data as object } });
    else await db().settings.delete({ where: { id: 1 } });
    invalidarFoto();
  });
});
