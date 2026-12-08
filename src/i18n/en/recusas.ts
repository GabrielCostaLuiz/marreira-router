import type { ProblemaDeEstagio, TextosDasRecusas } from '../pt/recusas';
import { destino } from './destino';
import { upstream } from './upstream';

const lista = (itens: string[]) => itens.join('; ');

const PROBLEMA_DE_ESTAGIO: Record<ProblemaDeEstagio['problema'], (modelo: string) => string> = {
  poolSumiu: () => 'the pool no longer exists',
  provedorSumiu: () => 'the provider no longer exists',
  contaSumiu: () => 'one of the accounts no longer exists',
  ninguemServe: (modelo) => `no account in the target serves ${modelo}`,
};

export const recusas = {
  // ── src/server/painel/acao.ts ──
  sessaoEncerrada: { titulo: 'Session ended', mensagem: 'Sign in to the panel again to continue.' },
  semPermissao: { titulo: 'No permission', mensagem: 'Your role does not allow this action. Ask an administrator.' },
  dadosInvalidos: { titulo: 'Invalid data', mensagem: (p) => p.problema ?? 'check the form' },
  falhaInterna: { titulo: 'Could not complete', mensagem: 'Internal failure. The detail is in the server log.' },

  // ── src/server/painel/erro-do-banco.ts ──
  bancoJaExiste: { titulo: 'Already exists', mensagem: 'An item with this name or identifier already exists (someone else may have just created it). Reload the page and pick another.' },
  bancoNaoExisteMais: { titulo: 'No longer exists', mensagem: 'This item was removed or changed by someone else while the screen was open. Reload the page.' },
  bancoItemEmUso: { titulo: 'Item in use', mensagem: 'The item you referred to no longer exists, or this one is still used by another. Reload the page and check what depends on it.' },
  bancoTenteDeNovo: { titulo: 'Try again', mensagem: 'Another change happened at the same time. Try again.' },

  // ── src/server/painel/pools.ts ──
  poolContaSumiu: { titulo: 'Account not found', mensagem: 'One of the chosen accounts no longer exists. Reload the page and choose again.' },
  poolNaoExiste: { titulo: 'Pool not found', mensagem: 'This pool no longer exists.' },
  poolEmUso: {
    titulo: 'This pool is in use',
    mensagem: (p) => `The pool is used by: ${lista([...p.combos.map((c) => `combo ${c}`), ...p.virtuais.map((v) => `virtual model ${v}`), ...p.chaves.map((k) => `key "${k}"`)])}. Take the pool out of there before deleting it.`,
  },

  // ── src/server/painel/combos.ts ──
  comboJaExiste: { titulo: 'Name in use', mensagem: (p) => `The combo ${p.nome} already exists. Choose another name.` },
  comboComNomeDeModelo: {
    titulo: 'Name in use',
    mensagem: (p) => `"${p.nome}" is already the name of a ${p.de === 'virtual' ? 'virtual model' : 'catalog model'}: the combo would hide it. Choose another name.`,
  },
  comboComEstagioSemConta: {
    titulo: 'A stage has no valid account',
    mensagem: (p) => `Change the model or the target: ${lista(p.problemas.map((x) => `stage ${x.estagio}: ${PROBLEMA_DE_ESTAGIO[x.problema](x.modelo)}`))}.`,
  },
  comboNaoExisteOuRenomeado: { titulo: 'Combo not found', mensagem: 'This combo no longer exists. It may have been deleted or renamed.' },
  comboNaoExiste: { titulo: 'Combo not found', mensagem: 'This combo no longer exists.' },
  comboEmUso: {
    titulo: 'The combo is still in use',
    mensagem: (p) => `The combo is the destination of: ${lista([...p.virtuais.map((v) => `virtual model ${v}`), ...p.regras.map((r) => `rule "${r}"`)])}. Change their destination before deleting it.`,
  },

  // ── src/server/painel/chaves.ts ──
  chaveContaForaDoProvedor: { mensagem: (p) => `Account ${p.conta} does not exist in provider ${p.provedor}. Reload the page and select it again.` },
  chavePoolSumiu: { mensagem: (p) => `Pool ${p.pool} no longer exists.` },
  chaveComboSumiu: { mensagem: (p) => `Combo ${p.combo} no longer exists.` },
  chaveSemAlcance: { titulo: 'No reach', mensagem: 'The key reaches no account. Choose at least one account (or a pool with accounts).' },
  chaveSemExpiracao: { mensagem: 'Choose when the key expires.' },
  chaveNaoExiste: { titulo: 'Key not found', mensagem: 'This key no longer exists.' },
  chaveRevogada: { titulo: 'Key revoked', mensagem: 'A revoked key cannot be changed: create a new one.' },
  chaveJanelaInvalida: { mensagem: 'Invalid rotation window.' },

  // ── src/server/painel/modelos.ts ──
  modeloForaDoCatalogo: { titulo: 'Model not found', mensagem: 'This model is no longer in the catalog.' },
  virtualAlvoSumiu: { titulo: 'Target not found', mensagem: 'One of the targets no longer exists (combo, pool, provider or account). Reload the page and choose again.' },
  virtualJaExiste: { titulo: 'Name in use', mensagem: (p) => `A virtual model named ${p.id} already exists.` },
  virtualComNomeDeCombo: { titulo: 'Name in use', mensagem: (p) => `${p.id} is already the name of a combo.` },
  virtualNaoExiste: { titulo: 'Virtual model not found', mensagem: 'This virtual model no longer exists.' },
  virtualEmUso: {
    titulo: 'The virtual model is still in use',
    mensagem: (p) => `The virtual model is used by: ${lista([...p.chaves.map((k) => `key "${k}" (as its pinned model)`), ...p.regras.map((r) => `rule "${r}"`)])}. Change that before deleting it.`,
  },

  // ── src/server/painel/regras.ts ──
  regraChaveSumiu: { titulo: 'Key not found', mensagem: 'One of the keys in the condition no longer exists. Reload the page and choose again.' },
  regraNaoExiste: { titulo: 'Rule not found', mensagem: 'This rule no longer exists.' },

  // ── src/server/painel/equipe.ts ──
  equipeEmailEmUso: { titulo: 'Already on the team', mensagem: 'Someone on the team already has this email.' },
  conviteNaoExiste: { titulo: 'Invitation not found', mensagem: 'This invitation no longer exists (it was already accepted or revoked).' },
  membroNaoExiste: { titulo: 'Not found', mensagem: 'This person is no longer on the team.' },
  membroEVoce: { titulo: 'Not possible', mensagem: (p) => `You cannot ${p.acao === 'remover' ? 'remove yourself' : 'change your own role'}. Ask someone else with access to the team.` },
  membroEProprietario: { titulo: 'Not possible', mensagem: (p) => `The owner cannot ${p.acao === 'remover' ? 'be removed' : 'change role'} from here.` },

  // ── src/server/painel/conversa.ts ──
  conversaChaveSumiu: { titulo: 'Key not found', mensagem: 'The chosen key no longer exists.' },
  conversaChaveRevogada: { titulo: 'Key revoked', mensagem: 'Choose an active key: a revoked one would refuse the request.' },
  conversaAnexosGrandes: { titulo: 'Attachments too large', mensagem: 'Conversation files can total up to 8 MiB.' },
  conversaAnexoInvalido: { titulo: 'Invalid attachment', mensagem: 'Use non-empty files: PNG, JPEG or WebP images and MP3 or WAV audio.' },

  // ── src/server/painel/configuracoes.ts ──
  configuracaoIlegivel: { titulo: 'Unreadable settings', mensagem: 'The settings stored in the database are not in the expected shape. Fix the Settings row before saving from the panel.' },

  // ── src/server/painel/provedores.ts ──
  enderecoInterno: { titulo: 'Internal address', mensagem: (p) => `This address cannot be used: ${destino[p.problema.codigo](p.problema.host)}.` },
  contaNaoExiste: { titulo: 'Account not found', mensagem: 'This account no longer exists. Someone else may have removed it.' },
  resetSoNoCodex: { titulo: 'Reset unavailable', mensagem: 'The router only uses resets on Codex accounts. For Claude, use the reset on its website or apps.' },
  resetEmAndamento: { titulo: 'Reset in progress', mensagem: (p) => `A reset request for ${p.ref} is already in progress. Wait for the answer before asking again.` },
  resetSemCredencial: { titulo: 'Unreadable credential', mensagem: (p) => `The request did not leave and no reset was spent: ${p.motivo}` },
  resetSemLogin: { titulo: 'Account not signed in', mensagem: (p) => `${p.ref} has no Codex sign-in to request the reset with. Sign in to the account again.` },
  contaApelidoEmUso: { titulo: 'Alias in use', mensagem: (p) => `The account ${p.ref} already exists. Choose another alias.` },
  prefixoDoCatalogoEmUso: { titulo: 'Prefix in use', mensagem: (p) => `The prefix ${p.prefixo}/ already belongs to provider ${p.provedor}.` },
  provedorForaDoCatalogo: { titulo: 'Unknown provider', mensagem: 'This provider is not in the engine catalog.' },
  provedorSoPorLogin: { titulo: 'Connects through account sign-in', mensagem: (p) => `${p.nome} connects through account sign-in: use "Sign in with the account" in the catalog.` },
  provedorNaoConectaAssim: { titulo: 'Cannot connect this way yet', mensagem: (p) => p.pendente ? upstream.pendencias[p.pendente] : `${p.nome} does not connect this way.` },
  provedorSemLoginDaConta: { titulo: 'Cannot connect this way yet', mensagem: 'This provider does not connect through account sign-in.' },
  prefixoEmUso: { titulo: 'Prefix in use', mensagem: (p) => `The prefix ${p.prefixo}/ already belongs to ${p.dono}. Choose another.` },
  provedorNaoExiste: { titulo: 'Provider not found', mensagem: 'This provider no longer exists.' },
  credencialComEndereco: { titulo: 'Wrong credential', mensagem: 'A compatible provider uses the provider’s own address; the account only takes the key.' },
  credencialDeOutroTipo: { titulo: 'Wrong credential', mensagem: (p) => p.pendente ? upstream.pendencias[p.pendente] : 'This account does not use that kind of credential.' },
  contaSemLoginDaAssinatura: { titulo: 'Wrong credential', mensagem: 'This account does not sign in with a subscription.' },
  contaAindaUsada: {
    titulo: 'The account is still in use',
    mensagem: (p) =>
      `${p.ref} is the only account of: ${lista([...p.pools.map((x) => `pool ${x}`), ...p.estagios.map((e) => `combo ${e.combo}, stage ${e.estagio}`), ...p.virtuais.map((v) => `virtual model ${v}`)])}. Give them another account (or change the target) before removing this one.`,
  },

  // ── src/server/painel/testar-conta.ts ──
  testeContaSumiu: { titulo: 'Account not found', mensagem: 'The account no longer exists.' },
  testeListaFalhou: { titulo: 'Could not pick a model', mensagem: (p) => `The provider has no model turned on and its list did not load: ${p.motivo}. Check the key, or turn a model on in "Served models".` },
  testeSemModelo: { titulo: 'No model to test', mensagem: 'This provider has no model to test. Turn a model on in "Served models".' },
  testeContaForaDaFoto: { titulo: 'Account not found', mensagem: 'The account is not in the router snapshot yet. Try again in a few seconds.' },
  testeSemSondaGratis: { titulo: 'No free test', mensagem: 'This provider has no test that does not spend credit yet. Use the account in a request to check it.' },

  // ── src/server/painel/login-oauth.ts ──
  loginExpirado: { titulo: 'Sign-in not found', mensagem: 'This sign-in expired or was started by someone else. Start again.' },
  loginContaDeOutroProvedor: { titulo: 'Account not found', mensagem: 'This account no longer exists or belongs to another provider.' },
  loginNaoComecou: { titulo: 'Sign-in did not start', mensagem: (p) => `${p.nome} did not respond when starting the sign-in. Try again in a moment.` },
  loginPorDispositivo: { titulo: 'Wrong flow', mensagem: 'This sign-in uses a device code: wait for the confirmation on the provider’s site.' },
  loginRecusado: { titulo: 'Sign-in refused', mensagem: (p) => `The provider refused the sign-in: ${p.motivo}` },
  loginEnderecoSemCodigo: { titulo: 'Address without a code', mensagem: 'I could not find the code in that address. Paste the whole address from the browser bar, after signing in.' },
  loginEnderecoDeOutro: { titulo: 'Address from another sign-in', mensagem: 'That address belongs to another sign-in (the state does not match). Start again and paste the address of this one.' },
  loginRetornoDesconhecido: { titulo: 'Sign-in not found', mensagem: 'This return does not belong to a sign-in in progress in this panel. Start again in Providers.' },
  loginCodigoRecusado: { titulo: 'Code refused', mensagem: 'The provider did not accept the code (it works once and expires in minutes). Start the sign-in again.' },
  loginSemToken: { titulo: 'Sign-in without a token', mensagem: 'The provider finished the sign-in without returning a token. Try again.' },

  // ── src/server/painel/modelos-do-provedor.ts ──
  contaDeOutroProvedor: { titulo: 'Account not found', mensagem: 'This account does not belong to this provider (or was removed).' },
  semTesteDeTranscricao: {
    titulo: 'No transcription test',
    mensagem: 'The transcription test needs real audio and spends minutes of the plan: use the model in a request to /v1/audio/transcriptions.',
  },
  semContaParaTestar: { titulo: 'No account to test', mensagem: 'This provider has no account to test. Connect an account first.' },
  semTesteDeFala: { titulo: 'No speech test', mensagem: 'This provider has no way to pick a voice for the speech test yet.' },
  modelosListaCheia: { titulo: 'List full', mensagem: (p) => `This provider already serves ${p.teto} models, the cap. Turn some off first.` },
  removidosListaCheia: { titulo: 'List full', mensagem: (p) => `This provider already has ${p.teto} removed models, the cap.` },

  // ── src/server/importar/nove-router.ts + src/app/api/painel/importar-9router ──
  importarFaltaArquivo: { titulo: 'File missing', mensagem: 'Choose the 9router data.sqlite file.' },
  importarArquivoGrande: { titulo: 'File too large', mensagem: 'The file is over 64 MB. Send only the data.sqlite (without the backups folder).' },
  importarArquivoIlegivel: { titulo: 'File not recognized', mensagem: 'I could not open the file as an SQLite database. Send the data.sqlite from the 9router db folder.' },
  importarNaoE9router: { titulo: 'File not recognized', mensagem: 'This file does not look like a 9router database: the connections and combos tables are missing.' },
  importarNadaEscolhido: { titulo: 'Nothing selected', mensagem: 'Nothing to import: select at least one account or the combos.' },

  // ── src/server/painel/vozes.ts ──
  vozesProvedorSumiu: { titulo: 'Provider not found', mensagem: 'The provider no longer exists.' },
  vozesSoDoElevenLabs: { titulo: 'No voices', mensagem: 'Voices belong to ElevenLabs: this provider has none.' },
  vozesContaDeOutroProvedor: { titulo: 'No account', mensagem: 'The account does not belong to this provider.' },
  vozesSemConta: { titulo: 'No account', mensagem: 'Connect an ElevenLabs account to see the voices.' },
  credencialIlegivel: { titulo: 'Unreadable credential', mensagem: 'This account’s credential could not be read. Replace the account’s key.' },
  vozesListaRecusada: { titulo: 'Could not list', mensagem: (p) => `ElevenLabs refused the voice list of ${p.conta}: ${p.motivo}` },
  vozNaoEncontrada: { titulo: 'Voice not found', mensagem: (p) => `The voice ${p.voz} is no longer in ${p.conta}.` },
  vozDaBiblioteca: {
    titulo: 'Library voice',
    mensagem: (p) => `${p.nome} came from the ElevenLabs library and belongs to whoever published it: the panel only deletes voices this account created or cloned.`,
  },
  vozPronta: { titulo: 'Premade voice', mensagem: (p) => `${p.nome} is an ElevenLabs premade voice: it cannot be deleted, only left unused.` },
  vozNaoApagada: { titulo: 'Could not delete', mensagem: (p) => `ElevenLabs did not delete ${p.nome}: ${p.motivo}` },
  previasNaoGeradas: { titulo: 'Could not generate', mensagem: (p) => `ElevenLabs did not generate the previews in ${p.conta}: ${p.motivo}` },
  semPrevias: { titulo: 'No previews', mensagem: 'ElevenLabs returned no preview. Try another description.' },
  vozNaoSalva: { titulo: 'Could not save', mensagem: (p) => `ElevenLabs did not save the voice in ${p.conta}: ${p.motivo}` },
  clonagemSemAutorizacao: { titulo: 'Authorization missing', mensagem: 'Confirm that you have authorization from the owner of this voice. Without it, the voice is not cloned.' },
  clonagemSemAudio: { titulo: 'Audio missing', mensagem: 'Choose at least one audio file with the voice (1 to 2 minutes of clean speech is enough).' },
  clonagemAudiosDemais: { titulo: 'Too many audio files', mensagem: (p) => `At most ${p.maximo} audio files per voice.` },
  clonagemNaoEAudio: { titulo: 'File that is not audio', mensagem: (p) => `Does not look like audio: ${p.arquivos.join(', ')}.` },
  clonagemAudiosGrandes: { titulo: 'Audio files too large', mensagem: 'The audio files add up to more than 50 MB. Send fewer or shorter samples.' },
  vozNaoClonada: { titulo: 'Could not clone', mensagem: (p) => `ElevenLabs did not clone the voice in ${p.conta}: ${p.motivo}` },
} satisfies TextosDasRecusas;
