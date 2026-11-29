import type { TextosDaSeguranca } from '../pt/seguranca';

export const seguranca = {
  duasEtapas: {
    titulo: 'Two-step verification',
    ligadaTexto: 'On: after the password, the panel asks for the code from the authenticator app or a recovery code.',
    desligadaTexto: 'Off: today the password alone opens the panel. Turn it on to also ask for the app code.',
    ligada: 'On',
    desligada: 'Off',
    novosCodigos: 'Generate new recovery codes',
    desligar: 'Turn off',
    ligar: 'Turn on',
  },

  chaves: {
    titulo: 'Passkeys',
    texto: 'Biometrics or a physical key (passkey): signs in without a password or a code, and cannot be stolen by a fake site.',
    semNome: 'Unnamed',
    cadastradaEm: (data) => `Added on ${data}`,
    dataDesconhecida: 'Date added unknown',
    sincronizada: 'synced to the device’s cloud',
    soNesteAparelho: 'this device only',
    nenhuma: 'No passkey registered.',
    nomeDaChave: 'Passkey name (optional)',
    exemplo: 'E.g.: laptop, phone',
    cadastrar: 'Register a passkey',
  },

  dialogo: {
    ligar: 'Turn on two-step verification',
    desligar: 'Turn off two-step verification',
    novosCodigos: 'Generate new recovery codes',
    codigos: 'Save the recovery codes',
    app: 'Authenticator app',
    remover: 'Remove the passkey?',
    suaSenha: 'Your password',
    senhaDica: 'To change two-step verification, confirm that it is you.',
    conferindo: 'Checking…',
    continuar: 'Continue',
    configurarApp: 'Set up the authenticator app',
    concluir: 'Done',
    ativar: 'Activate',
    removerTexto: (nome) => `“${nome}” will no longer sign in to this account. You can register it again later, on the same device.`,
  },

  ligar: {
    naoFoi: 'Could not turn on',
  },

  desligar: {
    naoFoi: 'Could not turn off',
    desligada: 'Two-step verification turned off',
    desligadaTexto: 'Signing in now asks only for the password (or the passkey). Turn it on again when you can.',
  },

  novosCodigos: {
    naoFoi: 'Could not generate the codes',
    gerados: 'New codes generated',
    geradosTexto: 'The previous codes no longer work.',
  },

  codigo: {
    incorreto: 'Wrong code',
    incorretoTexto: 'Check your phone’s clock: the code changes every 30 seconds.',
    ligada: 'Two-step verification turned on',
    ligadaTexto: 'From your next sign-in on, the panel asks for the app code after the password.',
  },

  cadastro: {
    naoFoi: 'Could not register the passkey',
    naoFoiTexto: 'The browser could not create the passkey. In development, use http://localhost (not 127.0.0.1).',
    cadastrada: 'Passkey registered',
    cadastradaTexto: 'Next time you sign in, use “Sign in with a passkey”: it skips the password and the code.',
  },

  remocao: {
    removida: 'Passkey removed',
    removidaTexto: (nome) => `“${nome}” no longer signs in to this account.`,
  },

  erros: {
    senhaIncorreta: 'Wrong password.',
    confiraASenha: 'Check the password and try again.',
    chaveNaoEncontrada: 'That passkey was not found. Refresh the page and check the list.',
    tenteDeNovo: 'Try again.',
  },
} satisfies TextosDaSeguranca;
