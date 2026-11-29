// A mensagem de uma validação no idioma pedido: a própria do esquema (pelo código de que ela veio), a padrão do Zod (pelo
// código do problema) e o caminho do campo com o nome que a pessoa conhece.
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { validacao as en } from '@/i18n/en/validacao';
import { validacao as pt } from '@/i18n/pt/validacao';
import { regra, textoDoProblema } from './validacao';

function problema(esquema: z.ZodType, valor: unknown) {
  const r = esquema.safeParse(valor);
  if (r.success) throw new Error('devia ter recusado');
  return r.error.issues[0]!;
}
const nosDois = (esquema: z.ZodType, valor: unknown) => {
  const p = problema(esquema, valor);
  return [textoDoProblema(p, 'pt-BR'), textoDoProblema(p, 'en')];
};

describe('mensagem própria', () => {
  it('nasce em português no erro e sai no idioma pedido', () => {
    const esquema = z.object({ nome: z.string().min(1, regra('nomeDaChave')) });
    expect(problema(esquema, { nome: '' }).message).toBe('dê um nome à chave');
    expect(nosDois(esquema, { nome: '' })).toEqual(['nome: dê um nome à chave', 'name: give the key a name']);
  });

  it('com parâmetros', () => {
    const esquema = z.object({ estagios: z.array(z.object({ tentativas: z.number().max(6, regra('entre', { min: 1, max: 6 })) })) });
    expect(nosDois(esquema, { estagios: [{ tentativas: 1 }, { tentativas: 9 }] })).toEqual(['estágio 2 › tentativas: entre 1 e 6', 'stage 2 › attempts: between 1 and 6']);
  });

  it('sem campo (o problema é do valor inteiro)', () => {
    expect(nosDois(z.string().min(1, regra('informeOModelo')), '')).toEqual(['Informe o modelo.', 'Enter the model.']);
  });

  it('duas regras não escrevem a mesma frase (uma apagaria de onde a outra veio)', () => {
    const fixas = Object.values(pt.regras).filter((t): t is string => typeof t === 'string');
    expect(new Set(fixas).size).toBe(fixas.length);
  });
});

describe('limite sem mensagem própria (o texto em inglês do Zod)', () => {
  it.each([
    ['texto longo', z.string().max(60), 'x'.repeat(61), 'no máximo 60 caracteres', 'at most 60 characters'],
    ['texto vazio', z.string().min(1), '', 'não pode ficar em branco', 'cannot be blank'],
    ['texto curto', z.string().min(8), 'abc', 'mínimo de 8 caracteres', 'at least 8 characters'],
    ['número baixo', z.number().min(5), 1, 'o mínimo é 5', 'the minimum is 5'],
    ['número alto', z.number().max(5), 9, 'o máximo é 5', 'the maximum is 5'],
    ['não inteiro', z.number().int(), 1.5, 'use um número inteiro', 'use a whole number'],
    ['lista vazia', z.array(z.string()).min(1), [], 'escolha pelo menos um', 'choose at least one'],
    ['lista grande', z.array(z.number()).max(1), [1, 2], 'no máximo 1', 'at most 1'],
    ['tipo errado', z.number(), 'a', 'valor inválido', 'invalid value'],
    ['opção', z.enum(['a', 'b']), 'c', 'opção desconhecida', 'unknown option'],
    ['literal', z.literal('a'), 'c', 'opção desconhecida', 'unknown option'],
    ['formato', z.string().regex(/^a/), 'b', 'formato inválido', 'invalid format'],
    ['e-mail', z.email(), 'x', 'formato inválido', 'invalid format'],
    ['união', z.union([z.literal(1), z.literal(2)]), 3, 'valor inválido', 'invalid value'],
  ])('%s', (_nome, esquema, valor, emPt, emEn) => {
    expect(nosDois(esquema as z.ZodType, valor)).toEqual([emPt, emEn]);
  });

  it('campo que falta é obrigatório; o nome do campo que não está no dicionário sai como é', () => {
    expect(nosDois(z.object({ nome: z.string() }), {})).toEqual(['nome: obrigatório', 'name: required']);
    expect(nosDois(z.object({ naoExiste: z.string() }), {})).toEqual(['naoExiste: obrigatório', 'naoExiste: required']);
    // Nome herdado de Object.prototype não vira rótulo.
    expect(nosDois(z.object({ constructor: z.string() }), { constructor: 1 })[0]).toBe('constructor: valor inválido');
  });

  it('campo a mais', () => {
    expect(nosDois(z.strictObject({ a: z.string() }), { a: 'x', b: 1 })).toEqual(['campo que não existe: b', 'field that does not exist: b']);
  });
});

it('os dois idiomas nomeiam os mesmos campos', () => {
  expect(Object.keys(en.campos)).toEqual(Object.keys(pt.campos));
});
