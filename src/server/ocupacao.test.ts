import { beforeEach, describe, expect, it } from 'vitest';
import { ocuparConta, pedidosEmCurso, zerarOcupacao } from './ocupacao';

beforeEach(zerarOcupacao);

describe('vagas da conta', () => {
  it('pega vagas até o teto e recusa a seguinte', () => {
    const a = ocuparConta('c1', 2);
    const b = ocuparConta('c1', 2);
    expect(a && b).toBeTruthy();
    expect(pedidosEmCurso('c1')).toBe(2);
    expect(ocuparConta('c1', 2)).toBeNull();
    expect(pedidosEmCurso('c1')).toBe(2);
  });

  it('liberar devolve a vaga, e liberar duas vezes só conta uma', () => {
    const a = ocuparConta('c1', 1)!;
    const b = ocuparConta('c1', 5)!; // outro pedido com outro teto na mesma conta (o teto foi editado no meio)
    expect(pedidosEmCurso('c1')).toBe(2);
    a();
    a();
    expect(pedidosEmCurso('c1')).toBe(1);
    b();
    expect(pedidosEmCurso('c1')).toBe(0);
    expect(ocuparConta('c1', 1)).toBeTruthy();
  });

  it('sem teto (0) sempre pega a vaga, e cada conta tem a sua contagem', () => {
    for (let i = 0; i < 20; i++) expect(ocuparConta('c1', 0)).toBeTruthy();
    expect(pedidosEmCurso('c1')).toBe(20);
    expect(ocuparConta('c2', 1)).toBeTruthy();
    expect(pedidosEmCurso('c2')).toBe(1);
  });
});
