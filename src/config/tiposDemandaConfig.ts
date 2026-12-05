import type {
  AreaSolicitante,
  FaixaPrazo,
  NivelPrioridade,
  StatusDemanda,
  TipoDemandaCodigo,
} from '../types/demanda';

export interface CampoEspecificoDef {
  chave: string;
  label: string;
  placeholder: string;
  tipo?: 'text' | 'textarea';
  obrigatorio: boolean;
}

export interface ChecklistItemDef {
  chave: string;
  texto: string;
}

export interface TipoDemandaConfig {
  codigo: TipoDemandaCodigo;
  nomeExibicao: string;
  nivelRisco: string;
  valorObrigatorio: boolean;
  anexoObrigatorio: boolean;
  labelAnexo: string;
  camposEspecificos: CampoEspecificoDef[];
  checklist: ChecklistItemDef[];
}

export const AREAS_SOLICITANTES: AreaSolicitante[] = [
  'Comercial',
  'Operações',
  'Financeiro',
  'RH',
  'Compliance',
  'Diretoria',
  'Tecnologia',
];

export const EMPRESAS_GRUPO: string[] = [
  'Alocc Gestão Patrimonial',
  'Alocc TNA Investimentos',
  'Alocc Planejamento Patrimonial',
  'Grupo Alocc TNA',
];

export const STATUS_LABELS: Record<StatusDemanda, string> = {
  aguardando_triagem: 'Aguardando Triagem',
  em_analise: 'Em Análise',
  aguardando_solicitante: 'Aguardando Solicitante',
  concluida: 'Concluída',
};

export const STATUS_OPCOES: StatusDemanda[] = [
  'aguardando_triagem',
  'em_analise',
  'aguardando_solicitante',
  'concluida',
];

export const STATUS_BADGE_CLASSES: Record<StatusDemanda, string> = {
  aguardando_triagem: 'bg-slate-100 text-slate-700 border-slate-200',
  em_analise: 'bg-sky-100 text-sky-800 border-sky-200',
  aguardando_solicitante: 'bg-amber-100 text-amber-900 border-amber-200',
  concluida: 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

export const RESPONSAVEIS_JURIDICO_SUGERIDOS: string[] = [
  'Dra. Camila Torres',
  'Dr. Rafael Mendes',
  'Dra. Beatriz Nogueira',
  'Dr. Eduardo Vasconcelos',
];

export const BADGE_PRAZO_CLASSES: Record<FaixaPrazo, string> = {
  VENCIDO: 'bg-rose-100 text-rose-800 border-rose-200',
  'VENCE HOJE': 'bg-amber-100 text-amber-900 border-amber-300',
  'ESTA SEMANA': 'bg-sky-100 text-sky-800 border-sky-200',
  'NO PRAZO': 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

export const PRIORIDADE_VISUAL: Record<
  NivelPrioridade,
  {
    borda: string;
    scoreTexto: string;
    badge: string;
    label: string;
  }
> = {
  CRITICA: {
    borda: 'border-l-4 border-l-rose-600',
    scoreTexto: 'text-rose-700',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    label: 'CRÍTICA',
  },
  ALTA: {
    borda: 'border-l-4 border-l-amber-500',
    scoreTexto: 'text-amber-700',
    badge: 'bg-amber-100 text-amber-900 border-amber-200',
    label: 'ALTA',
  },
  MEDIA: {
    borda: 'border-l-4 border-l-sky-500',
    scoreTexto: 'text-sky-700',
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
    label: 'MÉDIA',
  },
  BAIXA: {
    borda: 'border-l-4 border-l-slate-300',
    scoreTexto: 'text-slate-600',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    label: 'BAIXA',
  },
};

export const TIPOS_DEMANDA_CONFIG: Record<TipoDemandaCodigo, TipoDemandaConfig> = {
  regulatorio_compliance: {
    codigo: 'regulatorio_compliance',
    nomeExibicao: 'Demanda Regulatória / Compliance',
    nivelRisco: 'Alto',
    valorObrigatorio: false,
    anexoObrigatorio: true,
    labelAnexo: 'Ofício, intimação ou documento normativo (PDF/DOCX/Imagem)',
    camposEspecificos: [
      {
        chave: 'orgao_regulador',
        label: 'Órgão Regulador / Entidade',
        placeholder: 'Ex.: CVM (SIN), Banco Central, ANBIMA, ANPD',
        obrigatorio: true,
      },
      {
        chave: 'numero_oficio_ou_referencia',
        label: 'Número do Ofício ou Referência',
        placeholder: 'Ex.: Ofício nº 412/2026-CVM/SIN',
        obrigatorio: true,
      },
      {
        chave: 'impacto_regulatorio',
        label: 'Impacto ou Risco Sancionatório',
        placeholder: 'Ex.: Risco de multa cominatória diária ou apontamento de supervisão',
        tipo: 'textarea',
        obrigatorio: true,
      },
    ],
    checklist: [
      {
        chave: 'oficio_integral_anexado',
        texto: 'O ofício ou notificação integral foi anexado nesta solicitação.',
      },
      {
        chave: 'compliance_ciente',
        texto: 'A área de Compliance já está ciente desta demanda.',
      },
      {
        chave: 'prazo_confirmado_orgao',
        texto: 'A data-limite informada corresponde ao prazo oficial do órgão.',
      },
    ],
  },
  contrato_cliente: {
    codigo: 'contrato_cliente',
    nomeExibicao: 'Contrato com Cliente',
    nivelRisco: 'Médio-Alto',
    valorObrigatorio: true,
    anexoObrigatorio: true,
    labelAnexo: 'Minuta do contrato ou aditivo com o cliente',
    camposEspecificos: [
      {
        chave: 'nome_cliente',
        label: 'Nome do Cliente / Grupo Familiar',
        placeholder: 'Ex.: Grupo Familiar Monteiro',
        obrigatorio: true,
      },
      {
        chave: 'tipo_servico',
        label: 'Serviço Contratado',
        placeholder: 'Ex.: Gestão Patrimonial Discricionária / Multi Family Office',
        obrigatorio: true,
      },
      {
        chave: 'condicoes_comerciais',
        label: 'Condições Comerciais Aprovadas',
        placeholder: 'Ex.: Taxa de gestão 0,45% a.a. + performance aprovada em comitê',
        tipo: 'textarea',
        obrigatorio: true,
      },
      {
        chave: 'assessor_responsavel',
        label: 'Assessor / Planejador Responsável',
        placeholder: 'Ex.: Lucas Andrade (CFP)',
        obrigatorio: true,
      },
    ],
    checklist: [
      {
        chave: 'condicoes_comerciais_aprovadas',
        texto: 'As condições comerciais e taxas já foram aprovadas pela diretoria/comitê.',
      },
      {
        chave: 'kyc_suitability_validado',
        texto: 'Cadastro KYC e perfil de suitability do cliente já foram validados.',
      },
      {
        chave: 'documento_versao_final',
        texto: 'A minuta anexada reflete a versão final negociada com o cliente.',
      },
    ],
  },
  contrato_fornecedor: {
    codigo: 'contrato_fornecedor',
    nomeExibicao: 'Revisão de Contrato com Fornecedor',
    nivelRisco: 'Médio',
    valorObrigatorio: true,
    anexoObrigatorio: true,
    labelAnexo: 'Minuta ou proposta comercial do fornecedor',
    camposEspecificos: [
      {
        chave: 'razao_social',
        label: 'Razão Social do Fornecedor',
        placeholder: 'Ex.: Bloomberg L.P. Brasil Serviços de Dados Ltda.',
        obrigatorio: true,
      },
      {
        chave: 'cnpj',
        label: 'CNPJ do Fornecedor',
        placeholder: '00.000.000/0001-00',
        obrigatorio: true,
      },
      {
        chave: 'objeto_contrato',
        label: 'Objeto do Contrato',
        placeholder: 'Ex.: Licenciamento de plataforma / prestação de serviços',
        obrigatorio: true,
      },
      {
        chave: 'vigencia',
        label: 'Vigência e Renovação',
        placeholder: 'Ex.: 24 meses com aviso prévio de 60 dias',
        obrigatorio: true,
      },
    ],
    checklist: [
      {
        chave: 'gestor_area_aprovou',
        texto: 'O gestor da área solicitante já aprovou a contratação e o orçamento.',
      },
      {
        chave: 'verificou_contrato_anterior',
        texto: 'Já foi verificado se existe contrato anterior ou aditivo vigente com este fornecedor.',
      },
      {
        chave: 'minuta_versao_final',
        texto: 'O documento anexado é a versão mais recente enviada pelo fornecedor.',
      },
    ],
  },
  duvida_parecer: {
    codigo: 'duvida_parecer',
    nomeExibicao: 'Dúvida / Parecer Jurídico',
    nivelRisco: 'Baixo',
    valorObrigatorio: false,
    anexoObrigatorio: false,
    labelAnexo: 'Documento de apoio (opcional)',
    camposEspecificos: [
      {
        chave: 'tema_juridico',
        label: 'Tema Jurídico Principal',
        placeholder: 'Ex.: Tributação Internacional, Trabalhista, LGPD, Societário',
        obrigatorio: true,
      },
      {
        chave: 'pergunta_objetiva',
        label: 'Pergunta Objetiva para o Jurídico',
        placeholder: 'Qual decisão ou dúvida específica precisa de resposta?',
        tipo: 'textarea',
        obrigatorio: true,
      },
      {
        chave: 'contexto_decisao',
        label: 'Contexto e Impacto na Operação',
        placeholder: 'Onde essa resposta será aplicada e o que depende dela?',
        tipo: 'textarea',
        obrigatorio: true,
      },
    ],
    checklist: [
      {
        chave: 'gestor_ciente_duvida',
        texto: 'O gestor da área está ciente desta consulta jurídica.',
      },
      {
        chave: 'contexto_completo_informado',
        texto: 'Todos os fatos relevantes e valores envolvidos foram informados.',
      },
      {
        chave: 'sem_prazo_judicial_oculto',
        texto: 'Confirmo que não há intimação ou prazo judicial/regulatório correndo sem aviso.',
      },
    ],
  },
};
