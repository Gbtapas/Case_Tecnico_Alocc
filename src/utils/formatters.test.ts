import { describe, expect, it } from 'vitest';
import {
  formatarDataHoraBR,
  formatarLabelPrazo,
  formatarMoedaBRL,
  hojeBrasiliaISO,
  parseMoedaBRL,
} from './formatters';

describe('formatarMoedaBRL', () => {
  it('formata valores positivos no padrão brasileiro com R$', () => {
    expect(formatarMoedaBRL(1500000)).toBe('R$\u00a01.500.000,00');
    expect(formatarMoedaBRL(7500.5)).toBe('R$\u00a07.500,50');
  });

  it('retorna texto amigável quando valor é nulo ou indefinido', () => {
    expect(formatarMoedaBRL(null)).toBe('Não informado');
    expect(formatarMoedaBRL(undefined)).toBe('Não informado');
  });
});

describe('parseMoedaBRL', () => {
  it('aceita formatos brasileiros com ponto de milhar, vírgula e prefixo R$', () => {
    expect(parseMoedaBRL('R$ 1.500.000,00')).toBe(1500000);
    expect(parseMoedaBRL('85.000')).toBe(85000);
    expect(parseMoedaBRL('7500.50')).toBe(7500.5);
    expect(parseMoedaBRL('420000,00')).toBe(420000);
  });

  it('rejeita vazio, texto inválido ou valores negativos', () => {
    expect(parseMoedaBRL('')).toBeNull();
    expect(parseMoedaBRL('   ')).toBeNull();
    expect(parseMoedaBRL('-500')).toBeNull();
    expect(parseMoedaBRL('abc')).toBeNull();
  });
});

describe('hojeBrasiliaISO', () => {
  it('respeita o fuso America/Sao_Paulo quando já virou o dia em UTC', () => {
    // 04/12/2026 01:30 UTC corresponde a 03/12/2026 22:30 em Brasília
    const madrugadaUtc = new Date('2026-12-04T01:30:00.000Z');
    expect(hojeBrasiliaISO(madrugadaUtc)).toBe('2026-12-03');
  });
});

describe('formatarLabelPrazo', () => {
  it('exibe etiqueta junto com a data exata para cada faixa', () => {
    expect(formatarLabelPrazo('VENCIDO', '02/12/2026', -2)).toBe('VENCIDO · 02/12/2026 (há 2d)');
    expect(formatarLabelPrazo('VENCE HOJE', '04/12/2026', 0)).toBe('VENCE HOJE · 04/12/2026');
    expect(formatarLabelPrazo('ESTA SEMANA', '06/12/2026', 2)).toBe('ESTA SEMANA · 06/12/2026 (em 2d)');
    expect(formatarLabelPrazo('NO PRAZO', '16/12/2026', 12)).toBe('NO PRAZO · 16/12/2026 (em 12d)');
    expect(formatarLabelPrazo('VENCIDO', '03/12/2026', -1, 'concluida')).toBe('CONCLUÍDA · 03/12/2026');
  });
});

describe('formatarDataHoraBR', () => {
  it('formata timestamp ISO em horário de Brasília', () => {
    expect(formatarDataHoraBR('2026-12-04T15:30:00.000Z')).toBe('04/12/2026, 12:30');
  });
});
