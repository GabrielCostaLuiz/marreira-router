import { describe, expect, it } from 'vitest';
import { politicaEfetiva, type NiveisDaPolitica } from './compressao';
import { esquemaCompressaoDoPedido, esquemaConfigDoProvedor, esquemaConfiguracao, esquemaOpcoesDoCombo, esquemaPoliticaHerdavel, esquemaSegurancaDaChave, type PoliticaHerdavel } from './esquemas';

const politica = (p: Partial<PoliticaHerdavel> = {}) => esquemaPoliticaHerdavel.parse(p);
const niveis = (n: Partial<NiveisDaPolitica> = {}): NiveisDaPolitica => ({
  desligadaNoPedido: false,
  chave: null,
  combo: null,
  provedor: null,
  instancia: { modo: 'desligado', perfil: 'seguro', concisa: 'desligada' },
  ...n,
});

describe('política do compressor', () => {
  it('nasce desligada em todo nível', () => {
    expect(esquemaConfiguracao.parse({}).compressao).toEqual({ modo: 'desligado', perfil: 'seguro', concisa: 'desligada' });
    const herda = { modo: 'herdar', perfil: 'herdar', concisa: 'herdar' };
    expect(esquemaSegurancaDaChave.parse({}).compressao).toEqual(herda);
    expect(esquemaConfigDoProvedor.parse({}).compressao).toEqual(herda);
    expect(esquemaOpcoesDoCombo.parse({}).compressao).toEqual(herda);
    expect(politicaEfetiva(niveis())).toEqual({ modo: 'desligado', perfil: 'seguro', concisa: 'desligada', origem: { modo: 'instancia', perfil: 'instancia', concisa: 'instancia' } });
  });

  it('o nível mais específico manda: chave > combo > provedor > instância', () => {
    const [chave, combo, provedor] = [politica({ modo: 'aplicar' }), politica({ modo: 'observar' }), politica({ modo: 'desligado' })];
    expect(politicaEfetiva(niveis({ chave, combo, provedor })).modo).toBe('aplicar');
    expect(politicaEfetiva(niveis({ chave: politica(), combo, provedor })).modo).toBe('observar');
    expect(politicaEfetiva(niveis({ chave: politica(), combo: politica(), provedor, instancia: { modo: 'aplicar', perfil: 'seguro', concisa: 'desligada' } }))).toMatchObject({
      modo: 'desligado',
      origem: { modo: 'provedor' },
    });
  });

  it('cada campo herda sozinho, e a origem diz de onde veio', () => {
    const p = politicaEfetiva(
      niveis({ chave: politica({ modo: 'aplicar' }), combo: politica({ modo: 'observar', perfil: 'agressivo' }), provedor: politica({ perfil: 'equilibrado', concisa: 'leve' }) }),
    );
    expect(p).toEqual({ modo: 'aplicar', perfil: 'agressivo', concisa: 'leve', origem: { modo: 'chave', perfil: 'combo', concisa: 'provedor' } });
  });

  it('o cabeçalho do pedido só desliga, e desliga tudo', () => {
    const tudo = { modo: 'aplicar', perfil: 'agressivo', concisa: 'forte' } as const;
    expect(politicaEfetiva(niveis({ desligadaNoPedido: true, chave: politica(tudo), instancia: tudo }))).toMatchObject({
      modo: 'desligado',
      concisa: 'desligada',
      origem: { modo: 'cabecalho', concisa: 'cabecalho' },
    });
  });

  it('o que foi gravado no registro volta igual; valor estranho não passa', () => {
    const gravado = {
      modo: 'aplicar',
      perfil: 'seguro',
      concisa: 'desligada',
      origem: { modo: 'chave', perfil: 'instancia', concisa: 'instancia' },
      antes: 10,
      depois: 4,
      etapas: { json: { blocos: 1, caracteres: 6 } },
      ms: 1.5,
      tokens: 2,
      usd: 0.001,
      estimado: false,
    };
    expect(esquemaCompressaoDoPedido.parse(gravado)).toEqual(gravado);
    expect(esquemaPoliticaHerdavel.safeParse({ modo: 'turbo' }).success).toBe(false);
  });

  it('valor que esta versão não conhece vale como herdar, sem derrubar o resto do JSON', () => {
    const chave = esquemaSegurancaDaChave.parse({ ips: ['10.0.0.0/8'], compressao: { modo: 'turbo' } });
    expect(chave).toMatchObject({ ips: ['10.0.0.0/8'], compressao: { modo: 'herdar' } });
    expect(esquemaConfiguracao.parse({ prefs: { tz: 'UTC' }, compressao: { perfil: 'x' } })).toMatchObject({ prefs: { tz: 'UTC' }, compressao: { modo: 'desligado', perfil: 'seguro' } });
  });
});
