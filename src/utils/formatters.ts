import type { FaixaPrazo, StatusDemanda } from '../types/demanda';

const BRL_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatarMoedaBRL(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) {
    return 'Não informado';
  }
  return BRL_FORMATTER.format(valor);
}

/**
 * Converte entradas brasileiras ("1.500.000,00", "R$ 85.000", "7500.50") para número.
 * Retorna null se vazio ou inválido/negativo.
 */
export function parseMoedaBRL(texto: string): number | null {
  const limpo = texto.replace(/R\$\s?/gi, '').trim();
  if (!limpo) return null;

  let normalizado = limpo;
  if (limpo.includes(',')) {
    normalizado = limpo.replace(/\./g, '').replace(',', '.');
  } else {
    const partes = limpo.split('.');
    if (partes.length > 2 || (partes.length === 2 && partes[1].length === 3)) {
      normalizado = limpo.replace(/\./g, '');
    }
  }

  if (!/^\d+(\.\d{1,2})?$/.test(normalizado)) {
    return null;
  }

  const numero = Number(normalizado);
  if (!Number.isFinite(numero) || numero < 0) {
    return null;
  }

  return Math.round(numero * 100) / 100;
}

/**
 * Retorna a data no formato YYYY-MM-DD sempre no fuso de Brasília,
 * evitando deslocamento de dia por UTC após 21h.
 */
export function hojeBrasiliaISO(data: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(data);
}

export function formatarDataHoraBR(iso: string): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return iso;

  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(data);
}

export function formatarLabelPrazo(
  faixa: FaixaPrazo,
  dataBr: string,
  diasAtePrazo: number,
  status?: StatusDemanda
): string {
  if (status === 'concluida') {
    return `CONCLUÍDA · ${dataBr}`;
  }
  if (faixa === 'VENCIDO') {
    return `VENCIDO · ${dataBr} (há ${Math.abs(diasAtePrazo)}d)`;
  }
  if (faixa === 'VENCE HOJE') {
    return `VENCE HOJE · ${dataBr}`;
  }
  return `${faixa} · ${dataBr} (em ${diasAtePrazo}d)`;
}
