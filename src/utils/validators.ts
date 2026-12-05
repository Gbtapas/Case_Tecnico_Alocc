import { TIPOS_DEMANDA_CONFIG } from '../config/tiposDemandaConfig';
import type {
  EstadoFormularioDemanda,
  StatusDemanda,
  TipoDemandaCodigo,
} from '../types/demanda';
import { parseMoedaBRL } from './formatters';

export const MAX_ANEXO_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_ANEXO_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
] as const;

export const ALLOWED_ANEXO_EXTENSIONS = [
  'pdf',
  'doc',
  'docx',
  'png',
  'jpg',
  'jpeg',
] as const;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function extrairExtensaoSegura(nomeArquivo: string): string | null {
  const base = nomeArquivo.trim().split(/[/\\]/).pop() ?? '';
  const partes = base.split('.');
  if (partes.length < 2) return null;
  const ext = partes.pop()?.toLowerCase() ?? '';
  return (ALLOWED_ANEXO_EXTENSIONS as readonly string[]).includes(ext)
    ? ext
    : null;
}

export function validarArquivoAnexo(
  arquivo: Pick<File, 'name' | 'size' | 'type'>
): { valido: boolean; erro: string | null } {
  if (arquivo.size <= 0) {
    return { valido: false, erro: 'O arquivo selecionado está vazio.' };
  }

  if (arquivo.size > MAX_ANEXO_BYTES) {
    return {
      valido: false,
      erro: 'O arquivo excede o limite máximo de 10 MB.',
    };
  }

  const extensao = extrairExtensaoSegura(arquivo.name);
  if (!extensao) {
    return {
      valido: false,
      erro: 'Formato não permitido. Envie PDF, DOC, DOCX, PNG ou JPG.',
    };
  }

  if (
    arquivo.type &&
    !(ALLOWED_ANEXO_MIME_TYPES as readonly string[]).includes(arquivo.type)
  ) {
    return {
      valido: false,
      erro: 'Tipo de arquivo inválido. Envie PDF, DOC, DOCX, PNG ou JPG.',
    };
  }

  return { valido: true, erro: null };
}

export function gerarCaminhoAnexo(
  tipoDemanda: TipoDemandaCodigo,
  nomeOriginal: string,
  uuid?: string
): string {
  const ext = extrairExtensaoSegura(nomeOriginal) ?? 'bin';
  const id = uuid ?? crypto.randomUUID();
  return `${tipoDemanda}/${id}.${ext}`;
}

export function formatarTamanhoArquivo(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export function validarEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

export function validarFormularioDemanda(estado: EstadoFormularioDemanda): {
  valido: boolean;
  pendencias: string[];
  valorNumerico: number | null;
  erroValor: string | null;
} {
  const config = TIPOS_DEMANDA_CONFIG[estado.tipo_demanda];
  const pendencias: string[] = [];

  if (estado.titulo.trim().length < 5) {
    pendencias.push('Título da demanda (mínimo 5 caracteres)');
  }

  if (estado.descricao.trim().length < 10) {
    pendencias.push('Descrição detalhada (mínimo 10 caracteres)');
  }

  if (estado.solicitante_nome.trim().length < 2) {
    pendencias.push('Nome do solicitante');
  }

  if (!validarEmail(estado.solicitante_email)) {
    pendencias.push('E-mail corporativo válido');
  }

  if (!estado.area_solicitante) {
    pendencias.push('Área solicitante');
  }

  if (!estado.empresa_grupo.trim()) {
    pendencias.push('Empresa do grupo');
  }

  if (!ISO_DATE_REGEX.test(estado.data_limite)) {
    pendencias.push('Data-limite');
  }

  let valorNumerico: number | null = null;
  let erroValor: string | null = null;
  const valorPreenchido = estado.valor_texto.trim().length > 0;

  if (valorPreenchido) {
    valorNumerico = parseMoedaBRL(estado.valor_texto);
    if (valorNumerico === null) {
      erroValor = 'Informe um valor financeiro válido (ex.: 85.000,00).';
      pendencias.push('Valor financeiro válido');
    } else if (config.valorObrigatorio && valorNumerico <= 0) {
      erroValor = 'Para contratos, o valor financeiro deve ser maior que zero.';
      pendencias.push('Valor financeiro maior que R$ 0,00');
    }
  } else if (config.valorObrigatorio) {
    erroValor = 'Valor financeiro obrigatório para este tipo de demanda.';
    pendencias.push('Valor financeiro do contrato');
  }

  for (const campo of config.camposEspecificos) {
    if (campo.obrigatorio) {
      const preenchido = (estado.dados_especificos[campo.chave] ?? '').trim();
      if (!preenchido) {
        pendencias.push(campo.label);
      }
    }
  }

  if (estado.arquivo) {
    const validacaoArquivo = validarArquivoAnexo(estado.arquivo);
    if (!validacaoArquivo.valido) {
      pendencias.push(validacaoArquivo.erro ?? 'Arquivo anexo inválido');
    }
  } else if (config.anexoObrigatorio) {
    pendencias.push('Anexo obrigatório');
  }

  const itensFaltantes = config.checklist.filter(
    (item) => estado.checklist_confirmado[item.chave] !== true
  );
  if (itensFaltantes.length > 0) {
    pendencias.push(
      `Confirmar ${itensFaltantes.length} ${
        itensFaltantes.length === 1
          ? 'item do checklist'
          : 'itens do checklist'
      }`
    );
  }

  return {
    valido: pendencias.length === 0,
    pendencias,
    valorNumerico,
    erroValor,
  };
}

export function isDataPassada(dataISO: string, hojeISO: string): boolean {
  if (!ISO_DATE_REGEX.test(dataISO) || !ISO_DATE_REGEX.test(hojeISO)) {
    return false;
  }
  return dataISO < hojeISO;
}

export function validarAtendimentoDemanda(input: {
  status: StatusDemanda;
  pendenciaDescricao: string;
}): { valido: boolean; erro: string | null } {
  if (
    input.status === 'aguardando_solicitante' &&
    input.pendenciaDescricao.trim().length < 10
  ) {
    return {
      valido: false,
      erro: 'Descreva o que falta o solicitante enviar (mínimo de 10 caracteres).',
    };
  }
  return { valido: true, erro: null };
}

export function validarAjustePrioridade(input: {
  acao: 'ajuste_manual' | 'reverter_automatico';
  scoreTexto: string;
  alteradoPor: string;
  justificativa: string;
  statusDemanda: StatusDemanda;
  temOverrideAtual: boolean;
}): { valido: boolean; erros: string[]; scoreNumerico: number | null } {
  const erros: string[] = [];

  if (input.statusDemanda === 'concluida') {
    erros.push('Não é permitido ajustar prioridade de demanda concluída.');
  }

  if (input.acao === 'reverter_automatico' && !input.temOverrideAtual) {
    erros.push('Esta demanda já está usando o score automático.');
  }

  if (input.alteradoPor.trim().length < 2) {
    erros.push('Informe quem está realizando o ajuste (mínimo 2 caracteres).');
  }

  if (input.justificativa.trim().length < 10) {
    erros.push('Informe uma justificativa objetiva (mínimo 10 caracteres).');
  }

  let scoreNumerico: number | null = null;
  if (input.acao === 'ajuste_manual') {
    const texto = input.scoreTexto.trim();
    if (!/^\d+$/.test(texto)) {
      erros.push('Informe uma nota inteira entre 0 e 100.');
    } else {
      const numero = Number(texto);
      if (!Number.isInteger(numero) || numero < 0 || numero > 100) {
        erros.push('A nota manual deve estar entre 0 e 100.');
      } else {
        scoreNumerico = numero;
      }
    }
  }

  return {
    valido: erros.length === 0,
    erros,
    scoreNumerico,
  };
}
