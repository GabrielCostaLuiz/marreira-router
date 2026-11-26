'use client';
// Conferência dos obrigatórios ANTES de a requisição sair, em duas metades: a validação nativa (required, email,
// minLength, pattern) para os campos de verdade, e `aria-required="true"` para os controles próprios (que entregam o
// valor num campo escondido, e campo escondido é barrado da validação nativa). Lista TUDO de uma vez.
export type CampoFaltando = { rotulo: string; motivo: string; elemento: HTMLElement };

export function camposFaltando(formulario: HTMLFormElement): CampoFaltando[] {
  const faltando: HTMLElement[] = [];
  formulario.querySelectorAll('.field.is-invalid').forEach((f) => f.classList.remove('is-invalid'));
  formulario.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea').forEach((el) => {
    if (el.disabled || el.type === 'hidden') return;
    if (el.willValidate && !el.checkValidity()) faltando.push(el);
  });
  formulario.querySelectorAll<HTMLElement>('[aria-required="true"]').forEach((el) => {
    if (el.dataset.valid === '1' || faltando.includes(el)) return;
    faltando.push(el);
  });
  return faltando.map((el) => {
    const campo = el.closest('.field');
    campo?.classList.add('is-invalid');
    const rotulo = el.dataset.label ?? campo?.querySelector('label, .field__label')?.textContent?.replace('*', '').trim() ?? (el as HTMLInputElement).name ?? 'campo';
    const v = (el as HTMLInputElement).validity;
    let motivo = 'obrigatório';
    if (v?.customError) motivo = (el as HTMLInputElement).validationMessage;
    else if (v?.typeMismatch) motivo = 'formato inválido';
    else if (v?.patternMismatch) motivo = el.title || 'formato inválido';
    else if (v?.tooShort) motivo = `mínimo de ${(el as HTMLInputElement).minLength} caracteres`;
    return { rotulo, motivo, elemento: el };
  });
}

/** Vai até o campo: abre o <details> que o contém, rola até o meio da tela e foca. */
export function irParaOCampo(el: HTMLElement): void {
  const detalhes = el.closest('details');
  if (detalhes) detalhes.open = true;
  // Controle próprio entrega o valor num campo escondido, que não rola nem recebe foco: vai ao bloco que o contém e
  // foca o primeiro controle de verdade dele.
  const escondido = el instanceof HTMLInputElement && el.type === 'hidden';
  const alvo = escondido ? ((el.closest('fieldset, .card, section') as HTMLElement | null) ?? el.parentElement ?? el) : el;
  alvo.scrollIntoView({ block: escondido ? 'start' : 'center', behavior: 'smooth' });
  const focavel = escondido ? alvo.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea, button') : el;
  setTimeout(() => focavel?.focus({ preventScroll: true }), 250);
}
