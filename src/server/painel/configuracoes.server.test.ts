// Configurações contra o Postgres de teste: gravar mescla só a parte editada, o proxy enxerga na hora, a auditoria leva
// antes e depois, e os limites da tela valem.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '@/server/db';
import { obterFoto } from '@/server/foto';
import type { Ator } from './acao';
import { dadosDasConfiguracoes, definirPreferenciasDaInstancia, esquemaGeral, esquemaPadroes, salvarCompressao, salvarGeral, salvarPadroes } from './configuracoes';

const ator: Ator = { id: 'u1', nome: 'Paulo', email: 'p@x', papel: 'owner', ip: '127.0.0.1' } as Ator;

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "AuditLog", "Settings" RESTART IDENTITY CASCADE');
  // Uma chave que a tela não edita precisa sobreviver às gravações.
  await db().settings.create({ data: { id: 1, data: { defaults: { backoffBaseS: 7 } } } });
});

afterAll(async () => {
  await db().$disconnect();
});

describe('configurações', () => {
  it('lê os padrões quando nada foi gravado', async () => {
    const d = await dadosDasConfiguracoes();
    expect(d.geral).toEqual({ idioma: 'pt-BR', fuso: 'America/Manaus', retencaoDias: 14, travaApos: 5 });
    expect(d.padroes).toEqual({ estrategia: 'quota', timeoutS: 90, esperaMaximaMin: 30, keepAliveS: 15 });
    expect(d.fusos.brasil[0]).toBe('America/Manaus');
    expect(d.postgres).toMatch(/^\d+/);
  });

  it('gravar a parte geral e os padrões não apaga o resto; o proxy enxerga na hora', async () => {
    await salvarGeral(esquemaGeral.parse({ idioma: 'en', fuso: 'America/Sao_Paulo', retencaoDias: 30, travaApos: 8 }), ator);
    await salvarPadroes(esquemaPadroes.parse({ estrategia: 'round-robin', timeoutS: 120, esperaMaximaMin: 60, keepAliveS: 10 }), ator);
    const linha = await db().settings.findUnique({ where: { id: 1 } });
    expect(linha?.data).toMatchObject({ security: { retentionDays: 30, lockoutAfter: 8 }, prefs: { tz: 'America/Sao_Paulo', idioma: 'en' }, defaults: { backoffBaseS: 7, strategy: 'round-robin', timeoutS: 120, cooldownMaxMin: 60, keepAliveS: 10 } });
    const { foto } = await obterFoto();
    expect(foto.padroes).toMatchObject({ estrategia: 'round-robin', timeoutS: 120, fuso: 'America/Sao_Paulo' });
    const audit = await db().auditLog.findFirst({ where: { action: 'configuracoes.padroes' } });
    expect(audit?.before).toMatchObject({ estrategia: 'quota' });
    expect(audit?.after).toMatchObject({ estrategia: 'round-robin' });
  });

  it('idioma e fuso da instância (gravados no primeiro acesso) mudam sem tocar no resto, e a foto enxerga', async () => {
    await definirPreferenciasDaInstancia({ idioma: 'en', fuso: 'Europe/Lisbon' });
    expect((await obterFoto()).configuracao.prefs).toMatchObject({ idioma: 'en', tz: 'Europe/Lisbon' });
    // Fuso que o navegador não disse, ou que não existe: fica o que estava.
    await definirPreferenciasDaInstancia({ idioma: 'pt-BR', fuso: 'America/Sao_Paulo' });
    await definirPreferenciasDaInstancia({ idioma: 'pt-BR', fuso: 'Marte/Olympus' });
    await definirPreferenciasDaInstancia({ idioma: 'pt-BR', fuso: null });
    const linha = await db().settings.findUnique({ where: { id: 1 } });
    expect(linha?.data).toMatchObject({ prefs: { tz: 'America/Sao_Paulo', idioma: 'pt-BR' }, security: { retentionDays: 30 }, defaults: { backoffBaseS: 7, timeoutS: 120 } });
    expect((await obterFoto()).configuracao.prefs.idioma).toBe('pt-BR');
  });

  it('a economia de tokens grava à parte, e as outras gravações não a derrubam', async () => {
    await salvarCompressao({ modo: 'observar', perfil: 'equilibrado', concisa: 'leve' }, ator);
    await salvarGeral(esquemaGeral.parse({ idioma: 'pt-BR', fuso: 'America/Sao_Paulo', retencaoDias: 30, travaApos: 8 }), ator);
    await salvarPadroes(esquemaPadroes.parse({ estrategia: 'quota', timeoutS: 120, esperaMaximaMin: 60, keepAliveS: 10 }), ator);
    expect((await obterFoto()).configuracao.compressao).toEqual({ modo: 'observar', perfil: 'equilibrado', concisa: 'leve' });
    const audit = await db().auditLog.findFirst({ where: { action: 'configuracoes.compressao' } });
    expect(audit?.before).toMatchObject({ modo: 'desligado' });
    expect(audit?.after).toMatchObject({ modo: 'observar', perfil: 'equilibrado' });
  });

  it('recusa fuso desconhecido e limites fora da régua', () => {
    expect(() => esquemaGeral.parse({ idioma: 'pt-BR', fuso: 'Marte/Olympus', retencaoDias: 14, travaApos: 5 })).toThrow(/fuso/);
    expect(() => esquemaGeral.parse({ idioma: 'pt-BR', fuso: 'UTC', retencaoDias: 3, travaApos: 5 })).toThrow(/7 e 365/);
    expect(() => esquemaGeral.parse({ idioma: 'klingon', fuso: 'UTC', retencaoDias: 14, travaApos: 5 })).toThrow(/idioma/);
    expect(() => esquemaPadroes.parse({ estrategia: 'quota', timeoutS: 2, esperaMaximaMin: 30, keepAliveS: 15 })).toThrow(/5 e 1800/);
  });
});
