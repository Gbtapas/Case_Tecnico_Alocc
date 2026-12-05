import { describe, expect, it } from 'vitest';
import type { DemandaFila } from '../types/demanda';
import {
  FILTROS_INICIAIS_FILA,
  filtrarDemandasFila,
  filtrarMeusPedidos,
  temFiltroAtivo,
} from './filaFilters';

function criarDemandaMock(overrides: Partial<DemandaFila> = {}): DemandaFila {
  return {
    id: 'uuid-1',
    protocolo: 'JUR-2026-0001',
    tipo_demanda: 'regulatorio_compliance',
    tipo_demanda_nome: 'Demanda Regulatória / Compliance',
    nivel_risco: 'Alto',
    titulo: 'Resposta a Ofício CVM/SIN',
    descricao: 'Esclarecimentos formais sobre PLD/FTP.',
    solicitante_nome: 'Marina Albuquerque',
    solicitante_email: 'marina@alocc.com.br',
    area_solicitante: 'Compliance',
    empresa_grupo: 'Alocc Gestão Patrimonial',
    data_limite: '2026-12-02',
    data_limite_br: '02/12/2026',
    dias_ate_prazo: -2,
    dias_na_fila: 6,
    faixa_prazo: 'VENCIDO',
    na_fila: true,
    trava_compliance: true,
    valor_financeiro: null,
    status: 'aguardando_triagem',
    responsavel_juridico: null,
    pendencia_descricao: null,
    anexo_nome: 'Oficio.pdf',
    anexo_path: null,
    dados_especificos: {
      orgao_regulador: 'CVM (SIN)',
    },
    checklist_confirmado: {
      oficio_integral_anexado: true,
    },
    criado_em: '2026-11-28T12:00:00.000Z',
    atualizado_em: '2026-11-28T12:00:00.000Z',
    concluido_em: null,
    pontos_prazo: 40,
    pontos_valor: 0,
    pontos_risco: 20,
    pontos_fila: 7,
    score_automatico: 67,
    score_efetivo: 67,
    nivel_prioridade: 'ALTA',
    tem_override_manual: false,
    override_por: null,
    override_justificativa: null,
    override_em: null,
    total_ajustes_prioridade: 0,
    explicacao_automatica: 'Vencida há 2d',
    motivo_prioridade: 'TRAVA REGULATÓRIA',
    ...overrides,
  };
}

const AMOSTRA: DemandaFila[] = [
  criarDemandaMock({
    id: '1',
    protocolo: 'JUR-2026-0001',
    titulo: 'Resposta a Ofício CVM/SIN',
    faixa_prazo: 'VENCIDO',
    status: 'aguardando_triagem',
    dados_especificos: { orgao_regulador: 'CVM' },
  }),
  criarDemandaMock({
    id: '2',
    protocolo: 'JUR-2026-0002',
    tipo_demanda: 'contrato_cliente',
    titulo: 'Contrato de Gestão Patrimonial',
    faixa_prazo: 'VENCE HOJE',
    status: 'em_analise',
    responsavel_juridico: 'Dr. Rafael Mendes',
    dados_especificos: { nome_cliente: 'Família Monteiro' },
  }),
  criarDemandaMock({
    id: '3',
    protocolo: 'JUR-2026-0003',
    tipo_demanda: 'contrato_fornecedor',
    titulo: 'Renovação Bloomberg Terminal',
    faixa_prazo: 'ESTA SEMANA',
    status: 'em_analise',
    tem_override_manual: true,
    dados_especificos: { razao_social: 'Bloomberg L.P.' },
  }),
  criarDemandaMock({
    id: '4',
    protocolo: 'JUR-2026-0004',
    tipo_demanda: 'duvida_parecer',
    titulo: 'Aditivo de Trabalho Híbrido',
    faixa_prazo: 'VENCIDO',
    na_fila: false,
    status: 'concluida',
    dados_especificos: { tema_juridico: 'Trabalhista' },
  }),
];

describe('filtrarDemandasFila', () => {
  it('preserva todos os itens na ordem original quando não há filtros', () => {
    const res = filtrarDemandasFila(AMOSTRA, FILTROS_INICIAIS_FILA);
    expect(res.map((d) => d.id)).toEqual(['1', '2', '3', '4']);
    expect(temFiltroAtivo(FILTROS_INICIAIS_FILA)).toBe(false);
  });

  it('busca por protocolo, texto sem acento e valores dentro de dados_especificos', () => {
    const porProtocolo = filtrarDemandasFila(AMOSTRA, {
      ...FILTROS_INICIAIS_FILA,
      busca: '0003',
    });
    expect(porProtocolo.map((d) => d.id)).toEqual(['3']);

    const semAcento = filtrarDemandasFila(AMOSTRA, {
      ...FILTROS_INICIAIS_FILA,
      busca: 'renovacao',
    });
    expect(semAcento.map((d) => d.id)).toEqual(['3']);

    const porDadoEspecifico = filtrarDemandasFila(AMOSTRA, {
      ...FILTROS_INICIAIS_FILA,
      busca: 'monteiro',
    });
    expect(porDadoEspecifico.map((d) => d.id)).toEqual(['2']);
  });

  it('filtra por KPI de prazo ignorando concluídas e filtra COM_OVERRIDE', () => {
    const vencidasAbertas = filtrarDemandasFila(AMOSTRA, {
      ...FILTROS_INICIAIS_FILA,
      faixaPrazo: 'VENCIDO',
    });
    expect(vencidasAbertas.map((d) => d.id)).toEqual(['1']);

    const comOverride = filtrarDemandasFila(AMOSTRA, {
      ...FILTROS_INICIAIS_FILA,
      faixaPrazo: 'COM_OVERRIDE',
    });
    expect(comOverride.map((d) => d.id)).toEqual(['3']);
  });

  it('filtra por tipo, status e ocultarConcluidas respeitando status=concluida', () => {
    const semConcluidas = filtrarDemandasFila(AMOSTRA, {
      ...FILTROS_INICIAIS_FILA,
      ocultarConcluidas: true,
    });
    expect(semConcluidas.map((d) => d.id)).toEqual(['1', '2', '3']);

    const apenasConcluidas = filtrarDemandasFila(AMOSTRA, {
      ...FILTROS_INICIAIS_FILA,
      status: 'concluida',
      ocultarConcluidas: true,
    });
    expect(apenasConcluidas.map((d) => d.id)).toEqual(['4']);

    const porTipo = filtrarDemandasFila(AMOSTRA, {
      ...FILTROS_INICIAIS_FILA,
      tipoDemanda: 'contrato_cliente',
    });
    expect(porTipo.map((d) => d.id)).toEqual(['2']);
    expect(temFiltroAtivo({ ...FILTROS_INICIAIS_FILA, tipoDemanda: 'contrato_cliente' })).toBe(true);
  });
});

describe('filtrarMeusPedidos', () => {
  const PEDIDOS: DemandaFila[] = [
    criarDemandaMock({
      id: 'a',
      protocolo: 'JUR-2026-0001',
      solicitante_nome: 'Marina Albuquerque',
      solicitante_email: 'marina.albuquerque@alocc.com.br',
      criado_em: '2026-12-01T10:00:00.000Z',
    }),
    criarDemandaMock({
      id: 'b',
      protocolo: 'JUR-2026-0005',
      solicitante_nome: 'Beatriz Rezende',
      solicitante_email: 'beatriz.rezende@alocc.com.br',
      criado_em: '2026-12-03T10:00:00.000Z',
    }),
    criarDemandaMock({
      id: 'c',
      protocolo: 'JUR-2026-0008',
      solicitante_nome: 'César Nogueira',
      solicitante_email: 'cesar.nogueira@alocc.com.br',
      criado_em: '2026-12-04T15:00:00.000Z',
    }),
  ];

  it('retorna lista vazia quando o termo de busca está em branco', () => {
    expect(filtrarMeusPedidos(PEDIDOS, '   ')).toEqual([]);
  });

  it('localiza pedidos por protocolo, e-mail case-insensitive e nome sem acento ordenando do mais recente ao mais antigo', () => {
    expect(filtrarMeusPedidos(PEDIDOS, 'jur-2026-0005').map((d) => d.id)).toEqual([
      'b',
    ]);
    expect(
      filtrarMeusPedidos(PEDIDOS, 'MARINA.ALBUQUERQUE@ALOCC.COM.BR').map(
        (d) => d.id
      )
    ).toEqual(['a']);
    expect(filtrarMeusPedidos(PEDIDOS, 'cesar').map((d) => d.id)).toEqual(['c']);
    expect(filtrarMeusPedidos(PEDIDOS, '@alocc.com.br').map((d) => d.id)).toEqual([
      'c',
      'b',
      'a',
    ]);
  });
});
