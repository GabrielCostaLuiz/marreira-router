'use client';
// Peças da verificação em duas etapas, usadas no primeiro acesso e em Segurança: os códigos de recuperação (mostrados
// uma vez) e a leitura do QR com a confirmação do primeiro código (sem ela, o 2FA não liga).
import { useMemo, useState, type FormEvent } from 'react';
import { renderSVG } from 'uqr';
import { Icone } from './icone';
import { semResposta, useEnvio } from './envio';
import { useResultado } from './resultado';
import { useTextos } from '@/i18n/cliente';
import { textosDoLogin } from '@/i18n/login';

export function CodigosDeRecuperacao({ codigos, aoContinuar, rotuloDoBotao }: { codigos: string[]; aoContinuar: () => void; rotuloDoBotao?: string }) {
  const { avisar } = useResultado();
  const t = useTextos(textosDoLogin).autenticador;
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
        onClick={() => navigator.clipboard?.writeText(codigos.join('\n')).then(() => avisar(t.copiados(codigos.length)), () => avisar(t.naoCopiou, 'stop'))}
      >
        <Icone nome="copy" />
        {t.copiar(codigos.length)}
      </button>
      <label className="check">
        <input type="checkbox" checked={guardou} onChange={(e) => setGuardou(e.currentTarget.checked)} />
        {t.guardei}
      </label>
      <button type="button" className="btn btn--primary btn--block btn--lg" disabled={!guardou} onClick={aoContinuar}>
        {rotuloDoBotao ?? t.configurar}
      </button>
    </div>
  );
}

export function ConfirmarAutenticador({ totpURI, aoConfirmar, rotuloDoBotao }: { totpURI: string; aoConfirmar: (codigo: string) => Promise<boolean>; rotuloDoBotao: string }) {
  const { conferir, mostrar } = useResultado();
  const t = useTextos(textosDoLogin).autenticador;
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
        <div className="totp-setup__qr" role="img" aria-label={t.qr} dangerouslySetInnerHTML={{ __html: qr }} />
        <div className="field">
          <span className="field__label">{t.semCamera}</span>
          <code className="totp-setup__secret">{segredo.replace(/(.{4})/g, '$1 ').trim()}</code>
        </div>
      </div>
      <form className="form" noValidate onSubmit={enviar}>
        <div className="field">
          <label htmlFor="a-code">{t.codigo}</label>
          <input className="input otp" id="a-code" name="code" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} placeholder="000000" title={t.seisDigitos} />
        </div>
        <button className="btn btn--primary btn--block btn--lg" type="submit" disabled={enviando}>
          {enviando ? t.conferindo : rotuloDoBotao}
        </button>
      </form>
    </div>
  );
}
