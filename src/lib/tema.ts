// Tema claro/escuro: guardado num cookie que o servidor lê ao montar o <html> (nada pisca e não precisa de script
// inline antes da pintura, o que mantém a porta aberta para um CSP sem 'unsafe-inline').
export const COOKIE_DO_TEMA = 'mr-tema';
/** Menu da área recolhido no desktop (mesmo motivo do tema: o servidor já monta a casca do jeito certo). */
export const COOKIE_DO_MENU_RECOLHIDO = 'mr-menu-recolhido';
export type Tema = 'light' | 'dark';

export const temaValido = (valor: string | undefined | null): Tema => (valor === 'dark' ? 'dark' : 'light');
