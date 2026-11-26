// `chalk` (cores de terminal) do login pela CLI do 9router: devolve o texto sem cor. Qualquer encadeamento
// (`chalk.bold.red('x')`) funciona e devolve a string pura.
type Chalk = ((...textos: unknown[]) => string) & { [estilo: string]: Chalk };

function criar(): Chalk {
  const funcao = (...textos: unknown[]) => textos.map(String).join(' ');
  return new Proxy(funcao, { get: (_alvo, propriedade) => (propriedade === 'level' ? 0 : criar()) }) as Chalk;
}

const chalk = criar();
export default chalk;
