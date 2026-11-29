import { describe, expect, it } from 'vitest';
import { escolherIdioma, idiomaDoNavegador, idiomaValido } from './idioma';

describe('idiomaDoNavegador', () => {
  it('pega o primeiro idioma nosso na ordem de preferência', () => {
    expect(idiomaDoNavegador('pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7')).toBe('pt-BR');
    expect(idiomaDoNavegador('en-US,en;q=0.9,pt-BR;q=0.8')).toBe('en');
    expect(idiomaDoNavegador('en-GB')).toBe('en');
    // Português de Portugal é atendido pelo português que temos.
    expect(idiomaDoNavegador('pt-PT,pt;q=0.9')).toBe('pt-BR');
  });

  it('respeita o peso, não a posição, e ignora o que não temos', () => {
    expect(idiomaDoNavegador('en;q=0.5, pt-BR;q=0.9')).toBe('pt-BR');
    expect(idiomaDoNavegador('es-ES,es;q=0.9,en;q=0.3')).toBe('en');
    expect(idiomaDoNavegador('fr-FR, de;q=0.8')).toBeNull();
    // q=0 quer dizer "este não": cai no próximo.
    expect(idiomaDoNavegador('en;q=0, pt;q=0.2')).toBe('pt-BR');
    expect(idiomaDoNavegador('en;q=0')).toBeNull();
  });

  it('cabeçalho ausente, vazio ou malformado não decide nada', () => {
    expect(idiomaDoNavegador(null)).toBeNull();
    expect(idiomaDoNavegador('')).toBeNull();
    expect(idiomaDoNavegador('*')).toBeNull();
    expect(idiomaDoNavegador(';;;,,,q=')).toBeNull();
    expect(idiomaDoNavegador('en;q=abc')).toBeNull();
  });
});

describe('escolherIdioma', () => {
  it('a escolha da pessoa vence o navegador, que vence a instância', () => {
    expect(escolherIdioma({ cookie: 'en', acceptLanguage: 'pt-BR', instancia: 'pt-BR' })).toBe('en');
    expect(escolherIdioma({ cookie: null, acceptLanguage: 'en-US,en;q=0.9', instancia: 'pt-BR' })).toBe('en');
    expect(escolherIdioma({ acceptLanguage: 'fr-FR', instancia: 'en' })).toBe('en');
    expect(escolherIdioma({})).toBe('pt-BR');
  });

  it('valor estranho no cookie ou na instância é ignorado', () => {
    expect(escolherIdioma({ cookie: 'constructor', acceptLanguage: 'en' })).toBe('en');
    expect(escolherIdioma({ cookie: 'EN', instancia: 'klingon' })).toBe('pt-BR');
    expect(idiomaValido('pt-BR')).toBe(true);
    expect(idiomaValido('pt')).toBe(false);
    expect(idiomaValido(undefined)).toBe(false);
  });
});
