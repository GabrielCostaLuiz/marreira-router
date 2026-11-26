// Força da senha do painel: a mesma régua no medidor da tela e no servidor (que é quem decide). Mínimo de 12
// caracteres e nível 2 ("Razoável"); senha óbvia (123456, senha, admin, o próprio e-mail) zera.
export const TAMANHO_MINIMO = 12;

export const NIVEIS = [
  { rotulo: 'Fraca demais', lampada: 'stop' },
  { rotulo: 'Fraca', lampada: 'stop' },
  { rotulo: 'Razoável', lampada: 'caution' },
  { rotulo: 'Boa', lampada: 'go' },
  { rotulo: 'Forte', lampada: 'go' },
] as const;

const OBVIAS = /^(123456|12345678|senha|password|admin|qwerty|marreira|router)/i;

export function nivelDaSenha(senha: string, email = ''): number {
  if (OBVIAS.test(senha)) return 0;
  const usuario = email.split('@')[0]?.toLowerCase() ?? '';
  if (usuario.length >= 4 && senha.toLowerCase().includes(usuario)) return 0;
  if (/^(.)\1+$/.test(senha)) return 0;
  let nivel = 0;
  if (senha.length >= TAMANHO_MINIMO) nivel += 1;
  if (senha.length >= 16) nivel += 1;
  if (/[a-z]/.test(senha) && /[A-Z]/.test(senha)) nivel += 1;
  if (/\d/.test(senha)) nivel += 1;
  if (/[^A-Za-z0-9]/.test(senha)) nivel += 1;
  return Math.min(4, nivel);
}

/** null = aceita; texto = o motivo da recusa, pronto para a tela. */
export function problemaDaSenha(senha: string, email = ''): string | null {
  if (senha.length < TAMANHO_MINIMO) return `Use pelo menos ${TAMANHO_MINIMO} caracteres.`;
  if (senha.length > 256) return 'Use no máximo 256 caracteres.';
  if (nivelDaSenha(senha, email) < 2) return 'Senha fraca demais: misture letras maiúsculas e minúsculas, números e símbolos, e evite o óbvio.';
  return null;
}
