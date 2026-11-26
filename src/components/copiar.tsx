'use client';
// Copiar para a área de transferência (aviso leve, não modal): o bloco de código e o texto com botão de copiar.
import { useCallback } from 'react';
import { Icone } from './icone';
import { useResultado } from './resultado';

export function useCopiar() {
  const { avisar } = useResultado();
  return useCallback(
    (texto: string, aviso = 'Copiado para a área de transferência') => {
      const deuCerto = () => avisar(aviso);
      const deuErrado = () => avisar('Não deu para copiar: selecione o texto e use Ctrl+C.', 'stop');
      if (navigator.clipboard && window.isSecureContext) return void navigator.clipboard.writeText(texto).then(deuCerto, deuErrado);
      // Fora de HTTPS (painel por IP na rede local) a API de clipboard não existe: cópia pelo método antigo.
      const area = document.createElement('textarea');
      area.value = texto;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        if (document.execCommand('copy')) deuCerto();
        else deuErrado();
      } catch {
        deuErrado();
      }
      area.remove();
    },
    [avisar],
  );
}

export function BlocoDeCodigo({ titulo, codigo, terminal }: { titulo: string; codigo: string; terminal?: boolean }) {
  const copiar = useCopiar();
  return (
    <div className="code">
      <div className="code__head">
        <Icone nome={terminal ? 'terminal' : 'file'} />
        <span>{titulo}</span>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => copiar(codigo)}>
          <Icone nome="copy" />
          Copiar
        </button>
      </div>
      <pre>
        <code>{codigo}</code>
      </pre>
    </div>
  );
}

export function CopiaEmLinha({ texto, rotulo = 'Copiar' }: { texto: string; rotulo?: string }) {
  const copiar = useCopiar();
  return (
    <span className="inline-copy">
      <span>{texto}</span>
      <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={rotulo} onClick={() => copiar(texto)}>
        <Icone nome="copy" />
      </button>
    </span>
  );
}
