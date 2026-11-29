// Casca do painel: trilho, menu da área, topo, paleta (Ctrl+K), menu da conta e a confirmação de saída. `areas` e
// `telas` são tipados pelos ids de `src/app/(painel)/navegacao.ts`: tela ou área nova sem nome aqui não compila.
import type { IdDaArea, IdDaTela } from '@/app/(painel)/navegacao';

export const casca = {
  areas: {
    operacao: { grupo: 'Operação', curto: 'Operação', descricao: 'O tráfego agora e por onde ele passa' },
    roteamento: { grupo: 'Roteamento', curto: 'Rotas', descricao: 'Contas, combos e as regras de escolha' },
    acesso: { grupo: 'Acesso', curto: 'Acesso', descricao: 'Quem pode usar o roteador e como' },
    observacao: { grupo: 'Observação', curto: 'Saúde', descricao: 'Circuitos, esperas e o estado de cada conta' },
    sistema: { grupo: 'Sistema', curto: 'Sistema', descricao: 'Segurança e preferências' },
  } satisfies Record<IdDaArea, { grupo: string; curto: string; descricao: string }>,
  telas: {
    overview: 'Visão geral',
    requests: 'Requisições',
    simulator: 'Simulador de rota',
    providers: 'Provedores e contas',
    pools: 'Pools de contas',
    combos: 'Combos',
    models: 'Modelos',
    rules: 'Regras',
    keys: 'Chaves de API',
    integrations: 'Integrações',
    endpoint: 'Endpoint',
    health: 'Saúde',
    security: 'Segurança da conta',
    settings: 'Configurações',
  } satisfies Record<IdDaTela, string>,

  trilho: {
    rotulo: 'Áreas do painel',
    marca: 'Marreira Router, visão geral',
    dicaDaArea: (grupo: string, descricao: string) => `${grupo}: ${descricao}`,
    usarTemaClaro: 'Usar tema claro',
    usarTemaEscuro: 'Usar tema escuro',
    claro: 'Claro',
    escuro: 'Escuro',
  },
  menu: {
    rotulo: 'Menu da área',
    recolher: 'Recolher o menu',
    mostrar: 'Mostrar o menu',
    telasDaArea: 'Telas da área',
    roteando: 'Roteando',
  },
  topo: {
    voceEstaEm: 'Você está em',
    pagina: 'Página',
    buscar: 'Buscar ou ir para…',
    buscarComAtalho: 'Buscar ou ir para (Ctrl+K)',
    copiarOEndereco: 'Copiar o endereço da API',
    copiarEndereco: 'Copiar endereço da API',
    enderecoCopiado: 'Endereço da API copiado.',
    naoCopiou: 'Não consegui copiar o endereço.',
  },
  conta: {
    rotulo: (nome: string) => `Conta: ${nome}`,
    doisFatoresAtivo: '2FA ativo',
    doisFatoresDesligado: '2FA desligado',
    seguranca: 'Segurança da conta',
    idioma: 'Idioma',
    sair: 'Sair',
  },
  paleta: {
    buscar: 'Buscar',
    campo: 'Buscar tela ou ação…',
    irPara: 'Ir para',
    acoes: 'Ações',
    alternarTema: 'Alternar tema claro/escuro',
    usarIdioma: (nome: string) => `Usar o painel em ${nome}`,
    nadaEncontrado: 'Nada encontrado',
    dica: 'Tente o nome de uma tela, como “combos” ou “chaves”.',
  },
  saida: {
    titulo: 'Sair do painel?',
    texto: 'Sua sessão neste navegador termina agora. O roteador continua atendendo as requisições normalmente.',
    cancelar: 'Cancelar',
    sair: 'Sair',
    semResposta: 'Não foi possível sair: o servidor não respondeu. Tente de novo.',
  },
};

export type TextosDaCasca = typeof casca;
