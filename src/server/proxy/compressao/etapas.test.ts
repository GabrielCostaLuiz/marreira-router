// As etapas: o que cada uma tira, e o que nenhuma pode mudar.
import { beforeEach, describe, expect, it } from 'vitest';
import { jsonMinificado, linhasRepetidas, semAnsi } from './etapas';
import { bytesNoCache, chaveDoBloco, esvaziarCache, guardarNoCache, lerDoCache, LIMITE_EM_BYTES } from './lru';

const ESC = '\x1b';

describe('semAnsi', () => {
  it('tira cor, título de janela e controle de cursor', () => {
    expect(semAnsi(`${ESC}[31merro${ESC}[0m ${ESC}]0;título${ESC}\\ok ${ESC}[2K${ESC}[1Afim`)).toBe('erro ok fim');
  });
  it('barra de progresso redesenhada: fica o último quadro', () => {
    expect(semAnsi('baixando\n 10% [=>   ]\r 50% [==> ]\r100% [====]\nfim')).toBe('baixando\n100% [====]\nfim');
    expect(semAnsi('⠋ instalando\r⠙ instalando\r✔ instalado')).toBe('✔ instalado');
  });
  it('`\\r` que não é progresso fica: quebra de linha do Windows e de arquivo antigo', () => {
    expect(semAnsi('a\r\nb\r\n')).toBeNull();
    expect(semAnsi('primeira\rsegunda\rterceira')).toBeNull();
  });
  it('o endereço de um link do terminal (OSC 8) não some', () => {
    expect(semAnsi(`${ESC}]8;;https://exemplo.com${ESC}\\link${ESC}]8;;${ESC}\\`)).toBeNull();
  });
  it('texto comum: nada a fazer', () => {
    expect(semAnsi('texto [31m sem escape')).toBeNull();
  });
});

describe('jsonMinificado', () => {
  it('tira o espaço entre os elementos e preserva número, texto e chave repetida', () => {
    const cru = '{\n  "id": 12345678901234567890,\n  "v": 1.0, "e": 1e400, "n": -0,\n  "id": 2,\n  "t": "  dois  espaços\\n  e \\"aspas\\" \\\\",\n  "l": [ 1, [ ], { } ]\n}\n';
    expect(jsonMinificado(cru)).toBe('{"id":12345678901234567890,"v":1.0,"e":1e400,"n":-0,"id":2,"t":"  dois  espaços\\n  e \\"aspas\\" \\\\","l":[1,[],{}]}');
  });
  it('o que não é JSON válido fica intocado', () => {
    for (const texto of ['{ a: 1 }', '{"a": 1} e mais texto', '[1, 2', '// {"a":1}', '"texto"', '42', '', '{"a": 1}\n{"b": 2}']) expect(jsonMinificado(texto)).toBeNull();
  });
  it('propriedade: interpreta igual ao original, com qualquer conteúdo', () => {
    let semente = 7;
    const sorteio = (n: number) => ((semente = (Math.imul(semente, 1_103_515_245) + 12_345) & 0x7fffffff) >>> 12) % n;
    const valor = (p: number): unknown => {
      const tipo = sorteio(p > 3 ? 4 : 6);
      if (tipo === 0) return sorteio(1e6) / 7;
      if (tipo === 1) return ['a  b', 'aspas " e \\ barra', 'quebra\n\tde linha', '😀 ação', '{"x": 1}', ''][sorteio(6)];
      if (tipo === 2) return sorteio(2) === 0;
      if (tipo === 3) return null;
      if (tipo === 4) return Array.from({ length: sorteio(5) }, () => valor(p + 1));
      return Object.fromEntries(Array.from({ length: sorteio(5) }, (_, i) => [`chave ${i}\n"`, valor(p + 1)]));
    };
    for (let i = 0; i < 300; i++) {
      const v = [valor(0), { a: valor(0) }];
      const bonito = JSON.stringify(v, null, sorteio(2) ? 2 : '\t');
      expect(JSON.parse(jsonMinificado(bonito)!)).toEqual(v);
      expect(jsonMinificado(bonito)).toBe(JSON.stringify(v));
    }
  });
});

describe('linhasRepetidas', () => {
  it('colapsa a repetição e diz quantas eram', () => {
    expect(linhasRepetidas(['a', ...Array(40).fill('aviso: descontinuado'), 'b'].join('\n'))).toBe('a\naviso: descontinuado\n[previous line repeated 39 more times]\nb');
  });
  it('repetição que não paga a marca fica como veio', () => {
    expect(linhasRepetidas('x\nx\nx\n\n\n\ny')).toBeNull();
    expect(linhasRepetidas('a\nb\na\nb')).toBeNull();
  });
});

describe('cache por bytes', () => {
  beforeEach(esvaziarCache);

  it('o menos usado sai primeiro, e o teto em bytes vale', () => {
    const bloco = (n: number) => ({ texto: 'x'.repeat(n), etapas: [] });
    const mega = 1024 * 1024;
    const chaves = Array.from({ length: 30 }, (_, i) => chaveDoBloco('p', String(i)));
    for (const c of chaves.slice(0, 10)) guardarNoCache(c, bloco(mega));
    expect(lerDoCache(chaves[0]!)).toBeDefined();
    for (const c of chaves.slice(10, 14)) guardarNoCache(c, bloco(mega));
    expect(bytesNoCache()).toBeLessThanOrEqual(LIMITE_EM_BYTES);
    expect(lerDoCache(chaves[0]!)).toBeDefined();
    expect(lerDoCache(chaves[1]!)).toBeUndefined();
  });

  it('guardar de novo a mesma chave não soma duas vezes; bloco enorme não entra', () => {
    const c = chaveDoBloco('p', 'a');
    guardarNoCache(c, null);
    const antes = bytesNoCache();
    guardarNoCache(c, null);
    expect(bytesNoCache()).toBe(antes);
    expect(lerDoCache(c)).toBeNull();
    guardarNoCache(c, { texto: 'x'.repeat(LIMITE_EM_BYTES), etapas: [] });
    expect(lerDoCache(c)).toBeUndefined();
    expect(bytesNoCache()).toBe(0);
  });

  it('a chave separa perfil e texto', () => {
    expect(chaveDoBloco('1|seguro|', 'x')).not.toBe(chaveDoBloco('1|agressivo|', 'x'));
    expect(chaveDoBloco('1', 'x')).toBe(chaveDoBloco('1', 'x'));
  });
});
