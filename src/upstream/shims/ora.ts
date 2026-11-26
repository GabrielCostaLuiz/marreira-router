// `ora` (spinner de terminal) do login pela CLI do 9router: sem terminal no servidor, todo método é mudo.
type Spinner = {
  text: string;
  start(texto?: string): Spinner;
  stop(): Spinner;
  succeed(texto?: string): Spinner;
  fail(texto?: string): Spinner;
  warn(texto?: string): Spinner;
  info(texto?: string): Spinner;
};

export default function ora(opcoes?: string | { text?: string }): Spinner {
  const spinner: Spinner = {
    text: typeof opcoes === 'string' ? opcoes : (opcoes?.text ?? ''),
    start: () => spinner,
    stop: () => spinner,
    succeed: () => spinner,
    fail: () => spinner,
    warn: () => spinner,
    info: () => spinner,
  };
  return spinner;
}
