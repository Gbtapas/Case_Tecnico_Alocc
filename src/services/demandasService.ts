import { STORAGE_BUCKET, supabase } from '../lib/supabase';
import type {
  AjustePrioridadeInput,
  DemandaCriada,
  DemandaFila,
  HistoricoPrioridade,
  HistoricoStatus,
  NovaDemandaInput,
  StatusDemanda,
  TipoDemanda,
  TipoDemandaCodigo,
} from '../types/demanda';
import { gerarCaminhoAnexo, validarArquivoAnexo } from '../utils/validators';

export async function listarTiposDemanda(): Promise<TipoDemanda[]> {
  const { data, error } = await supabase
    .from('tipos_demanda')
    .select('*')
    .order('peso_risco', { ascending: false });

  if (error) {
    throw new Error(`Erro ao carregar tipos de demanda: ${error.message}`);
  }

  return (data ?? []) as TipoDemanda[];
}

export async function listarFilaJuridico(): Promise<DemandaFila[]> {
  const { data, error } = await supabase
    .from('vw_fila_juridico')
    .select('*');

  if (error) {
    throw new Error(`Erro ao carregar fila do Jurídico: ${error.message}`);
  }

  return (data ?? []) as DemandaFila[];
}

export async function buscarHistoricoPrioridade(
  demandaId: string
): Promise<HistoricoPrioridade[]> {
  const { data, error } = await supabase
    .from('historico_prioridade')
    .select('*')
    .eq('demanda_id', demandaId)
    .order('criado_em', { ascending: false })
    .order('ordem', { ascending: false });

  if (error) {
    throw new Error(`Erro ao carregar histórico de prioridade: ${error.message}`);
  }

  return (data ?? []) as HistoricoPrioridade[];
}

export async function buscarHistoricoStatus(
  demandaId: string
): Promise<HistoricoStatus[]> {
  const { data, error } = await supabase
    .from('historico_status')
    .select('*')
    .eq('demanda_id', demandaId)
    .order('criado_em', { ascending: false })
    .order('ordem', { ascending: false });

  if (error) {
    throw new Error(`Erro ao carregar linha do tempo do pedido: ${error.message}`);
  }

  return (data ?? []) as HistoricoStatus[];
}

export async function uploadAnexoDemanda(
  tipoDemanda: TipoDemandaCodigo,
  arquivo: File,
  caminhoFixo?: string
): Promise<{ nome: string; path: string }> {
  const validacao = validarArquivoAnexo(arquivo);
  if (!validacao.valido) {
    throw new Error(validacao.erro ?? 'Arquivo anexo inválido.');
  }

  const path = caminhoFixo ?? gerarCaminhoAnexo(tipoDemanda, arquivo.name);
  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(path, arquivo, {
      contentType: arquivo.type || undefined,
      upsert: false,
    });

  if (error) {
    throw new Error(`Erro ao enviar anexo para o Storage: ${error.message}`);
  }

  return { nome: arquivo.name, path };
}

export async function gerarUrlAssinadaAnexo(
  anexoPath: string,
  expiraEmSegundos = 120
): Promise<string> {
  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(anexoPath, expiraEmSegundos);

  if (error || !data?.signedUrl) {
    throw new Error(
      `Não foi possível gerar link temporário do documento: ${
        error?.message ?? 'URL indisponível'
      }`
    );
  }

  return data.signedUrl;
}

function normalizarDadosEspecificos(
  dados: Record<string, string>
): Record<string, string> {
  const resultado: Record<string, string> = {};
  for (const [chave, valor] of Object.entries(dados)) {
    const limpo = valor.trim();
    if (limpo) {
      resultado[chave] = limpo;
    }
  }
  return resultado;
}

function traduzirErroCriacao(mensagem: string): string {
  if (mensagem.includes('chk_valor_contratos')) {
    return 'Para contratos, informe um valor financeiro maior que R$ 0,00.';
  }
  if (mensagem.includes('chk_anexo_obrigatorio')) {
    return 'Este tipo de demanda exige o envio do documento em anexo.';
  }
  if (mensagem.includes('solicitante_email')) {
    return 'Informe um e-mail corporativo válido.';
  }
  return `Erro ao registrar demanda: ${mensagem}`;
}

export async function criarDemanda(
  input: NovaDemandaInput
): Promise<DemandaCriada> {
  let anexoNome: string | null = input.anexoJaEnviado?.nome ?? null;
  let anexoPath: string | null = input.anexoJaEnviado?.path ?? null;

  if (!anexoPath && input.arquivo) {
    const upload = await uploadAnexoDemanda(
      input.tipo_demanda,
      input.arquivo,
      input.caminhoAnexoReservado ?? undefined
    );
    anexoNome = upload.nome;
    anexoPath = upload.path;
    input.onAnexoEnviado?.(upload);
  }

  // Não enviamos checklist_completo: o trigger fn_completude_servidor() valida e deriva no PostgreSQL.
  const payload = {
    tipo_demanda: input.tipo_demanda,
    titulo: input.titulo.trim(),
    descricao: input.descricao.trim(),
    solicitante_nome: input.solicitante_nome.trim(),
    solicitante_email: input.solicitante_email.trim().toLowerCase(),
    area_solicitante: input.area_solicitante,
    empresa_grupo: input.empresa_grupo.trim(),
    data_limite: input.data_limite,
    valor_financeiro: input.valor_financeiro,
    anexo_nome: anexoNome,
    anexo_path: anexoPath,
    dados_especificos: normalizarDadosEspecificos(input.dados_especificos),
    checklist_confirmado: input.checklist_confirmado,
  };

  const { data, error } = await supabase
    .from('demandas')
    .insert(payload)
    .select(
      'id, protocolo, titulo, tipo_demanda, status, data_limite, valor_financeiro, anexo_nome, criado_em'
    )
    .single();

  if (error || !data) {
    throw new Error(
      traduzirErroCriacao(error?.message ?? 'Resposta vazia do servidor.')
    );
  }

  return data as DemandaCriada;
}

export async function atualizarAtendimentoDemanda(
  demandaId: string,
  dados: {
    status: StatusDemanda;
    responsavel_juridico: string | null;
    pendencia_descricao: string | null;
  }
): Promise<void> {
  const responsavel = dados.responsavel_juridico?.trim() || null;
  const pendencia =
    dados.status === 'aguardando_solicitante'
      ? dados.pendencia_descricao?.trim() || null
      : null;

  const { error } = await supabase
    .from('demandas')
    .update({
      status: dados.status,
      responsavel_juridico: responsavel,
      pendencia_descricao: pendencia,
    })
    .eq('id', demandaId);

  if (error) {
    if (error.message.includes('chk_pendencia_aguardando_solicitante')) {
      throw new Error(
        'Descreva o que falta o solicitante enviar (mínimo de 10 caracteres).'
      );
    }
    throw new Error(`Erro ao atualizar atendimento da demanda: ${error.message}`);
  }
}

export async function registrarAjustePrioridade(
  input: AjustePrioridadeInput
): Promise<void> {
  // score_anterior é derivado no servidor pelo trigger fn_historico_prioridade_preparar()
  const { error } = await supabase.from('historico_prioridade').insert({
    demanda_id: input.demanda_id,
    acao: input.acao,
    score_novo: input.acao === 'ajuste_manual' ? input.score_novo : null,
    alterado_por: input.alterado_por.trim(),
    justificativa: input.justificativa.trim(),
  });

  if (error) {
    if (error.message.includes('demanda concluída')) {
      throw new Error(
        'Não é permitido ajustar prioridade de uma demanda concluída.'
      );
    }
    if (error.message.includes('priorização automática')) {
      throw new Error('Esta demanda já está usando a priorização automática.');
    }
    if (error.message.includes('justificativa')) {
      throw new Error('A justificativa deve ter pelo menos 10 caracteres.');
    }
    if (error.message.includes('alterado_por')) {
      throw new Error('Informe quem está realizando o ajuste (>= 2 caracteres).');
    }
    throw new Error(`Erro ao registrar ajuste de prioridade: ${error.message}`);
  }
}
