'use client';
// Conferência dos obrigatórios ANTES de a requisição sair, em duas metades: a validação nativa (required, email,
// minLength, pattern) para os campos de verdade, e `aria-required="true"` para os controles próprios (que entregam o
// valor num campo escondido, e campo escondido é barrado da validação nativa). Lista TUDO de uma vez.
import type { TextosDosModais } from '@/i18n/pt/modais';

/** `vazio`: o campo obrigatório está em branco (o resto é valor fora da faixa ou do formato). */
export type CampoFaltando = { rotulo: string; motivo: string; vazio: boolean; elemento: HTMLElement };

export function camposFaltando(formulario: HTMLFormElement, t: TextosDosModais): CampoFaltando[] {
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
    const rotulo = el.dataset.label ?? campo?.querySelector('label, .field__label')?.textContent?.replace('*', '').trim() ?? (el as HTMLInputElement).name ?? t.campo;
    return { rotulo, ...motivoDe(el, t.motivo), elemento: el };
  });
}

/**
 * O motivo pela validade nativa. "obrigatório" só quando o campo está vazio de fato: "700" num campo de 5 a 600 dizia
 * "obrigatório" na primeira versão. Controle próprio (aria-required, sem validade nativa) falta = obrigatório.
 */
function motivoDe(el: HTMLElement, t: TextosDosModais['motivo']): { motivo: string; vazio: boolean } {
  const campo = el as HTMLInputElement;
  const v = campo.validity;
  if (!v || v.valueMissing) return { motivo: t.obrigatorio, vazio: true };
  const outro = (motivo: string) => ({ motivo, vazio: false });
  if (v.customError) return outro(campo.validationMessage);
  if (v.badInput) return outro(t.naoENumero);
  if (v.typeMismatch) return outro(campo.type === 'url' ? t.enderecoInvalido : campo.type === 'email' ? t.emailInvalido : t.formatoInvalido);
  if (v.patternMismatch) return outro(el.title || t.formatoInvalido);
  if (v.tooShort) return outro(t.minimoDeCaracteres(campo.minLength));
  if (v.tooLong) return outro(t.maximoDeCaracteres(campo.maxLength));
  if (v.rangeUnderflow) return outro(t.oMinimoE(campo.min));
  if (v.rangeOverflow) return outro(t.oMaximoE(campo.max));
  if (v.stepMismatch) return outro(campo.step === '1' || campo.step === '' ? t.numeroInteiro : t.multiplosDe(campo.step));
  // Controle próprio marcado com aria-required: a validade nativa não diz nada (campo escondido).
  if (el.getAttribute('aria-required') === 'true') return { motivo: t.obrigatorio, vazio: true };
  return outro(campo.validationMessage || t.valorInvalido);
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
