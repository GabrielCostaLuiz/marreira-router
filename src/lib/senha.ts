// Força da senha do painel: a mesma régua no medidor da tela e no servidor (que é quem decide). Mínimo de 12
// caracteres e nível 2 ("Razoável"); senha óbvia (123456, senha, admin, o próprio e-mail) zera.
export const TAMANHO_MINIMO = 12;

/** A cor de cada nível (0 a 4). O nome de cada um mora no dicionário (`senha.niveis`, em `src/i18n/pt/login.ts`). */
export const LAMPADA_DO_NIVEL = ['stop', 'stop', 'caution', 'go', 'go'] as const;

const OBVIAS = /^(123456|12345678|senha|password|admin|qwerty|gabriel|marreira|router)/i;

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

export type ProblemaDaSenha = 'senhaCurta' | 'senhaLonga' | 'senhaFraca';

/** null = aceita; senão, o código do motivo (o texto é `recusas[código]`, em `src/i18n/pt/login.ts`). */
export function problemaDaSenha(senha: string, email = ''): ProblemaDaSenha | null {
  if (senha.length < TAMANHO_MINIMO) return 'senhaCurta';
  if (senha.length > 256) return 'senhaLonga';
  if (nivelDaSenha(senha, email) < 2) return 'senhaFraca';
  return null;
}
