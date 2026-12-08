// Tela de Configurações (`src/app/(painel)/configuracoes/`): as abas, os dois formulários, a equipe, a importação do
// 9router, o registro de auditoria e o "Sobre". O cabeçalho mora em `cabecalhos.ts`; os botões de sempre, em `comum.ts`;
// o nome e a descrição dos papéis, em `papeis.ts`. O esqueleto de cada aba lê daqui os mesmos títulos da página.
import type { Par } from './comum';

export const configuracoes = {
  abas: {
    rotulo: 'Seções das configurações',
    nomes: { geral: 'Geral', padroes: 'Padrões de roteamento', equipe: 'Equipe', importar: 'Importar', auditoria: 'Auditoria', sobre: 'Sobre' },
  },

  geral: {
    titulo: 'Geral',
    texto: 'Valem para a instância inteira, para todo mundo da equipe.',
    idioma: 'Idioma da instância',
    idiomaDica: 'Vale para quem chega sem idioma escolhido e para o que é escrito sem ninguém olhando (rastro, auditoria, erros da API). Cada pessoa troca o próprio no menu da conta.',
    fuso: 'Fuso horário',
    fusoDica: 'Datas do painel, faixa de horário das regras e virada do orçamento do dia.',
    grupoBrasil: 'Brasil',
    grupoOutros: 'Outros',
    retencao: 'Guardar o registro de requisições por (dias)',
    retencaoDica: 'Entre 7 e 365. O que passar disso é apagado de hora em hora; o uso diário, que alimenta os orçamentos, e o resumo diário, de onde saem 30 dias, 90 dias e Tudo nas estatísticas, ficam.',
    trava: 'Travar a conta do painel depois de (senhas erradas)',
    travaDica: 'Entre 3 e 20 seguidas. A conta trava por 15 minutos; a chave de acesso (passkey) continua entrando.',
    salvas: 'Configurações salvas',
    resumo: (fuso: string, dias: number, senhas: number) => `Datas no fuso ${fuso}, registro de requisições guardado por ${dias} dias e conta travada depois de ${senhas} senhas erradas seguidas.`,
  },

  padroes: {
    titulo: 'Padrões de roteamento',
    texto: 'Valem para provedores e estágios que não definem os próprios.',
    estrategia: 'Estratégia padrão',
    tempoLimite: 'Tempo limite (s)',
    tempoLimiteDica: (min: number, max: number) => `Entre ${min} e ${max}. Sem resposta nesse prazo, a tentativa conta como falha e o pedido segue.`,
    espera: 'Espera máxima de uma conta (min)',
    esperaDica: 'Teto da pausa de uma conta depois de um limite (429) ou de um acesso negado (403), mesmo quando o provedor anuncia uma volta mais distante. Até 7 dias (10080).',
    sinalDeVida: 'Sinal de vida no stream (s)',
    sinalDeVidaDica: 'Entre 5 e 120. Evita que o cliente derrube um raciocínio longo por silêncio (o Claude Code desiste em 180 s).',
    salvar: 'Salvar padrões',
    salvos: 'Padrões salvos',
    /** `estrategia` já vem no idioma e em minúsculas. */
    resumo: (estrategia: string, tempoLimite: number) => `Estratégia padrão: ${estrategia}, tempo limite de ${tempoLimite} s. Provedores e estágios com configuração própria não mudam. Valem a partir da próxima requisição.`,
  },

  equipe: {
    titulo: 'Equipe',
    texto: 'Quem entra no painel e o que pode fazer.',
    convidar: 'Convidar',
    colunas: { pessoa: 'Pessoa', papel: 'Papel', duasEtapas: 'Duas etapas', ultimoAcesso: 'Último acesso' },
    voce: '(você)',
    papelDe: (nome: string) => `Papel de ${nome}`,
    /** `volta` já vem escrito ("em 12 min"). */
    travada: (volta: string) => `Travada, volta ${volta}`,
    ativa: 'Ativa',
    chaveDeAcesso: ['chave de acesso', 'chaves de acesso'] as Par,
    sem: 'Sem',
    conviteVencido: 'Convite vencido',
    convitePendente: 'Convite pendente',
    venceu: 'venceu',
    vence: (quando: string) => `vence ${quando}`,
    novoLink: 'Novo link',
    removerAria: (nome: string) => `Remover ${nome}`,
    revogarAria: (nome: string) => `Revogar o convite de ${nome}`,

    convite: {
      titulo: 'Convidar para a equipe',
      texto: 'Gera um link de uso único. Quem abrir escolhe a própria senha.',
      email: 'E-mail',
      papel: 'Papel',
      gerando: 'Gerando…',
      gerar: 'Gerar convite',
      naoFoi: 'Não foi possível convidar',
      criado: 'Convite criado',
      /** `papel` já vem em minúsculas. A frase continua em `vale`. */
      mande: (nome: string, papel: string) => `Mande este link para ${nome} (${papel}).`,
      vale: 'Ele vale uma vez, por 3 dias, e **não aparece de novo**: se perder, gere outro.',
      copiar: 'Copiar o link do convite',
      depois: 'Quem abrir o link escolhe a própria senha; o e-mail e o papel já vêm do convite.',
    },

    mudarPapel: {
      naoFoi: 'Não foi possível mudar o papel',
      /** `papel` já vem em minúsculas. */
      mudou: (nome: string, papel: string) => `${nome} agora é ${papel}`,
    },

    remover: {
      pergunta: (nome: string) => `Remover ${nome}?`,
      consequencia: 'A pessoa sai do painel na hora (as sessões abertas caem) e perde a verificação em duas etapas e as chaves de acesso. Para voltar, só com um convite novo.',
      confirmar: 'Remover da equipe',
      saiu: (nome: string) => `${nome} saiu da equipe`,
    },

    revogar: {
      pergunta: (nome: string) => `Revogar o convite de ${nome}?`,
      consequencia: 'O link deixa de funcionar. Dá para convidar de novo quando quiser.',
      confirmar: 'Revogar convite',
      revogado: 'Convite revogado',
      naoFoi: 'Não foi possível revogar',
    },
  },

  importar: {
    titulo: 'Importar do 9router',
    texto: 'Provedores, contas e combos de um 9router entram aqui. Primeiro uma prévia; nada muda até você confirmar.',
    arquivo: 'Banco do 9router (data.sqlite)',
    arquivoDica: 'No Windows fica em `%APPDATA%\\9router\\db\\data.sqlite`; no Linux, em `~/.9router/db/data.sqlite`. Feche o 9router antes de copiar: o que ainda estiver só no arquivo `-wal` não vem.',
    ler: 'Ler o arquivo',
    lendo: 'Lendo…',
    naoLeu: 'Não deu para ler o arquivo',
    semResposta: { titulo: 'Sem resposta do servidor', mensagem: 'Confira a conexão e tente de novo.' },

    previa: {
      titulo: 'Prévia',
      daVersao: (versao: string) => `9router ${versao}`,
      /** `contas` já vem contado, com o verbo no plural certo: "3 contas podem entrar". */
      texto: (contas: string) => `${contas}. Desmarque o que não quiser trazer.`,
      podeEntrar: ['conta pode entrar', 'contas podem entrar'] as Par,
      colunas: { importar: 'Importar', conta: 'Conta no 9router', entraComo: 'Entra como', tipo: 'Tipo', situacao: 'Situação' },
      importarConta: (nome: string) => `Importar ${nome}`,
      situacao: { importar: 'Vai entrar', 'ja-existe': 'Já existe', 'sem-provedor': 'Fica de fora' },
      entraPausada: 'entra pausada',
      provedores: 'Provedores',
      /** O que o `title` do provedor conta: modelos próprios dele e modelos desligados. */
      modelosDoProvedor: (proprios: number, desligados: number) => `${proprios} ${proprios === 1 ? 'modelo próprio' : 'modelos próprios'}, ${desligados} ${desligados === 1 ? 'desligado' : 'desligados'}`,
      /** `modelos` já vem contado: "12 modelos". */
      novo: (modelos: string) => `novo, ${modelos}`,
      jaExiste: 'já existe',
      importarOsCombos: 'Importar os combos',
      semEstagio: 'sem estágio possível',
      fora: (lista: string) => `Fora: ${lista}`,
      gerarChave: 'Gerar uma chave de API nova que alcança as contas importadas',
      naoVem: 'Não vem',
    },

    importando: 'Importando…',
    importarContas: (contas: string) => `Importar ${contas}`,
    contaImportada: ['conta importada', 'contas importadas'] as Par,
    provedorNovo: ['provedor novo', 'provedores novos'] as Par,
    naoFoi: 'Não foi possível importar',

    confirmacao: {
      pergunta: (contas: string) => `Importar ${contas}?`,
      consequencia: (comCombos: boolean) => `As credenciais vão cifradas para o cofre e nenhum provedor é chamado agora.${comCombos ? ' Os combos marcados entram junto.' : ''} Para desfazer, exclua as contas em Provedores.`,
      rotulo: 'Importar',
    },

    concluida: {
      titulo: 'Importação concluída',
      /** Cada parte já vem contada e com a lista dela ("1 provedor novo (ds/)"); `provedores` e `combos` são null quando não há. */
      resumo: (contas: string, provedores: string | null, combos: string | null) =>
        `${contas}${provedores ? `, ${provedores}` : ''}${combos ? ` e ${combos}` : ''}. As contas levam a etiqueta “importada”.`,
      chaveNovaAntes: 'Chave nova',
      chaveNovaDepois: ', mostrada só agora:',
      copiarChave: 'Copiar a chave nova',
    },
  },

  auditoria: {
    titulo: 'Registro de auditoria',
    texto: 'Toda mudança de configuração e toda entrada no painel, com quem, quando e de onde. Não pode ser apagado pelo painel.',
    exportar: 'Exportar CSV',
    assunto: 'Assunto',
    todosOsAssuntos: 'Tudo',
    quem: 'Quem',
    todoMundo: 'Todo mundo',
    filtrar: 'Filtrar',
    vazio: {
      titulo: 'Nada registrado',
      comFiltro: 'Nenhuma ação com esses filtros.',
      semFiltro: 'As mudanças de configuração e as entradas no painel aparecem aqui.',
    },
    colunas: { quando: 'Quando', quem: 'Quem', oQue: 'O que', detalhe: 'Detalhe' },
    mudaram: (n: number) => `${n} ${n === 1 ? 'campo mudou' : 'campos mudaram'}`,
    maisRecentes: 'Mais recentes',
    maisAntigos: 'Mais antigos',
  },

  sobre: {
    titulo: 'Sobre esta instância',
    versao: 'Versão',
    noAr: 'No ar há',
    dados: 'Dados',
    dadosTexto: (postgres: string) => `Postgres ${postgres}; credenciais das contas cifradas com AES-256-GCM pela chave-mestra do ambiente`,
    telemetria: 'Telemetria',
    telemetriaTexto: 'Nenhuma. O que sai desta máquina são as chamadas aos provedores que você conectou.',
  },

  /** O CSV do registro de auditoria (`configuracoes/auditoria/csv/route.ts`). */
  csv: {
    naoEncontrado: 'Não encontrado',
    /** O nome de cada coluna, por idioma. A chave é o identificador da coluna (o do pt-BR, que é o de hoje). */
    colunas: {
      quando: 'quando',
      quem: 'quem',
      acao: 'acao',
      o_que: 'o_que',
      alvo: 'alvo',
      detalhe: 'detalhe',
      ip: 'ip',
      antes: 'antes',
      depois: 'depois',
    },
  },
};

export type TextosDasConfiguracoes = typeof configuracoes;
