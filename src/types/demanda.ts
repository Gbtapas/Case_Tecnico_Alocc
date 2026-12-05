export type TipoDemandaCodigo =
  | 'regulatorio_compliance'
  | 'contrato_cliente'
  | 'contrato_fornecedor'
  | 'duvida_parecer';

export type StatusDemanda =
  | 'aguardando_triagem'
  | 'em_analise'
  | 'aguardando_solicitante'
  | 'concluida';

export type AreaSolicitante =
  | 'Comercial'
  | 'Operações'
  | 'Financeiro'
  | 'RH'
  | 'Compliance'
  | 'Diretoria'
  | 'Tecnologia';

export type FaixaPrazo =
  | 'VENCIDO'
  | 'VENCE HOJE'
  | 'ESTA SEMANA'
  | 'NO PRAZO';

export type NivelPrioridade = 'CRITICA' | 'ALTA' | 'MEDIA' | 'BAIXA';

export type NivelRisco = 'Alto' | 'Médio-Alto' | 'Médio' | 'Baixo';

export interface TipoDemanda {
  codigo: TipoDemandaCodigo;
  nome_exibicao: string;
  nivel_risco: NivelRisco;
  peso_risco: number;
  descricao: string;
  campos_obrigatorios: string[];
  checklist_itens: string[];
}

export interface DemandaFila {
  id: string;
  protocolo: string;
  tipo_demanda: TipoDemandaCodigo;
  tipo_demanda_nome: string;
  nivel_risco: NivelRisco;
  titulo: string;
  descricao: string;
  solicitante_nome: string;
  solicitante_email: string;
  area_solicitante: AreaSolicitante;
  empresa_grupo: string;
  data_limite: string;
  data_limite_br: string;
  dias_ate_prazo: number;
  dias_na_fila: number;
  faixa_prazo: FaixaPrazo;
  na_fila: boolean;
  trava_compliance: boolean;
  valor_financeiro: number | null;
  status: StatusDemanda;
  responsavel_juridico: string | null;
  pendencia_descricao: string | null;
  anexo_nome: string | null;
  anexo_path: string | null;
  dados_especificos: Record<string, string>;
  checklist_confirmado: Record<string, boolean>;
  criado_em: string;
  atualizado_em: string;
  concluido_em: string | null;
  pontos_prazo: number;
  pontos_valor: number;
  pontos_risco: number;
  pontos_fila: number;
  score_automatico: number;
  score_efetivo: number;
  nivel_prioridade: NivelPrioridade;
  tem_override_manual: boolean;
  override_por: string | null;
  override_justificativa: string | null;
  override_em: string | null;
  total_ajustes_prioridade: number;
  explicacao_automatica: string;
  motivo_prioridade: string;
}

export interface HistoricoPrioridade {
  id: string;
  demanda_id: string;
  acao: 'ajuste_manual' | 'reverter_automatico';
  score_anterior: number | null;
  score_novo: number | null;
  alterado_por: string;
  justificativa: string;
  criado_em: string;
}

export interface HistoricoStatus {
  id: string;
  demanda_id: string;
  status_anterior: StatusDemanda | null;
  status_novo: StatusDemanda;
  responsavel_juridico: string | null;
  observacao: string | null;
  criado_em: string;
}

export interface AjustePrioridadeInput {
  demanda_id: string;
  acao: 'ajuste_manual' | 'reverter_automatico';
  score_novo: number | null;
  alterado_por: string;
  justificativa: string;
}

export interface NovaDemandaInput {
  tipo_demanda: TipoDemandaCodigo;
  titulo: string;
  descricao: string;
  solicitante_nome: string;
  solicitante_email: string;
  area_solicitante: AreaSolicitante;
  empresa_grupo: string;
  data_limite: string;
  valor_financeiro: number | null;
  dados_especificos: Record<string, string>;
  checklist_confirmado: Record<string, boolean>;
  arquivo: File | null;
  anexoJaEnviado?: { nome: string; path: string } | null;
  caminhoAnexoReservado?: string | null;
  onAnexoEnviado?: (anexo: { nome: string; path: string }) => void;
}

export interface DemandaCriada {
  id: string;
  protocolo: string;
  titulo: string;
  tipo_demanda: TipoDemandaCodigo;
  status: StatusDemanda;
  data_limite: string;
  valor_financeiro: number | null;
  anexo_nome: string | null;
  criado_em: string;
}

export interface EstadoFormularioDemanda {
  tipo_demanda: TipoDemandaCodigo;
  titulo: string;
  descricao: string;
  solicitante_nome: string;
  solicitante_email: string;
  area_solicitante: AreaSolicitante | '';
  empresa_grupo: string;
  data_limite: string;
  valor_texto: string;
  dados_especificos: Record<string, string>;
  checklist_confirmado: Record<string, boolean>;
  arquivo: File | null;
}
