import { describe, expect, it } from 'vitest';
import { nomeDoBanco, urlDoBancoDeTeste } from './banco-de-teste';

describe('urlDoBancoDeTeste', () => {
  it('acrescenta _teste ao nome do banco e mantém o resto', () => {
    expect(urlDoBancoDeTeste('postgresql://mrouter@127.0.0.1:55440/mrouter')).toBe('postgresql://mrouter@127.0.0.1:55440/mrouter_teste');
  });

  it('não duplica o sufixo', () => {
    expect(nomeDoBanco(urlDoBancoDeTeste('postgresql://u@h:1/mrouter_teste'))).toBe('mrouter_teste');
  });

  it('preserva parâmetros da URL', () => {
    expect(urlDoBancoDeTeste('postgresql://u:s@h:1/app?sslmode=disable')).toBe('postgresql://u:s@h:1/app_teste?sslmode=disable');
  });

  it('recusa URL sem nome de banco', () => {
    expect(() => urlDoBancoDeTeste('postgresql://u@h:1/')).toThrow(/sem nome de banco/);
  });
});
