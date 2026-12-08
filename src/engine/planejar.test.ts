// Cenários do Simulador do protótipo, agora contra o motor de verdade.
import { describe, expect, it } from 'vitest';
import { contasNoEscopo, planejar, planoParaOCliente } from './planejar';
import { AGORA, chaveDeExemplo, fotoDeExemplo, pedidoDeExemplo } from './teste/foto-de-exemplo';
import type { Plano } from './tipos';

const refs = (plano: Plano, estagio = 0) => plano.estagios[estagio]?.candidatas.map((c) => c.ref) ?? [];
const motivoDe = (plano: Plano, ref: string, estagio = 0) => plano.estagios[estagio]?.excluidas.find((e) => e.ref === ref)?.motivo;

describe('chave', () => {
  it('revogada → 401', () => {
    expect(planejar(fotoDeExemplo(), pedidoDeExemplo({ chave: chaveDeExemplo({ status: 'revoked' }) })).bloqueio).toMatchObject({ http: 401, codigo: 'chave_revogada' });
  });

  it('expirada → 401', () => {
    expect(planejar(fotoDeExemplo(), pedidoDeExemplo({ chave: chaveDeExemplo({ expiraEm: AGORA - 1 }) })).bloqueio).toMatchObject({ http: 401, codigo: 'chave_expirada' });
  });

  it('IP fora da lista → 403, com o IP no motivo', () => {
    const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ ip: '177.12.40.9', chave: chaveDeExemplo({ seguranca: { ips: ['127.0.0.1/32', '192.168.0.0/24'] } }) }));
    expect(plano.bloqueio).toMatchObject({ http: 403, codigo: 'ip_recusado' });
    expect(plano.bloqueio?.mensagem).toContain('177.12.40.9');
  });

  it('IP desconhecido com lista definida: recusa e diz por quê (falha fechada)', () => {
    const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ ip: null, chave: chaveDeExemplo({ seguranca: { ips: ['127.0.0.1/32'] } }) }));
    expect(plano.bloqueio).toMatchObject({ http: 403, codigo: 'ip_recusado' });
    expect(plano.bloqueio?.mensagem).toContain('MR_PROXIES_CONFIAVEIS');
  });

  it('escopo: contas escolhidas + provedor inteiro + pool', () => {
    const escopo = contasNoEscopo(chaveDeExemplo(), fotoDeExemplo());
    expect(escopo.has('cc.principal')).toBe(true);
    expect(escopo.has('cc.pessoal')).toBe(false);
    expect(escopo.has('cx.secundaria')).toBe(true);
    expect(escopo.has('gh.empresa')).toBe(false);
  });
});

describe('seletor de contas', () => {
  it('cc/claude-opus-5-5@principal: só a conta pedida; as outras saem com o motivo', () => {
    const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'cc/claude-opus-5-5@principal' }));
    expect(plano.bloqueio).toBeNull();
    expect(refs(plano)).toEqual(['cc@principal']);
    expect(motivoDe(plano, 'cc@time-b')).toContain('não bate com o seletor');
    expect(motivoDe(plano, 'cc@pessoal')).toBe('fora do escopo da chave');
  });

  it('X-MR-Accounts soma ao seletor do modelo; X-MR-Exclude tira', () => {
    const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'cc/claude-opus-5-5', excluirDoCabecalho: ['principal'] }));
    expect(refs(plano)).toEqual(['cc@time-b']);
  });

  it('chave sem permissão de escolher conta recusa o seletor → 403', () => {
    const chave = chaveDeExemplo({ escopo: { providers: { cc: { mode: 'all' } }, clientSelect: false } });
    expect(planejar(fotoDeExemplo(), pedidoDeExemplo({ chave, modelo: 'cc/claude-opus-5-5@principal' })).bloqueio).toMatchObject({ http: 403, codigo: 'seletor_recusado' });
  });

  it('pedir pelo nome uma conta fora do escopo não fura o escopo', () => {
    const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'cc/claude-opus-5-5@pessoal' }));
    expect(plano.bloqueio).toMatchObject({ http: 503, codigo: 'sem_rota' });
    expect(motivoDe(plano, 'cc@pessoal')).toBe('fora do escopo da chave');
  });
});

describe('combo por estágios', () => {
  it('dev-pesado: pool Claude Max por cota (folga maior primeiro), depois Codex e GLM', () => {
    const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'dev-pesado' }));
    expect(plano.comboId).toBe('dev-pesado');
    expect(plano.estagios).toHaveLength(3);
    expect(refs(plano, 0)).toEqual(['cc@principal', 'cc@time-b']);
    expect(plano.estagios[0]?.candidatas[0]?.motivo).toBe('folga de 36% na cota');
    expect(refs(plano, 1)).toEqual(['cx@principal', 'cx@secundaria']);
    expect(refs(plano, 2)).toEqual(['glm@coding']);
    expect(plano.estagios[2]?.avancaEm).toEqual(['quota', '5xx']);
  });

  it('rodízio: a vez do alvo gira a ordem', () => {
    const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'dev-pesado', rodizio: () => 1 }));
    expect(refs(plano, 1)).toEqual(['cx@secundaria', 'cx@principal']);
  });

  it('afinidade de sessão: a conta lembrada vai para a frente no estágio sticky', () => {
    const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'dev-pesado', sessao: 'repo#feat-42', afinidade: () => 'cc.time-b' }));
    expect(refs(plano, 0)).toEqual(['cc@time-b', 'cc@principal']);
    expect(plano.estagios[0]?.candidatas[0]?.motivo).toContain('afinidade de sessão');
  });

  it('combo desativado → 503', () => {
    expect(planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'offline' })).bloqueio).toMatchObject({ http: 503, codigo: 'combo_inativo' });
  });
});

describe('regras e modelo fixo', () => {
  it('Claude Code pedindo haiku vai para o combo barato (regra r1)', () => {
    const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'claude-haiku-5-5', userAgent: 'claude-cli/2.4.1 (external, cli)' }));
    expect(plano.regras).toEqual(['r1']);
    expect(plano.comboId).toBe('rapido-barato');
    expect(refs(plano, 0)).toEqual(['glm@coding']);
  });

  it('regra que troca a rota vale mesmo quando a chave não libera o destino (decisão do admin)', () => {
    const chave = chaveDeExemplo({ modelos: { mode: 'list', list: ['claude-haiku-5-5'], combos: [] } });
    const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ chave, modelo: 'claude-haiku-5-5', userAgent: 'claude-cli/2.4.1' }));
    expect(plano.bloqueio).toBeNull();
    expect(plano.comboId).toBe('rapido-barato');
  });

  it('modelo fixo da chave troca qualquer pedido', () => {
    const chave = chaveDeExemplo({ escopo: { providers: { cx: { mode: 'all' } }, pools: ['gpt'] }, modelos: { mode: 'list', combos: ['revisao-codigo'], forced: 'revisao-codigo' } });
    const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ chave, modelo: 'qualquer-coisa' }));
    expect(plano.comboId).toBe('revisao-codigo');
    expect(plano.passos.find((p) => p.titulo === 'Modelo fixo da chave')).toBeDefined();
  });
});

describe('modelos liberados pela chave', () => {
  const chave = chaveDeExemplo({ escopo: { providers: { cx: { mode: 'all' } }, pools: ['gpt'] }, modelos: { mode: 'pattern', list: ['gpt-*'], combos: ['revisao-codigo'] } });

  it('padrão gpt-*: libera gpt-5.5, recusa claude → 403', () => {
    expect(planejar(fotoDeExemplo(), pedidoDeExemplo({ chave, modelo: 'gpt-5.5' })).bloqueio).toBeNull();
    expect(planejar(fotoDeExemplo(), pedidoDeExemplo({ chave, modelo: 'claude-opus-5-5' })).bloqueio).toMatchObject({ http: 403, codigo: 'modelo_fora_da_chave' });
  });

  it('combo fora da lista da chave → 403', () => {
    expect(planejar(fotoDeExemplo(), pedidoDeExemplo({ chave, modelo: 'dev-pesado' })).bloqueio).toMatchObject({ http: 403, codigo: 'modelo_fora_da_chave' });
  });
});

describe('capacidade e contexto (o 9router trocava calado)', () => {
  it('pedido com imagem tira o modelo sem visão, com o motivo', () => {
    const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'rapido-barato', temImagem: true }));
    expect(refs(plano, 0)).toEqual([]);
    expect(motivoDe(plano, 'glm@coding', 0)).toBe('GLM-5.1 Air não tem visão e o pedido traz imagem');
    expect(plano.bloqueio).toMatchObject({ http: 400, codigo: 'anexo_sem_suporte' });
  });

  describe('anexo que não chega (o motor do 9router apagava o arquivo sem erro)', () => {
    // Só o Claude recebe PDF; no Codex a tradução perde o arquivo.
    const soClaude = { tipos: ['pdf' as const], chega: (p: { id: string }) => (p.id === 'cc' ? ('chega' as const) : p.id === 'cx' ? ('conversao' as const) : ('modelo' as const)) };

    it('quem não recebe fica fora com o motivo certo; os outros seguem', () => {
      const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'dev-pesado', anexos: soClaude }));
      expect(refs(plano, 0)).toEqual(['cc@principal', 'cc@time-b']);
      expect(refs(plano, 1)).toEqual([]);
      expect(motivoDe(plano, 'cx@principal', 1)).toBe('o roteador não converte PDF ou arquivo deste formato de API para OpenAI Codex');
      expect(motivoDe(plano, 'glm@coding', 2)).toMatch(/em GLM \(Z\.ai\) não recebe PDF ou arquivo, e o pedido traz$/);
      expect(plano.bloqueio).toBeNull();
    });

    it('ninguém recebe: 400 que diz o que fazer (esperar não resolve), antes do 400 do schema', () => {
      const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'rapido-barato', anexos: soClaude, garanteSchema: () => true }));
      expect(plano.bloqueio).toMatchObject({ http: 400, codigo: 'anexo_sem_suporte', mensagem: expect.stringContaining('PDF ou arquivo') });
    });

    it('o inverso: quem recebe existe mas está em espera → 503 de sempre, não 400', () => {
      const foto = fotoDeExemplo();
      foto.contas = foto.contas.map((c) => (c.provedorId === 'cc' ? { ...c, status: 'cooldown', cooldownAte: AGORA + 60_000 } : c));
      const plano = planejar(foto, pedidoDeExemplo({ modelo: 'dev-pesado', anexos: soClaude }));
      expect(plano.bloqueio).toMatchObject({ http: 503, codigo: 'sem_rota' });
    });
  });

  describe('pedido com JSON schema (decidido em 26/11/2026: conta que não garante fica fora)', () => {
    const soClaudeECodex = (p: { id: string }) => p.id === 'cc' || p.id === 'cx';

    it('o estágio de quem não garante fica sem candidata, com o motivo; os outros seguem', () => {
      const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'dev-pesado', garanteSchema: soClaudeECodex }));
      expect(refs(plano, 0)).toEqual(['cc@principal', 'cc@time-b']);
      expect(refs(plano, 1)).toEqual(['cx@principal', 'cx@secundaria']);
      expect(refs(plano, 2)).toEqual([]);
      expect(motivoDe(plano, 'glm@coding', 2)).toBe('GLM (Z.ai) não garante o JSON schema pedido');
      expect(plano.bloqueio).toBeNull();
    });

    it('nenhuma conta da rota garante: 400 que diz por quê (esperar não resolve)', () => {
      const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'rapido-barato', garanteSchema: soClaudeECodex }));
      expect(plano.bloqueio).toMatchObject({ http: 400, codigo: 'schema_sem_garantia' });
    });

    it('o inverso: quem garante existe mas está em espera → 503 de sempre, não 400', () => {
      const foto = fotoDeExemplo();
      foto.contas = foto.contas.map((c) => (c.provedorId === 'cc' ? { ...c, status: 'cooldown', cooldownAte: AGORA + 60_000 } : c));
      const plano = planejar(foto, pedidoDeExemplo({ modelo: 'cc/claude-opus-5-5', garanteSchema: soClaudeECodex }));
      expect(plano.bloqueio).toMatchObject({ http: 503, codigo: 'sem_rota' });
    });

    it('sem schema no pedido, nada muda', () => {
      const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'rapido-barato' }));
      expect(refs(plano, 0)).toEqual(['glm@coding']);
    });
  });

  describe('pedido de mídia (embeddings, imagem, fala, transcrição)', () => {
    const soCodex = { nome: 'embeddings', serve: (p: { id: string }) => p.id === 'cx' };

    it('provedor que não faz o serviço fica fora, com o motivo; os outros seguem', () => {
      const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'dev-pesado', servico: soCodex }));
      expect(refs(plano, 0)).toEqual([]);
      expect(motivoDe(plano, 'cc@principal', 0)).toBe('Claude Code não faz embeddings');
      expect(refs(plano, 1)).toEqual(['cx@principal', 'cx@secundaria']);
      expect(plano.bloqueio).toBeNull();
    });

    it('ninguém na rota faz: 400 que diz por quê (esperar não resolve)', () => {
      const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'rapido-barato', servico: soCodex }));
      expect(plano.bloqueio).toMatchObject({ http: 400, codigo: 'servico_sem_provedor' });
    });

    it('o inverso: quem faz existe mas está em espera → 503 de sempre, não 400', () => {
      const foto = fotoDeExemplo();
      foto.contas = foto.contas.map((c) => (c.provedorId === 'cx' ? { ...c, status: 'cooldown', cooldownAte: AGORA + 60_000 } : c));
      const plano = planejar(foto, pedidoDeExemplo({ modelo: 'dev-pesado', servico: soCodex }));
      expect(plano.bloqueio).toMatchObject({ http: 503, codigo: 'sem_rota' });
    });
  });

  describe('serviço sem modelo (busca, vídeo)', () => {
    const soGlm = { nome: 'busca', serve: (p: { id: string }) => p.id === 'glm', semModelo: true };

    it('nenhum provedor lista "search", mas quem faz o serviço entra; quem não faz sai com o motivo', () => {
      const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'search', servico: soGlm }));
      expect(plano.bloqueio).toBeNull();
      expect(refs(plano, 0)).toEqual(['glm@coding']);
      expect(motivoDe(plano, 'cc@principal', 0)).toBe('Claude Code não faz busca');
    });

    it('sem o `semModelo` o mesmo pedido continua 404 (conversa e os serviços com modelo não mudam)', () => {
      const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'search', servico: { nome: 'busca', serve: soGlm.serve } }));
      expect(plano.bloqueio).toMatchObject({ http: 404, codigo: 'modelo_desconhecido' });
    });

    it('o prefixo escolhe o provedor, e ele tem de fazer o serviço', () => {
      expect(refs(planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'glm/search', servico: soGlm })), 0)).toEqual(['glm@coding']);
      const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'cx/search', servico: soGlm }));
      expect(plano.bloqueio).toMatchObject({ http: 400, codigo: 'servico_sem_provedor' });
    });

    it('ninguém faz o serviço: 400 que diz por quê', () => {
      const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'search', servico: { ...soGlm, serve: () => false } }));
      expect(plano.bloqueio).toMatchObject({ http: 400, codigo: 'servico_sem_provedor' });
    });

    it('quem faz existe mas está em espera: 503 de sempre, não 400', () => {
      const foto = fotoDeExemplo();
      foto.contas = foto.contas.map((c) => (c.provedorId === 'glm' ? { ...c, status: 'cooldown', cooldownAte: AGORA + 60_000 } : c));
      const plano = planejar(foto, pedidoDeExemplo({ modelo: 'search', servico: soGlm }));
      expect(plano.bloqueio).toMatchObject({ http: 503, codigo: 'sem_rota' });
    });
  });

  it('pedido maior que o contexto do modelo: candidata sai antes de gastar uma tentativa', () => {
    const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'dev-pesado', tokensDeEntrada: 300_000 }));
    expect(refs(plano, 0)).toEqual([]);
    expect(motivoDe(plano, 'cc@principal', 0)).toContain('menor que o pedido');
    expect(refs(plano, 1)).toEqual(['cx@principal', 'cx@secundaria']);
  });
});

describe('estado das contas', () => {
  it('conta em espera sai com a hora de volta; passada a hora, volta a servir', () => {
    const chave = chaveDeExemplo({ escopo: { providers: { cc: { mode: 'all' } }, clientSelect: true } });
    const emEspera = planejar(fotoDeExemplo(), pedidoDeExemplo({ chave, modelo: 'cc/claude-opus-5-5@pessoal' }));
    expect(motivoDe(emEspera, 'cc@pessoal')).toBe('em espera até 10:52 (429 · janela de 5 h esgotada)');
    expect(emEspera.bloqueio?.mensagem).toContain('A primeira conta volta às 10:52');
    const depois = planejar(fotoDeExemplo(), pedidoDeExemplo({ chave, modelo: 'cc/claude-opus-5-5@pessoal', agora: AGORA + 30 * 60_000 }));
    expect(refs(depois)).toEqual(['cc@pessoal']);
  });

  describe('teto de pedidos simultâneos da conta', () => {
    const chave = chaveDeExemplo({ escopo: { providers: { cc: { mode: 'all' } }, clientSelect: true } });
    const comTeto = (maxSimultaneas: number, emCurso: number) => {
      const foto = fotoDeExemplo();
      foto.contas = foto.contas.map((c) => (c.id === 'cc.principal' ? { ...c, maxSimultaneas, emCurso } : c));
      return foto;
    };

    it('conta no teto sai da rota com o motivo, e o pedido vai para outra conta do provedor', () => {
      const plano = planejar(comTeto(2, 2), pedidoDeExemplo({ chave, modelo: 'cc/claude-opus-5-5' }));
      expect(refs(plano)).not.toContain('cc@principal');
      expect(refs(plano)).toContain('cc@time-b');
      expect(motivoDe(plano, 'cc@principal')).toBe('no teto de pedidos simultâneos da conta (2 de 2)');
    });

    it('abaixo do teto a conta serve; sem teto (0) a contagem não importa', () => {
      expect(refs(planejar(comTeto(2, 1), pedidoDeExemplo({ chave, modelo: 'cc/claude-opus-5-5@principal' })))).toEqual(['cc@principal']);
      expect(refs(planejar(comTeto(0, 50), pedidoDeExemplo({ chave, modelo: 'cc/claude-opus-5-5@principal' })))).toEqual(['cc@principal']);
    });

    it('só havia essa conta: 429 conta_ocupada (esperar resolve), não o 503 de "sem conta"', () => {
      const plano = planejar(comTeto(1, 1), pedidoDeExemplo({ chave, modelo: 'cc/claude-opus-5-5@principal' }));
      expect(plano.bloqueio).toMatchObject({ http: 429, codigo: 'conta_ocupada' });
      expect(plano.bloqueio?.mensagem).toContain('teto de pedidos simultâneos');
    });

    it('o inverso: conta em espera de cota continua 503, mesmo com outra no teto', () => {
      const foto = comTeto(1, 1);
      foto.contas = foto.contas.map((c) => (c.id === 'cc.time-b' ? { ...c, status: 'cooldown', cooldownAte: AGORA + 60_000 } : c));
      const plano = planejar(foto, pedidoDeExemplo({ chave, modelo: 'cc/claude-opus-5-5@{principal,time-b}' }));
      // Uma no teto e a outra em espera: a que vaga em instantes manda, então o cliente repete (429), não desiste (503).
      expect(plano.bloqueio).toMatchObject({ http: 429, codigo: 'conta_ocupada' });
      const soEmEspera = planejar(foto, pedidoDeExemplo({ chave, modelo: 'cc/claude-opus-5-5@time-b' }));
      expect(soEmEspera.bloqueio).toMatchObject({ http: 503, codigo: 'sem_rota' });
    });
  });

  it('espera de UM modelo tira a conta só daquele modelo: os outros modelos dela seguem servindo', () => {
    const chave = chaveDeExemplo({ escopo: { providers: { cc: { mode: 'all' } }, clientSelect: true } });
    const foto = fotoDeExemplo();
    foto.contas = foto.contas.map((c) => (c.id === 'cc.principal' ? { ...c, esperasPorModelo: { 'claude-opus-5-5': { ate: AGORA + 20 * 60_000, erro: '429 · cota semanal do Opus' } } } : c));
    const opus = planejar(foto, pedidoDeExemplo({ chave, modelo: 'cc/claude-opus-5-5@principal' }));
    expect(refs(opus)).toEqual([]);
    expect(motivoDe(opus, 'cc@principal')).toBe('claude-opus-5-5 em espera nesta conta até 10:50 (429 · cota semanal do Opus)');
    expect(opus.bloqueio?.mensagem).toContain('A primeira conta volta às 10:50');
    expect(refs(planejar(foto, pedidoDeExemplo({ chave, modelo: 'cc/claude-sonnet-5-5@principal' })))).toEqual(['cc@principal']);
    // Vencida a espera, o modelo volta.
    expect(refs(planejar(foto, pedidoDeExemplo({ chave, modelo: 'cc/claude-opus-5-5@principal', agora: AGORA + 21 * 60_000 })))).toEqual(['cc@principal']);
  });

  it('Kiro (fora do roteamento automático) só atende quando pedido pelo nome', () => {
    const auto = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'claude-sonnet-5-5' }));
    expect(motivoDe(auto, 'kr@gratis')).toContain('fora do roteamento automático');
    const peloNome = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'claude-sonnet-5-5@gratis' }));
    expect(refs(peloNome)).toEqual(['kr@gratis']);
  });

  it('Kiro como alvo de um combo configurado pelo admin atende (o combo o pede pelo nome)', () => {
    const foto = fotoDeExemplo();
    foto.combos.push({ id: 'gratis', ativo: true, estagios: [{ modelo: 'claude-sonnet-5-5', alvo: { type: 'provider', id: 'kr' }, estrategia: 'priority', avancaEm: ['5xx'], timeoutS: 60, tentativas: 1, sticky: false }] });
    expect(refs(planejar(foto, pedidoDeExemplo({ modelo: 'gratis' })))).toEqual(['kr@gratis']);
  });
});

describe('orçamento da chave', () => {
  it('teto atingido + rebaixar: só rotas sem custo por uso', () => {
    const chave = chaveDeExemplo({ limites: { budgetMonthUsd: 30, onBudget: 'downgrade' } });
    const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ chave, modelo: 'mr/opus', gasto: { diaUsd: 2, mesUsd: 31 } }));
    expect(refs(plano, 0)).toEqual(['cc@principal', 'cc@time-b']);
    expect(refs(plano, 1)).toEqual([]);
    expect(motivoDe(plano, 'or@empresa', 1)).toContain('cobrada por uso');
  });

  it('teto atingido + bloquear → 402', () => {
    const chave = chaveDeExemplo({ limites: { budgetDayUsd: 5, onBudget: 'block' } });
    expect(planejar(fotoDeExemplo(), pedidoDeExemplo({ chave, gasto: { diaUsd: 5.01, mesUsd: 10 } })).bloqueio).toMatchObject({ http: 402, codigo: 'orcamento_esgotado' });
  });
});

describe('modelo desconhecido e estratégia do cliente', () => {
  it('modelo que ninguém serve → 404 com parecidos', () => {
    const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'claude-opus-9' }));
    expect(plano.bloqueio).toMatchObject({ http: 404, codigo: 'modelo_desconhecido' });
    expect(plano.bloqueio?.mensagem).toContain('claude-opus-5-5');
  });

  it('X-MR-Strategy troca a estratégia só quando a chave deixa o cliente escolher', () => {
    expect(planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'dev-pesado', estrategiaDoCabecalho: 'priority' })).estagios[0]?.estrategia).toBe('priority');
    const semPermissao = chaveDeExemplo({ escopo: { providers: { cc: { mode: 'all' } }, pools: ['claude-max'], clientSelect: false } });
    expect(planejar(fotoDeExemplo(), pedidoDeExemplo({ chave: semPermissao, modelo: 'dev-pesado', estrategiaDoCabecalho: 'priority' })).estagios[0]?.estrategia).toBe('quota');
  });
});

describe('rastro', () => {
  it('conta a história em passos: chave, regras, estágios', () => {
    const plano = planejar(fotoDeExemplo(), pedidoDeExemplo({ modelo: 'dev-pesado' }));
    expect(plano.passos.map((p) => p.tipo)).toEqual(['chave', 'regra', 'estagio', 'estagio', 'estagio']);
    expect(plano.passos[0]?.detalhe).toMatch(/^Válida · \d+ contas no escopo$/);
  });
});

describe('idioma da foto', () => {
  const emIngles = () => {
    const foto = fotoDeExemplo();
    return { ...foto, padroes: { ...foto.padroes, idioma: 'en' as const } };
  };

  it('rastro, motivos e posições saem no idioma dela', () => {
    const plano = planejar(emIngles(), pedidoDeExemplo({ modelo: 'dev-pesado' }));
    expect(plano.passos[0]).toMatchObject({ titulo: 'Key “Claude Code — notebook”' });
    expect(plano.passos[0]?.detalhe).toMatch(/^Valid · \d+ accounts in scope$/);
    expect(plano.estagios[0]?.rotulo).toBe('Combo dev-pesado · stage 1');
    expect(plano.estagios[0]?.candidatas[0]?.motivo).toBe('36% of quota headroom');
  });

  it('a recusa muda de idioma e mantém o código', () => {
    const pedido = pedidoDeExemplo({ chave: chaveDeExemplo({ status: 'revoked' }) });
    const [pt, en] = [planejar(fotoDeExemplo(), pedido).bloqueio, planejar(emIngles(), pedido).bloqueio];
    expect(en).toEqual({ ...pt, mensagem: 'The key "Claude Code — notebook" was revoked.' });
  });

  it('a conta fora do escopo some do plano do cliente em qualquer idioma', () => {
    for (const foto of [fotoDeExemplo(), emIngles()]) {
      const plano = planejar(foto, pedidoDeExemplo({ modelo: 'cc/claude-opus-5-5' }));
      const refs = (p: Plano) => p.estagios.flatMap((e) => e.excluidas.map((x) => x.ref));
      expect(refs(plano)).toContain('cc@pessoal');
      expect(refs(planoParaOCliente(plano))).not.toContain('cc@pessoal');
    }
  });

  it('o passo de uma regra leva o id dela', () => {
    const plano = planejar(emIngles(), pedidoDeExemplo({ modelo: 'claude-haiku-5-5', userAgent: 'claude-cli/2.4.1' }));
    expect(plano.passos.find((p) => p.regraId)).toMatchObject({ tipo: 'regra', estado: 'info', regraId: 'r1', titulo: expect.stringMatching(/^Rule: /) });
  });
});
