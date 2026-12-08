// O objeto que o diálogo de conectar manda ao servidor tem de passar pelo MESMO esquema que o servidor aplica. Em 01/12/2026
// `maxSimultaneas` virou obrigatório no esquema e o diálogo não o mandava: toda conexão por chave (OpenRouter, ZAI, Qwen…)
// voltava "pedidos simultâneos: obrigatório". A ação recebe `unknown`, então o compilador não via; este teste vê.
import { describe, expect, it } from 'vitest';
import { esquemaNovaConta } from '@/server/painel/provedores';
import { contaDoFormulario, lista, numeroOuNulo } from './conta-do-formulario';

const formulario = (campos: Record<string, string>) => new Map(Object.entries(campos)) as unknown as Pick<FormData, 'get'> & { get(nome: string): string | null };
const comum = { alias: 'principal', rotulo: 'Conta principal', etiquetas: 'time, dev', teto: '' };

describe('o que o diálogo de conectar manda', () => {
  it('chave de API: passa pelo esquema do servidor, sem limite de simultâneas', () => {
    const conta = contaDoFormulario(formulario({ ...comum, chave: 'sk-or-v1-abcdefgh1234' }), 'chave', false);
    const lido = esquemaNovaConta.parse(conta);
    expect(lido).toMatchObject({ alias: 'principal', etiquetas: ['time', 'dev'], peso: 100, tetoMensalUsd: null, maxSimultaneas: 0, credencial: { tipo: 'chave', valor: 'sk-or-v1-abcdefgh1234' } });
  });

  it('com teto mensal, vírgula decimal vira número', () => {
    const conta = contaDoFormulario(formulario({ ...comum, chave: 'sk-or-v1-abcdefgh1234', teto: '12,5' }), 'chave', false);
    expect(esquemaNovaConta.parse(conta).tetoMensalUsd).toBe(12.5);
  });

  it('servidor local e sem credencial também passam', () => {
    const local = contaDoFormulario(formulario({ ...comum, url: ' http://127.0.0.1:11434 ' }), 'servidor-local', false);
    expect(esquemaNovaConta.parse(local).credencial).toEqual({ tipo: 'servidor-local', url: 'http://127.0.0.1:11434' });
    const livre = contaDoFormulario(formulario({ ...comum }), 'sem-credencial', false);
    expect(esquemaNovaConta.parse(livre).credencial).toEqual({ tipo: 'sem-credencial' });
  });

  it('provedor compatível sem chave conecta sem credencial; com chave, com ela', () => {
    expect(esquemaNovaConta.parse(contaDoFormulario(formulario({ ...comum, chave: '' }), 'chave', true)).credencial).toEqual({ tipo: 'sem-credencial' });
    expect(esquemaNovaConta.parse(contaDoFormulario(formulario({ ...comum, chave: 'chave-comprida-1' }), 'chave', true)).credencial).toEqual({ tipo: 'chave', valor: 'chave-comprida-1' });
  });

  it('o objeto de antes do conserto (sem maxSimultaneas) era recusado: a mensagem que o painel mostrava', () => {
    const { maxSimultaneas, ...antigo } = contaDoFormulario(formulario({ ...comum, chave: 'sk-or-v1-abcdefgh1234' }), 'chave', false);
    expect(maxSimultaneas).toBe(0);
    const r = esquemaNovaConta.safeParse(antigo);
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues.map((i) => i.path.join('.'))).toEqual(['maxSimultaneas']);
  });
});

describe('ajudantes do formulário', () => {
  it('lista separa, apara e descarta o vazio', () => {
    expect(lista(' a, b ,, c ', /,/)).toEqual(['a', 'b', 'c']);
    expect(lista('x\ny, z', /[\n,]/)).toEqual(['x', 'y', 'z']);
  });
  it('numeroOuNulo: vazio é nulo, vírgula vira ponto', () => {
    expect(numeroOuNulo(null)).toBeNull();
    expect(numeroOuNulo('  ')).toBeNull();
    expect(numeroOuNulo('3,5')).toBe(3.5);
  });
});
