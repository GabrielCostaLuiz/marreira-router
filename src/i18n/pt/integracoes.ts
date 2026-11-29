// Tela de Integrações (`src/app/(painel)/integracoes/`): o atalho da skill, as duas seções de ferramentas, o cartão de cada
// uma e a gaveta que gera o perfil. O cabeçalho mora em `cabecalhos.ts`; os botões de sempre, em `comum.ts`. O texto dos
// passos (título, explicação, onde colar) é de `src/i18n/pt/perfis.ts`.
export const integracoes = {
  skill: 'Skill para agentes de IA',

  grupos: {
    terminal: 'Ferramentas de terminal',
    editores: 'Editores e extensões',
  },

  /** A linha de cada cartão, pelo tipo da ferramenta. */
  moldura: {
    perfil: 'Perfil isolado: pasta própria e um comando para abrir.',
    colar: 'Endereço, chave e modelo para colar na tela dela.',
  },

  cartao: {
    gerarPerfil: 'Gerar perfil',
    verOQueColar: 'Ver o que colar',
  },

  gaveta: {
    tituloDoPerfil: (nome: string) => `Perfil do ${nome}`,
    tituloDeConfigurar: (nome: string) => `Configurar o ${nome}`,
    formato: (formato: string) => `Formato ${formato}`,
    semChave: 'Nenhuma chave ativa.',
    semChaveTexto: 'A ferramenta entra no roteador com uma chave de API.',
    criarChave: 'Criar uma chave',
    chave: 'Chave usada pela ferramenta',
    chaveDica: 'Prefira uma chave por ferramenta: dá para revogar uma sem derrubar as outras.',
    modelo: 'Modelo padrão',
    modeloDica: 'Combo, modelo virtual ou modelo que a chave libera.',
    modeloRapido: 'Modelo das tarefas de fundo',
    omesmoDoPadrao: 'o mesmo do padrão',
    modeloRapidoDica: 'Título da sessão e resumos; um modelo barato basta.',
    terminal: 'Terminal',
    criaArquivo: (arquivo: string) => `Cria ${arquivo}`,
    configuracao: 'Configuração',
    /** A chave de exemplo dos passos, enquanto nenhuma está escolhida: o prefixo real e as reticências. */
    chaveDeExemplo: 'mr_live_…',
    nadaGlobal: 'Nada global muda.',
    chaveMascarada: 'A chave aparece mascarada.',
    nadaGlobalTexto: 'A configuração da ferramenta continua a sua; o perfil mora numa pasta própria em ~/.marreira. Para desfazer, apague a pasta. A chave é digitada no terminal e fica num arquivo só dela, fora da configuração e do histórico.',
    chaveMascaradaTexto: 'O painel guarda só o hash da chave: cole o valor que você copiou ao criá-la. Perdeu? Gire a chave em Chaves de API.',
  },
};

export type TextosDasIntegracoes = typeof integracoes;
