// Os três jeitos de montar um combo (só rótulo da lista; quem decide o roteamento são os estágios).
import type { TipoDoCombo } from '@/server/painel/combos';

export const TIPOS_DE_COMBO: Record<TipoDoCombo, { rotulo: string; descricao: string }> = {
  models: { rotulo: 'Cadeia de modelos', descricao: 'Um modelo por estágio; se falhar, tenta o próximo modelo.' },
  accounts: { rotulo: 'Mesmo modelo, várias contas', descricao: 'O mesmo modelo espalhado por contas de provedores diferentes.' },
  hybrid: { rotulo: 'Híbrido', descricao: 'Mistura: cada estágio escolhe modelo e conjunto de contas.' },
};
