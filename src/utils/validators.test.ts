import { describe, expect, it } from 'vitest';
import type { EstadoFormularioDemanda } from '../types/demanda';
import {
  MAX_ANEXO_BYTES,
  formatarTamanhoArquivo,
  gerarCaminhoAnexo,
  isDataPassada,
  validarAjustePrioridade,
  validarArquivoAnexo,
  validarAtendimentoDemanda,
  validarEmail,
  validarFormularioDemanda,
} from './validators';

function criarEstadoBase(
  overrides: Partial<EstadoFormularioDemanda> = {}
): EstadoFormularioDemanda {
  return {
    tipo_demanda: 'duvida_parecer',
    titulo: 'Dúvida sobre cláusula de confidencialidade',
    descricao: 'Precisamos validar se podemos compartilhar relatório consolidado com auditoria.',
    solicitante_nome: 'Marina Albuquerque',
    solicitante_email: 'marina.albuquerque@alocc.com.br',
    area_solicitante: 'Compliance',
    empresa_grupo: 'Alocc Gestão Patrimonial',
    data_limite: '2026-12-15',
    valor_texto: '',
    dados_especificos: {
      tema_juridico: 'LGPD e Sigilo Bancário',
      pergunta_objetiva: 'É permitido compartilhar dados anonimizados sem termo aditivo?',
      contexto_decisao: 'Auditoria externa anual prevista para este mês.',
    },
    checklist_confirmado: {
      gestor_ciente_duvida: true,
      contexto_completo_informado: true,
      sem_prazo_judicial_oculto: true,
    },
    arquivo: null,
    ...overrides,
  };
}

function criarArquivoMock(
  name: string,
  size: number,
  type: string
): Pick<File, 'name' | 'size' | 'type'> {
  return { name, size, type };
}

describe('validarArquivoAnexo', () => {
  it('aceita PDF, DOCX e PNG dentro do limite de 10 MB', () => {
    expect(
      validarArquivoAnexo(
        criarArquivoMock('minuta.pdf', 500_000, 'application/pdf')
      )
    ).toEqual({ valido: true, erro: null });

    expect(
      validarArquivoAnexo(
        criarArquivoMock('contrato.docx', 1_200_000, '')
      )
    ).toEqual({ valido: true, erro: null });

    expect(
      validarArquivoAnexo(
        criarArquivoMock('comprovante.png', 200_000, 'image/png')
      )
    ).toEqual({ valido: true, erro: null });
  });

  it('rejeita arquivo vazio, acima de 10 MB ou com extensão/MIME não permitido', () => {
    expect(
      validarArquivoAnexo(
        criarArquivoMock('vazio.pdf', 0, 'application/pdf')
      ).valido
    ).toBe(false);

    expect(
      validarArquivoAnexo(
        criarArquivoMock('grande.pdf', MAX_ANEXO_BYTES + 1, 'application/pdf')
      ).valido
    ).toBe(false);

    expect(
      validarArquivoAnexo(
        criarArquivoMock('malware.exe', 1024, 'application/x-msdownload')
      ).valido
    ).toBe(false);

    expect(
      validarArquivoAnexo(
        criarArquivoMock('falso.pdf', 1024, 'application/x-executable')
      ).valido
    ).toBe(false);
  });
});

describe('gerarCaminhoAnexo', () => {
  it('gera caminho sanitizado com tipo + UUID + extensão segura sem expor nome original', () => {
    const path = gerarCaminhoAnexo(
      'contrato_cliente',
      '../../Contrato Família Monteiro (v2).PDF',
      '123e4567-e89b-12d3-a456-426614174000'
    );
    expect(path).toBe(
      'contrato_cliente/123e4567-e89b-12d3-a456-426614174000.pdf'
    );
  });
});

describe('formatarTamanhoArquivo e validarEmail', () => {
  it('formata bytes, KB e MB corretamente', () => {
    expect(formatarTamanhoArquivo(512)).toBe('512 B');
    expect(formatarTamanhoArquivo(2048)).toBe('2 KB');
    expect(formatarTamanhoArquivo(2_621_440)).toBe('2,5 MB');
  });

  it('valida formato de e-mail corporativo', () => {
    expect(validarEmail('lucas.andrade@alocc.com.br')).toBe(true);
    expect(validarEmail('invalido@')).toBe(false);
    expect(validarEmail('sem-arroba.com')).toBe(false);
  });
});

describe('validarFormularioDemanda', () => {
  it('permite dúvida/parecer sem anexo e sem valor quando campos e checklist estão completos', () => {
    const res = validarFormularioDemanda(criarEstadoBase());
    expect(res.valido).toBe(true);
    expect(res.pendencias).toEqual([]);
    expect(res.valorNumerico).toBeNull();
  });

  it('bloqueia contrato com cliente sem valor financeiro ou com valor zero', () => {
    const arquivoPdf = new File(['conteudo'], 'minuta.pdf', {
      type: 'application/pdf',
    });
    const baseContrato = criarEstadoBase({
      tipo_demanda: 'contrato_cliente',
      valor_texto: '',
      arquivo: arquivoPdf,
      dados_especificos: {
        nome_cliente: 'Família Monteiro',
        tipo_servico: 'Gestão Patrimonial',
        condicoes_comerciais: '0,45% a.a.',
        assessor_responsavel: 'Lucas Andrade',
      },
      checklist_confirmado: {
        condicoes_comerciais_aprovadas: true,
        kyc_suitability_validado: true,
        documento_versao_final: true,
      },
    });

    const semValor = validarFormularioDemanda(baseContrato);
    expect(semValor.valido).toBe(false);
    expect(semValor.erroValor).toBeTruthy();

    const valorZero = validarFormularioDemanda({
      ...baseContrato,
      valor_texto: '0,00',
    });
    expect(valorZero.valido).toBe(false);
    expect(valorZero.erroValor).toContain('maior que zero');

    const valido = validarFormularioDemanda({
      ...baseContrato,
      valor_texto: 'R$ 1.500.000,00',
    });
    expect(valido.valido).toBe(true);
    expect(valido.valorNumerico).toBe(1500000);
  });

  it('bloqueia demanda regulatória sem anexo', () => {
    const res = validarFormularioDemanda(
      criarEstadoBase({
        tipo_demanda: 'regulatorio_compliance',
        arquivo: null,
        dados_especificos: {
          orgao_regulador: 'CVM',
          numero_oficio_ou_referencia: 'Ofício 412/2026',
          impacto_regulatorio: 'Multa diária',
        },
        checklist_confirmado: {
          oficio_integral_anexado: true,
          compliance_ciente: true,
          prazo_confirmado_orgao: true,
        },
      })
    );
    expect(res.valido).toBe(false);
    expect(res.pendencias).toContain('Anexo obrigatório');
  });

  it('bloqueia quando falta campo específico ou item do checklist', () => {
    const res = validarFormularioDemanda(
      criarEstadoBase({
        dados_especificos: {
          tema_juridico: 'LGPD',
          pergunta_objetiva: '',
          contexto_decisao: 'Auditoria',
        },
        checklist_confirmado: {
          gestor_ciente_duvida: true,
          contexto_completo_informado: false,
          sem_prazo_judicial_oculto: true,
        },
      })
    );
    expect(res.valido).toBe(false);
    expect(res.pendencias).toContain('Pergunta Objetiva para o Jurídico');
    expect(res.pendencias).toContain('Confirmar 1 item do checklist');
  });
});

describe('isDataPassada', () => {
  it('detecta apenas datas estritamente anteriores a hoje em ISO YYYY-MM-DD', () => {
    expect(isDataPassada('2026-12-03', '2026-12-04')).toBe(true);
    expect(isDataPassada('2026-12-04', '2026-12-04')).toBe(false);
    expect(isDataPassada('2026-12-05', '2026-12-04')).toBe(false);
    expect(isDataPassada('', '2026-12-04')).toBe(false);
  });
});

describe('validarAtendimentoDemanda', () => {
  it('exige descrição da pendência (>= 10 chars) quando status é aguardando_solicitante', () => {
    expect(
      validarAtendimentoDemanda({
        status: 'aguardando_solicitante',
        pendenciaDescricao: 'Falta doc',
      }).valido
    ).toBe(false);

    expect(
      validarAtendimentoDemanda({
        status: 'aguardando_solicitante',
        pendenciaDescricao: 'Falta anexar a procuração consularizada.',
      })
    ).toEqual({ valido: true, erro: null });

    expect(
      validarAtendimentoDemanda({
        status: 'em_analise',
        pendenciaDescricao: '',
      })
    ).toEqual({ valido: true, erro: null });
  });
});

describe('validarAjustePrioridade', () => {
  it('valida ajuste manual nos limites 0 e 100 e rejeita fora da faixa ou decimal', () => {
    expect(
      validarAjustePrioridade({
        acao: 'ajuste_manual',
        scoreTexto: '0',
        alteradoPor: 'Dra. Camila Torres',
        justificativa: 'Reduzindo prioridade após alinhamento com diretoria.',
        statusDemanda: 'em_analise',
        temOverrideAtual: false,
      })
    ).toEqual({ valido: true, erros: [], scoreNumerico: 0 });

    expect(
      validarAjustePrioridade({
        acao: 'ajuste_manual',
        scoreTexto: '100',
        alteradoPor: 'Dra. Camila Torres',
        justificativa: 'Prioridade máxima por exigência contratual hoje.',
        statusDemanda: 'aguardando_triagem',
        temOverrideAtual: false,
      })
    ).toEqual({ valido: true, erros: [], scoreNumerico: 100 });

    for (const invalido of ['-1', '101', '85.5', '']) {
      expect(
        validarAjustePrioridade({
          acao: 'ajuste_manual',
          scoreTexto: invalido,
          alteradoPor: 'Dra. Camila',
          justificativa: 'Justificativa com tamanho suficiente.',
          statusDemanda: 'em_analise',
          temOverrideAtual: false,
        }).valido
      ).toBe(false);
    }
  });

  it('bloqueia ajuste em demanda concluída, nome curto ou justificativa curta', () => {
    const res = validarAjustePrioridade({
      acao: 'ajuste_manual',
      scoreTexto: '90',
      alteradoPor: 'A',
      justificativa: 'Curta',
      statusDemanda: 'concluida',
      temOverrideAtual: false,
    });
    expect(res.valido).toBe(false);
    expect(res.erros.length).toBe(3);
  });

  it('permite reverter apenas quando há override ativo', () => {
    expect(
      validarAjustePrioridade({
        acao: 'reverter_automatico',
        scoreTexto: '',
        alteradoPor: 'Dra. Camila Torres',
        justificativa: 'Janela de opt-out já protocolada, volta ao automático.',
        statusDemanda: 'em_analise',
        temOverrideAtual: false,
      }).valido
    ).toBe(false);

    expect(
      validarAjustePrioridade({
        acao: 'reverter_automatico',
        scoreTexto: '',
        alteradoPor: 'Dra. Camila Torres',
        justificativa: 'Janela de opt-out já protocolada, volta ao automático.',
        statusDemanda: 'em_analise',
        temOverrideAtual: true,
      })
    ).toEqual({ valido: true, erros: [], scoreNumerico: null });
  });
});
