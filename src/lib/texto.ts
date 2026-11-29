// Comparação de texto para busca: sem acento e sem diferença de maiúscula ("configuracoes" acha "Configurações").
export const semAcento = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
