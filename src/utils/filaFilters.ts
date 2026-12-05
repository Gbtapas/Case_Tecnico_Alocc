import type {
  DemandaFila,
  FaixaPrazo,
  StatusDemanda,
  TipoDemandaCodigo,
} from '../types/demanda';

export type FiltroPrazoKpi = FaixaPrazo | 'TODAS' | 'COM_OVERRIDE';

export interface FiltrosFilaJuridico {
  busca: string;
  faixaPrazo: FiltroPrazoKpi;
  tipoDemanda: TipoDemandaCodigo | 'TODOS';
  status: StatusDemanda | 'TODOS';
  ocultarConcluidas: boolean;
}

export const FILTROS_INICIAIS_FILA: FiltrosFilaJuridico = {
  busca: '',
  faixaPrazo: 'TODAS',
  tipoDemanda: 'TODOS',
  status: 'TODOS',
  ocultarConcluidas: false,
};

function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function temFiltroAtivo(filtros: FiltrosFilaJuridico): boolean {
  return (
    filtros.busca.trim().length > 0 ||
    filtros.faixaPrazo !== 'TODAS' ||
    filtros.tipoDemanda !== 'TODOS' ||
    filtros.status !== 'TODOS' ||
    filtros.ocultarConcluidas
  );
}

export function filtrarDemandasFila(
  demandas: DemandaFila[],
  filtros: FiltrosFilaJuridico
): DemandaFila[] {
  const termo = normalizarTexto(filtros.busca);

  return demandas.filter((d) => {
    if (
      filtros.ocultarConcluidas &&
      filtros.status !== 'concluida' &&
      d.status === 'concluida'
    ) {
      return false;
    }

    if (filtros.faixaPrazo === 'COM_OVERRIDE') {
      if (d.status === 'concluida' || !d.tem_override_manual) {
        return false;
      }
    } else if (filtros.faixaPrazo !== 'TODAS') {
      if (d.status === 'concluida' || d.faixa_prazo !== filtros.faixaPrazo) {
        return false;
      }
    }

    if (
      filtros.tipoDemanda !== 'TODOS' &&
      d.tipo_demanda !== filtros.tipoDemanda
    ) {
      return false;
    }

    if (filtros.status !== 'TODOS' && d.status !== filtros.status) {
      return false;
    }

    if (termo) {
      const campos = [
        d.protocolo,
        d.titulo,
        d.descricao,
        d.solicitante_nome,
        d.solicitante_email,
        d.area_solicitante,
        d.empresa_grupo,
        d.responsavel_juridico ?? '',
        ...Object.values(d.dados_especificos ?? {}),
      ];
      const encontrou = campos.some((valor) =>
        normalizarTexto(valor).includes(termo)
      );
      if (!encontrou) {
        return false;
      }
    }

    return true;
  });
}

export function filtrarMeusPedidos(
  demandas: DemandaFila[],
  termoBusca: string
): DemandaFila[] {
  const termo = normalizarTexto(termoBusca);
  if (!termo) {
    return [];
  }

  return demandas
    .filter((d) => {
      const campos = [d.protocolo, d.solicitante_email, d.solicitante_nome];
      return campos.some((valor) => normalizarTexto(valor).includes(termo));
    })
    .sort(
      (a, b) =>
        new Date(b.criado_em).getTime() - new Date(a.criado_em).getTime()
    );
}
