// O que o servidor responde quando recusa uma ação do painel (`Recusa`, em `src/server/painel/acao.ts`). Cada entrada
// é um código: `throw new Recusa('poolNaoExiste')`. O `executar` monta o texto no idioma de quem pediu e devolve o
// código no desfecho; a `message` do erro fica em português, para o log e para os testes.
//
// `mensagem` é texto ou função dos parâmetros da recusa. Nome próprio (pool, combo, chave) chega como dado; a palavra
// que o acompanha ("combo", "chave") é escrita AQUI, nunca montada no servidor. `motivo` e `problema` são texto que
// veio de fora (o provedor, a validação do endereço) e passa como chegou.

import { destino, type ProblemaDoDestino } from './destino';
import { upstream, type TextosDoUpstream } from './upstream';

/** Itens de uma enumeração que já podem ter vírgula dentro: separados por "; ". */
const lista = (itens: string[]) => itens.join('; ');

/** Por que um estágio de combo ficou sem conta: o número do estágio (a partir de 1), o que houve e o modelo dele. */
export type ProblemaDeEstagio = { estagio: number; problema: 'poolSumiu' | 'provedorSumiu' | 'contaSumiu' | 'ninguemServe'; modelo: string };

const PROBLEMA_DE_ESTAGIO: Record<ProblemaDeEstagio['problema'], (modelo: string) => string> = {
  poolSumiu: () => 'o pool não existe mais',
  provedorSumiu: () => 'o provedor não existe mais',
  contaSumiu: () => 'há conta que não existe mais',
  ninguemServe: (modelo) => `nenhuma conta do alvo serve ${modelo}`,
};

/** Mexer num membro da equipe: tirar da equipe ou mudar o papel dele. */
type AcaoNaEquipe = 'remover' | 'papel';

export const recusas = {
  // ── src/server/painel/acao.ts ──
  sessaoEncerrada: { titulo: 'Sessão encerrada', mensagem: 'Entre de novo no painel para continuar.' },
  semPermissao: { titulo: 'Sem permissão', mensagem: 'O seu papel não permite esta ação. Peça a um administrador.' },
  /** `problema` vem da validação (Zod), com o caminho do campo na frente quando há. */
  dadosInvalidos: { titulo: 'Dados inválidos', mensagem: (p: { problema: string | null }) => p.problema ?? 'confira o formulário' },
  falhaInterna: { titulo: 'Não foi possível concluir', mensagem: 'Falha interna. O detalhe ficou no log do servidor.' },

  // ── src/server/painel/erro-do-banco.ts ──
  bancoJaExiste: { titulo: 'Já existe', mensagem: 'Já existe um item com este nome ou identificador (outra pessoa pode ter criado agora há pouco). Recarregue a página e escolha outro.' },
  bancoNaoExisteMais: { titulo: 'Não existe mais', mensagem: 'Este item foi removido ou alterado por outra pessoa enquanto a tela estava aberta. Recarregue a página.' },
  bancoItemEmUso: { titulo: 'Item em uso', mensagem: 'O item citado não existe mais, ou este ainda é usado por outro. Recarregue a página e confira o que depende dele.' },
  bancoTenteDeNovo: { titulo: 'Tente de novo', mensagem: 'Outra alteração aconteceu ao mesmo tempo. Tente de novo.' },

  // ── src/server/painel/pools.ts ──
  poolContaSumiu: { titulo: 'Conta não encontrada', mensagem: 'Uma das contas escolhidas não existe mais. Recarregue a página e escolha de novo.' },
  poolNaoExiste: { titulo: 'Pool não encontrado', mensagem: 'Este pool não existe mais.' },
  poolEmUso: {
    titulo: 'Este pool está em uso',
    mensagem: (p: { combos: string[]; virtuais: string[]; chaves: string[] }) =>
      `O pool é usado por: ${lista([...p.combos.map((c) => `combo ${c}`), ...p.virtuais.map((v) => `modelo virtual ${v}`), ...p.chaves.map((k) => `chave "${k}"`)])}. Tire o pool de lá antes de excluir.`,
  },

  // ── src/server/painel/combos.ts ──
  comboJaExiste: { titulo: 'Nome em uso', mensagem: (p: { nome: string }) => `Já existe o combo ${p.nome}. Escolha outro nome.` },
  comboComNomeDeModelo: {
    titulo: 'Nome em uso',
    mensagem: (p: { nome: string; de: 'virtual' | 'catalogo' }) => `"${p.nome}" já é o nome de um ${p.de === 'virtual' ? 'modelo virtual' : 'modelo do catálogo'}: o combo esconderia ele. Escolha outro nome.`,
  },
  comboComEstagioSemConta: {
    titulo: 'Há estágio sem conta válida',
    mensagem: (p: { problemas: ProblemaDeEstagio[] }) => `Troque o modelo ou o alvo: ${lista(p.problemas.map((x) => `estágio ${x.estagio}: ${PROBLEMA_DE_ESTAGIO[x.problema](x.modelo)}`))}.`,
  },
  comboNaoExisteOuRenomeado: { titulo: 'Combo não encontrado', mensagem: 'Este combo não existe mais. Ele pode ter sido excluído ou renomeado.' },
  comboNaoExiste: { titulo: 'Combo não encontrado', mensagem: 'Este combo não existe mais.' },
  comboEmUso: {
    titulo: 'O combo ainda é usado',
    mensagem: (p: { virtuais: string[]; regras: string[] }) => `O combo é o destino de: ${lista([...p.virtuais.map((v) => `modelo virtual ${v}`), ...p.regras.map((r) => `regra "${r}"`)])}. Troque o destino deles antes de excluir.`,
  },

  // ── src/server/painel/chaves.ts ──
  chaveContaForaDoProvedor: { mensagem: (p: { conta: string; provedor: string }) => `A conta ${p.conta} não existe no provedor ${p.provedor}. Recarregue a página e marque de novo.` },
  chavePoolSumiu: { mensagem: (p: { pool: string }) => `O pool ${p.pool} não existe mais.` },
  chaveComboSumiu: { mensagem: (p: { combo: string }) => `O combo ${p.combo} não existe mais.` },
  chaveSemAlcance: { titulo: 'Falta o alcance', mensagem: 'A chave não alcança nenhuma conta. Escolha ao menos uma conta (ou um pool com contas).' },
  chaveSemExpiracao: { mensagem: 'Escolha quando a chave expira.' },
  chaveNaoExiste: { titulo: 'Chave não encontrada', mensagem: 'Esta chave não existe mais.' },
  chaveRevogada: { titulo: 'Chave revogada', mensagem: 'Chave revogada não muda: crie uma nova.' },
  chaveJanelaInvalida: { mensagem: 'Janela de troca inválida.' },

  // ── src/server/painel/modelos.ts ──
  modeloForaDoCatalogo: { titulo: 'Modelo não encontrado', mensagem: 'Este modelo não está mais no catálogo.' },
  virtualAlvoSumiu: { titulo: 'Alvo não encontrado', mensagem: 'Um dos alvos não existe mais (combo, pool, provedor ou conta). Recarregue a página e escolha de novo.' },
  virtualJaExiste: { titulo: 'Nome em uso', mensagem: (p: { id: string }) => `Já existe um modelo virtual ${p.id}.` },
  virtualComNomeDeCombo: { titulo: 'Nome em uso', mensagem: (p: { id: string }) => `${p.id} já é o nome de um combo.` },
  virtualNaoExiste: { titulo: 'Modelo virtual não encontrado', mensagem: 'Este modelo virtual não existe mais.' },
  /** `chaves`: as que têm este modelo virtual como modelo fixo. `regras`: as que mandam para ele. */
  virtualEmUso: {
    titulo: 'O modelo virtual ainda é usado',
    mensagem: (p: { chaves: string[]; regras: string[] }) => `O modelo virtual é ${lista([...p.chaves.map((k) => `modelo fixo da chave "${k}"`), ...p.regras.map((r) => `regra "${r}"`)])}. Troque isso antes de excluir.`,
  },

  // ── src/server/painel/regras.ts ──
  regraChaveSumiu: { titulo: 'Chave não encontrada', mensagem: 'Uma das chaves da condição não existe mais. Recarregue a página e escolha de novo.' },
  regraNaoExiste: { titulo: 'Regra não encontrada', mensagem: 'Esta regra não existe mais.' },

  // ── src/server/painel/equipe.ts ──
  equipeEmailEmUso: { titulo: 'Já faz parte da equipe', mensagem: 'Já existe alguém na equipe com este e-mail.' },
  conviteNaoExiste: { titulo: 'Convite não encontrado', mensagem: 'Este convite não existe mais (já foi aceito ou revogado).' },
  membroNaoExiste: { titulo: 'Não encontrado', mensagem: 'Esta pessoa não está mais na equipe.' },
  membroEVoce: { titulo: 'Não é possível', mensagem: (p: { acao: AcaoNaEquipe }) => `Você não pode ${p.acao === 'remover' ? 'remover' : 'mudar o papel de'} a si mesmo. Peça a outra pessoa com acesso à equipe.` },
  membroEProprietario: { titulo: 'Não é possível', mensagem: (p: { acao: AcaoNaEquipe }) => `O proprietário não pode ${p.acao === 'remover' ? 'ser removido' : 'mudar de papel'} por aqui.` },

  // ── src/server/painel/conversa.ts ──
  conversaChaveSumiu: { titulo: 'Chave não encontrada', mensagem: 'A chave escolhida não existe mais.' },
  conversaChaveRevogada: { titulo: 'Chave revogada', mensagem: 'Escolha uma chave ativa: a revogada recusaria o pedido.' },
  conversaAnexosGrandes: { titulo: 'Anexos grandes demais', mensagem: 'A soma dos arquivos da conversa pode ter até 8 MiB.' },
  conversaAnexoInvalido: { titulo: 'Anexo inválido', mensagem: 'Use arquivos não vazios: imagens PNG, JPEG ou WebP e áudios MP3 ou WAV.' },

  // ── src/server/painel/configuracoes.ts ──
  configuracaoIlegivel: { titulo: 'Configuração ilegível', mensagem: 'A configuração gravada no banco está fora da forma esperada. Corrija a linha Settings antes de salvar pelo painel.' },

  // ── src/server/painel/provedores.ts ──
  enderecoInterno: { titulo: 'Endereço interno', mensagem: (p: { problema: ProblemaDoDestino }) => `Não dá para usar este endereço: ${destino[p.problema.codigo](p.problema.host)}.` },
  contaNaoExiste: { titulo: 'Conta não encontrada', mensagem: 'Esta conta não existe mais. Ela pode ter sido removida por outra pessoa.' },
  // ── src/server/painel/resets.ts ──
  resetSoNoCodex: { titulo: 'Reset indisponível', mensagem: 'O roteador só usa reset em conta do Codex. No Claude, o reset se usa no site ou nos aplicativos dele.' },
  resetEmAndamento: { titulo: 'Reset em andamento', mensagem: (p: { ref: string }) => `Já há um pedido de reset de ${p.ref} em andamento. Espere a resposta antes de pedir de novo.` },
  resetSemCredencial: { titulo: 'Credencial ilegível', mensagem: (p: { motivo: string }) => `O pedido não saiu e nenhum reset foi gasto: ${p.motivo}` },
  resetSemLogin: { titulo: 'Conta sem login', mensagem: (p: { ref: string }) => `${p.ref} não tem um login do Codex para pedir o reset. Entre de novo na conta.` },
  contaApelidoEmUso: { titulo: 'Apelido em uso', mensagem: (p: { ref: string }) => `Já existe a conta ${p.ref}. Escolha outro apelido.` },
  prefixoDoCatalogoEmUso: { titulo: 'Prefixo em uso', mensagem: (p: { prefixo: string; provedor: string }) => `O prefixo ${p.prefixo}/ já é do provedor ${p.provedor}.` },
  provedorForaDoCatalogo: { titulo: 'Provedor desconhecido', mensagem: 'Este provedor não está no catálogo do motor.' },
  provedorSoPorLogin: { titulo: 'Conecta pelo login da conta', mensagem: (p: { nome: string }) => `${p.nome} conecta pelo login da conta: use "Entrar com a conta" no catálogo.` },
  /** `pendente` é o motivo que o catálogo dá para o que o painel ainda não conecta (`src/upstream/catalogo.ts`). */
  provedorNaoConectaAssim: { titulo: 'Ainda não dá para conectar assim', mensagem: (p: { nome: string; pendente: keyof TextosDoUpstream['pendencias'] | null }) => p.pendente ? upstream.pendencias[p.pendente] : `${p.nome} não conecta desse jeito.` },
  provedorSemLoginDaConta: { titulo: 'Ainda não dá para conectar assim', mensagem: 'Este provedor não conecta pelo login da conta.' },
  prefixoEmUso: { titulo: 'Prefixo em uso', mensagem: (p: { prefixo: string; dono: string }) => `O prefixo ${p.prefixo}/ já é de ${p.dono}. Escolha outro.` },
  provedorNaoExiste: { titulo: 'Provedor não encontrado', mensagem: 'Este provedor não existe mais.' },
  credencialComEndereco: { titulo: 'Credencial errada', mensagem: 'Provedor compatível usa o endereço do próprio provedor; a conta leva só a chave.' },
  credencialDeOutroTipo: { titulo: 'Credencial errada', mensagem: (p: { pendente: keyof TextosDoUpstream['pendencias'] | null }) => p.pendente ? upstream.pendencias[p.pendente] : 'Esta conta não usa esse tipo de credencial.' },
  contaSemLoginDaAssinatura: { titulo: 'Credencial errada', mensagem: 'Esta conta não entra pelo login da assinatura.' },
  /** Quem ficaria sem conta nenhuma se esta saísse. `estagio` conta a partir de 1. */
  contaAindaUsada: {
    titulo: 'A conta ainda é usada',
    mensagem: (p: { ref: string; pools: string[]; estagios: Array<{ combo: string; estagio: number }>; virtuais: string[] }) =>
      `${p.ref} é a única conta de: ${lista([...p.pools.map((x) => `pool ${x}`), ...p.estagios.map((e) => `combo ${e.combo}, estágio ${e.estagio}`), ...p.virtuais.map((v) => `modelo virtual ${v}`)])}. Dê outra conta a eles (ou troque o alvo) antes de remover esta.`,
  },

  // ── src/server/painel/testar-conta.ts ──
  testeContaSumiu: { titulo: 'Conta não encontrada', mensagem: 'A conta não existe mais.' },
  testeListaFalhou: { titulo: 'Não deu para escolher um modelo', mensagem: (p: { motivo: string }) => `O provedor não tem modelo ligado e a lista dele não veio: ${p.motivo}. Confira a chave, ou ligue um modelo em "Modelos servidos".` },
  testeSemModelo: { titulo: 'Sem modelo para testar', mensagem: 'Este provedor não tem nenhum modelo para testar. Ligue um modelo em "Modelos servidos".' },
  testeContaForaDaFoto: { titulo: 'Conta não encontrada', mensagem: 'A conta ainda não está na foto do roteador. Tente de novo em alguns segundos.' },
  testeSemSondaGratis: { titulo: 'Sem teste sem custo', mensagem: 'Este provedor ainda não tem um teste que não gaste crédito. Use a conta numa requisição para conferir.' },

  // ── src/server/painel/login-oauth.ts ──
  loginExpirado: { titulo: 'Login não encontrado', mensagem: 'Este login expirou ou foi começado por outra pessoa. Comece de novo.' },
  loginContaDeOutroProvedor: { titulo: 'Conta não encontrada', mensagem: 'Esta conta não existe mais ou é de outro provedor.' },
  loginNaoComecou: { titulo: 'Login não começou', mensagem: (p: { nome: string }) => `${p.nome} não respondeu ao começar o login. Tente de novo em instantes.` },
  loginPorDispositivo: { titulo: 'Fluxo errado', mensagem: 'Este login é por código de dispositivo: aguarde a confirmação no site do provedor.' },
  /** `motivo` é o que o provedor respondeu. */
  loginRecusado: { titulo: 'Login recusado', mensagem: (p: { motivo: string }) => `O provedor recusou o login: ${p.motivo}` },
  loginEnderecoSemCodigo: { titulo: 'Endereço sem código', mensagem: 'Não achei o código nesse endereço. Cole o endereço inteiro da barra do navegador, depois do login.' },
  loginEnderecoDeOutro: { titulo: 'Endereço de outro login', mensagem: 'Esse endereço é de outro login (o state não confere). Comece de novo e cole o endereço deste.' },
  loginRetornoDesconhecido: { titulo: 'Login não encontrado', mensagem: 'Este retorno não é de um login em andamento neste painel. Comece de novo em Provedores.' },
  loginCodigoRecusado: { titulo: 'Código recusado', mensagem: 'O provedor não aceitou o código (ele vale uma vez e expira em minutos). Comece o login de novo.' },
  loginSemToken: { titulo: 'Login sem token', mensagem: 'O provedor terminou o login sem devolver um token. Tente de novo.' },

  // ── src/server/painel/modelos-do-provedor.ts ──
  contaDeOutroProvedor: { titulo: 'Conta não encontrada', mensagem: 'Esta conta não é deste provedor (ou foi removida).' },
  /** A mesma frase explica o botão desligado no buscador de modelos (a tela lê daqui). */
  semTesteDeTranscricao: {
    titulo: 'Sem teste de transcrição',
    mensagem: 'O teste de transcrição precisa de um áudio de verdade e gasta minutos do plano: use o modelo numa requisição a /v1/audio/transcriptions.',
  },
  semContaParaTestar: { titulo: 'Sem conta para testar', mensagem: 'Este provedor não tem nenhuma conta para testar. Conecte uma conta primeiro.' },
  semTesteDeFala: { titulo: 'Sem teste de fala', mensagem: 'Este provedor ainda não tem como escolher uma voz para o teste de fala.' },
  modelosListaCheia: { titulo: 'Lista cheia', mensagem: (p: { teto: number }) => `Este provedor já serve ${p.teto} modelos, o teto. Desligue algum antes.` },
  removidosListaCheia: { titulo: 'Lista cheia', mensagem: (p: { teto: number }) => `Este provedor já tem ${p.teto} modelos removidos, o teto.` },

  // ── src/server/importar/nove-router.ts e a rota que recebe o arquivo (`src/app/api/painel/importar-9router`) ──
  importarFaltaArquivo: { titulo: 'Falta o arquivo', mensagem: 'Escolha o arquivo data.sqlite do 9router.' },
  importarArquivoGrande: { titulo: 'Arquivo grande demais', mensagem: 'O arquivo passa de 64 MB. Envie só o data.sqlite (sem a pasta de backups).' },
  importarArquivoIlegivel: { titulo: 'Arquivo não reconhecido', mensagem: 'Não consegui abrir o arquivo como banco SQLite. Envie o data.sqlite da pasta db do 9router.' },
  importarNaoE9router: { titulo: 'Arquivo não reconhecido', mensagem: 'Este arquivo não parece o banco de um 9router: faltam as tabelas de conexões e de combos.' },
  importarNadaEscolhido: { titulo: 'Nada escolhido', mensagem: 'Nada para importar: marque ao menos uma conta ou os combos.' },

  // ── src/server/painel/vozes.ts ── (`motivo` é o que o ElevenLabs respondeu; `conta` é a referência provedor@apelido)
  vozesProvedorSumiu: { titulo: 'Provedor não encontrado', mensagem: 'O provedor não existe mais.' },
  vozesSoDoElevenLabs: { titulo: 'Sem vozes', mensagem: 'Vozes são do ElevenLabs: este provedor não tem.' },
  vozesContaDeOutroProvedor: { titulo: 'Sem conta', mensagem: 'A conta não é deste provedor.' },
  vozesSemConta: { titulo: 'Sem conta', mensagem: 'Conecte uma conta do ElevenLabs para ver as vozes.' },
  credencialIlegivel: { titulo: 'Credencial ilegível', mensagem: 'A credencial desta conta não pôde ser lida. Troque a chave da conta.' },
  vozesListaRecusada: { titulo: 'Não foi possível listar', mensagem: (p: { conta: string; motivo: string }) => `O ElevenLabs recusou a lista de vozes de ${p.conta}: ${p.motivo}` },
  vozNaoEncontrada: { titulo: 'Voz não encontrada', mensagem: (p: { voz: string; conta: string }) => `A voz ${p.voz} não está mais em ${p.conta}.` },
  vozDaBiblioteca: {
    titulo: 'Voz da biblioteca',
    mensagem: (p: { nome: string }) => `${p.nome} veio da biblioteca do ElevenLabs e é de quem a publicou: o painel só apaga as vozes que esta conta criou ou clonou.`,
  },
  vozPronta: { titulo: 'Voz pronta', mensagem: (p: { nome: string }) => `${p.nome} é uma voz pronta do ElevenLabs: não se apaga, só deixa de ser usada.` },
  vozNaoApagada: { titulo: 'Não foi possível apagar', mensagem: (p: { nome: string; motivo: string }) => `O ElevenLabs não apagou ${p.nome}: ${p.motivo}` },
  previasNaoGeradas: { titulo: 'Não foi possível gerar', mensagem: (p: { conta: string; motivo: string }) => `O ElevenLabs não gerou as prévias em ${p.conta}: ${p.motivo}` },
  semPrevias: { titulo: 'Sem prévias', mensagem: 'O ElevenLabs não devolveu nenhuma prévia. Tente outra descrição.' },
  vozNaoSalva: { titulo: 'Não foi possível salvar', mensagem: (p: { conta: string; motivo: string }) => `O ElevenLabs não salvou a voz em ${p.conta}: ${p.motivo}` },
  clonagemSemAutorizacao: { titulo: 'Falta a autorização', mensagem: 'Marque que você tem autorização de quem é dono desta voz. Sem ela, a voz não é clonada.' },
  clonagemSemAudio: { titulo: 'Falta o áudio', mensagem: 'Escolha pelo menos um áudio com a voz (1 a 2 minutos de fala limpa já bastam).' },
  clonagemAudiosDemais: { titulo: 'Áudios demais', mensagem: (p: { maximo: number }) => `São no máximo ${p.maximo} áudios por voz.` },
  clonagemNaoEAudio: { titulo: 'Arquivo que não é áudio', mensagem: (p: { arquivos: string[] }) => `Não parece áudio: ${p.arquivos.join(', ')}.` },
  clonagemAudiosGrandes: { titulo: 'Áudios grandes demais', mensagem: 'Os áudios passam de 50 MB juntos. Envie menos amostras ou amostras mais curtas.' },
  vozNaoClonada: { titulo: 'Não foi possível clonar', mensagem: (p: { conta: string; motivo: string }) => `O ElevenLabs não clonou a voz em ${p.conta}: ${p.motivo}` },
};

export type TextosDasRecusas = typeof recusas;
