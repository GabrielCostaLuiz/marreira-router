'use client';
// Último recurso: erro no layout raiz. Substitui o documento inteiro e NÃO recebe os estilos globais, por isso o visual
// vai aqui dentro, só com o que o navegador já tem (segue o tema claro ou escuro do sistema).
export default function ErroGlobal({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, fontFamily: 'system-ui, sans-serif', colorScheme: 'light dark' }}>
        <title>Erro · Marreira Router</title>
        <main style={{ maxWidth: 440, display: 'grid', gap: 16, textAlign: 'center' }}>
          <h1 style={{ margin: 0, fontSize: 20 }}>O Marreira Router não conseguiu abrir</h1>
          <p style={{ margin: 0, lineHeight: 1.5 }}>Algo falhou antes de a página carregar. Tente de novo; se continuar, veja o log do servidor.</p>
          <button type="button" onClick={() => retry()} style={{ justifySelf: 'center', minHeight: 44, padding: '0 20px', fontSize: 16, borderRadius: 10, border: '1px solid currentColor', background: 'transparent', color: 'inherit', cursor: 'pointer' }}>
            Tentar de novo
          </button>
        </main>
      </body>
    </html>
  );
}
