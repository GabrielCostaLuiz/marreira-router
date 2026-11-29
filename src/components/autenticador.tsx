'use client';
// Peças da verificação em duas etapas, usadas no primeiro acesso e em Segurança: os códigos de recuperação (mostrados
// uma vez) e a leitura do QR com a confirmação do primeiro código (sem ela, o 2FA não liga).
import { useMemo, useState, type FormEvent } from 'react';
import { renderSVG } from 'uqr';
import { Icone } from './icone';
import { semResposta, useEnvio } from './envio';
import { useResultado } from './resultado';

export function CodigosDeRecuperacao({ codigos, aoContinuar, rotuloDoBotao = 'Configurar o app autenticador' }: { codigos: string[]; aoContinuar: () => void; rotuloDoBotao?: string }) {
  const { avisar } = useResultado();
  const [guardou, setGuardou] = useState(false);
  return (
    <div className="stack-4">
      <div className="recovery">
        {codigos.map((c) => (
          <code key={c}>{c}</code>
        ))}
      </div>
      <button
        type="button"
        className="btn btn--block"
        onClick={() => navigator.clipboard?.writeText(codigos.join('\n')).then(() => avisar(`Os ${codigos.length} códigos foram copiados.`), () => avisar('Não consegui copiar: selecione e copie à mão.', 'stop'))}
      >
        <Icone nome="copy" />
        Copiar os {codigos.length} códigos
      </button>
      <label className="check">
        <input type="checkbox" checked={guardou} onChange={(e) => setGuardou(e.currentTarget.checked)} />
        Guardei os códigos num lugar seguro
      </label>
      <button type="button" className="btn btn--primary btn--block btn--lg" disabled={!guardou} onClick={aoContinuar}>
        {rotuloDoBotao}
      </button>
    </div>
  );
}

export function ConfirmarAutenticador({ totpURI, aoConfirmar, rotuloDoBotao }: { totpURI: string; aoConfirmar: (codigo: string) => Promise<boolean>; rotuloDoBotao: string }) {
  const { conferir, mostrar } = useResultado();
  const [enviando, chamar] = useEnvio();
  const qr = useMemo(() => renderSVG(totpURI, { border: 1 }), [totpURI]);
  const segredo = new URL(totpURI).searchParams.get('secret') ?? '';

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!conferir(form)) return;
    const r = await chamar(() => aoConfirmar(String(new FormData(form).get('code')).trim()));
    if (semResposta(r)) mostrar(r);
  }

  return (
    <div className="stack-4">
      <div className="totp-setup">
        <div className="totp-setup__qr" role="img" aria-label="QR do autenticador" dangerouslySetInnerHTML={{ __html: qr }} />
        <div className="field">
          <span className="field__label">Sem câmera? Digite a chave</span>
          <code className="totp-setup__secret">{segredo.replace(/(.{4})/g, '$1 ').trim()}</code>
        </div>
      </div>
      <form className="form" noValidate onSubmit={enviar}>
        <div className="field">
          <label htmlFor="a-code">Código que o app mostra</label>
          <input className="input otp" id="a-code" name="code" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} placeholder="000000" title="6 dígitos" />
        </div>
        <button className="btn btn--primary btn--block btn--lg" type="submit" disabled={enviando}>
          {enviando ? 'Conferindo…' : rotuloDoBotao}
        </button>
      </form>
    </div>
  );
}
