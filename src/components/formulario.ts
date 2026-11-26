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
    return { rotulo, motivo: motivoDe(el), elemento: el };
  });
}

/**
 * O motivo pela validade nativa. "obrigatório" só quando o campo está vazio de fato: "700" num campo de 5 a 600 dizia
 * "obrigatório" na primeira versão. Controle próprio (aria-required, sem validade nativa) falta = obrigatório.
 */
function motivoDe(el: HTMLElement): string {
  const campo = el as HTMLInputElement;
  const v = campo.validity;
  if (!v || v.valueMissing) return 'obrigatório';
  if (v.customError) return campo.validationMessage;
  if (v.badInput) return 'não é um número';
  if (v.typeMismatch) return campo.type === 'url' ? 'endereço inválido (comece com http:// ou https://)' : campo.type === 'email' ? 'e-mail inválido' : 'formato inválido';
  if (v.patternMismatch) return el.title || 'formato inválido';
  if (v.tooShort) return `mínimo de ${campo.minLength} caracteres`;
  if (v.tooLong) return `máximo de ${campo.maxLength} caracteres`;
  if (v.rangeUnderflow) return `o mínimo é ${campo.min}`;
  if (v.rangeOverflow) return `o máximo é ${campo.max}`;
  if (v.stepMismatch) return campo.step === '1' || campo.step === '' ? 'use um número inteiro' : `use múltiplos de ${campo.step}`;
  // Controle próprio marcado com aria-required: a validade nativa não diz nada (campo escondido).
  return el.getAttribute('aria-required') === 'true' ? 'obrigatório' : campo.validationMessage || 'valor inválido';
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
