'use client';
// Os indicadores do que um modelo recebe num provedor (imagem, PDF, áudio). Ícone com o nome para leitor de tela e a
// dica dizendo por quais formatos de API chega; no cartão do provedor, a mesma informação por extenso (no toque não há
// dica).
import { Icone } from '@/components/icone';
import { useTextos } from '@/i18n/cliente';
import { textosDosAnexos } from '@/i18n/anexos';
import { anexosQueChegam, MAXIMO_DE_FORMATOS } from '@/lib/anexos';
import type { AnexosAceitos } from '@/server/anexos';

const ICONE_DO_ANEXO = { imagem: 'image', pdf: 'file', audio: 'mic' } as const;

export function IconesDeAnexo({ anexos }: { anexos: AnexosAceitos }) {
  const t = useTextos(textosDosAnexos);
  return (
    <>
      {anexosQueChegam(anexos).map((tipo) => {
        const dica = t.chegaPor(t.tipo[tipo], anexos[tipo].map((f) => t.formato[f]).join(', '));
        return (
          // `aria-label` em vez de um `.sr-only`: o texto absoluto escapava da rolagem da tabela e a página inteira passava
          // a rolar na horizontal no celular (339 px a 360 px de largura).
          <span key={tipo} className="anexo-icone" role="img" aria-label={dica} title={dica}>
            <Icone nome={ICONE_DO_ANEXO[tipo]} />
          </span>
        );
      })}
    </>
  );
}

/** "recebe imagem, PDF · PDF só por Chat Completions, Anthropic", ou "só texto". */
export function useTextoDosAnexos(): (anexos: AnexosAceitos) => string {
  const t = useTextos(textosDosAnexos);
  return (anexos) => {
    const chegam = anexosQueChegam(anexos);
    if (!chegam.length) return t.soTexto;
    const parciais = chegam.filter((tipo) => anexos[tipo].length < MAXIMO_DE_FORMATOS[tipo]);
    return [t.recebe(chegam.map((tipo) => t.noMeio[tipo]).join(', ')), ...parciais.map((tipo) => t.soPor(t.noMeio[tipo], anexos[tipo].map((f) => t.formato[f]).join(', ')))].join(' · ');
  };
}
