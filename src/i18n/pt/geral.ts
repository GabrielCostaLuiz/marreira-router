// O que não é de nenhuma tela: a descrição do site, as páginas de erro e de endereço que não existe, e a troca de
// idioma das telas de entrada.
export const geral = {
  descricao: 'Roteador de IA self-hosted: um endpoint, várias contas, vários provedores.',
  idioma: 'Idioma',
  naoEncontrada: {
    titulo: 'Página não encontrada',
    texto: 'Este endereço não existe.',
    doPainel: 'Este endereço não existe no painel, ou o seu papel não tem acesso a ele.',
    irParaOInicio: 'Ir para o início',
    irParaAVisaoGeral: 'Ir para a Visão geral',
  },
  erro: {
    naPagina: 'Algo quebrou nesta página',
    naPaginaTexto: 'Tente de novo. Se continuar, recarregue a página.',
    naTela: 'Algo quebrou nesta tela',
    naTelaTexto: 'O erro foi registrado. O resto do painel continua funcionando: tente de novo ou abra outra tela pelo menu.',
    codigo: 'Código do erro:',
    tentarDeNovo: 'Tentar de novo',
    irParaAVisaoGeral: 'Ir para a Visão geral',
    // Erro no layout da raiz: a página que o mostra não recebe o idioma do servidor (ver `global-error.tsx`).
    tituloDaAba: 'Erro · Marreira Router',
    global: 'O Marreira Router não conseguiu abrir',
    globalTexto: 'Algo falhou antes de a página carregar. Tente de novo; se continuar, veja o log do servidor.',
  },
};

export type TextosGerais = typeof geral;
