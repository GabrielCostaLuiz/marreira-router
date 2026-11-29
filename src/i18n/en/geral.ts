import type { TextosGerais } from '../pt/geral';

export const geral = {
  descricao: 'Self-hosted AI router: one endpoint, many accounts, many providers.',
  idioma: 'Language',
  naoEncontrada: {
    titulo: 'Page not found',
    texto: 'This address does not exist.',
    doPainel: 'This address does not exist in the panel, or your role has no access to it.',
    irParaOInicio: 'Go to the start',
    irParaAVisaoGeral: 'Go to Overview',
  },
  erro: {
    naPagina: 'Something broke on this page',
    naPaginaTexto: 'Try again. If it keeps happening, reload the page.',
    naTela: 'Something broke on this screen',
    naTelaTexto: 'The error was logged. The rest of the panel keeps working: try again or open another screen from the menu.',
    codigo: 'Error code:',
    tentarDeNovo: 'Try again',
    irParaAVisaoGeral: 'Go to Overview',
    tituloDaAba: 'Error · Marreira Router',
    global: 'Marreira Router could not open',
    globalTexto: 'Something failed before the page loaded. Try again; if it keeps happening, check the server log.',
  },
} satisfies TextosGerais;
