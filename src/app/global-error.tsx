'use client';
// Último recurso: erro no layout raiz. Substitui o documento inteiro e NÃO recebe os estilos globais, por isso o visual
// vai aqui dentro, só com o que o navegador já tem (segue o tema claro ou escuro do sistema). Pelo mesmo motivo não há
// provedor de idioma: ele é lido direto do navegador.
import { useIdiomaDoNavegador } from '@/i18n/cliente';
import { textosGerais } from '@/i18n/geral';

export default function ErroGlobal({ retry }: { error: unknown; retry: () => void }) {
  const idioma = useIdiomaDoNavegador();
  const t = textosGerais[idioma].erro;
  return (
    <html lang={idioma}>
      <body style={{ margin: 0, minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, fontFamily: 'system-ui, sans-serif', colorScheme: 'light dark' }}>
        <title>{t.tituloDaAba}</title>
        <main style={{ maxWidth: 440, display: 'grid', gap: 16, textAlign: 'center' }}>
          <h1 style={{ margin: 0, fontSize: 20 }}>{t.global}</h1>
          <p style={{ margin: 0, lineHeight: 1.5 }}>{t.globalTexto}</p>
          <button type="button" onClick={() => retry()} style={{ justifySelf: 'center', minHeight: 44, padding: '0 20px', fontSize: 16, borderRadius: 10, border: '1px solid currentColor', background: 'transparent', color: 'inherit', cursor: 'pointer' }}>
            {t.tentarDeNovo}
          </button>
        </main>
      </body>
    </html>
  );
}
