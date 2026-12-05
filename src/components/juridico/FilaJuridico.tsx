import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  FileText,
  FilterX,
  Lock,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import {
  BADGE_PRAZO_CLASSES,
  PRIORIDADE_VISUAL,
  STATUS_BADGE_CLASSES,
  STATUS_LABELS,
  STATUS_OPCOES,
  TIPOS_DEMANDA_CONFIG,
} from '../../config/tiposDemandaConfig';
import type { DemandaFila, StatusDemanda, TipoDemandaCodigo } from '../../types/demanda';
import {
  FILTROS_INICIAIS_FILA,
  type FiltroPrazoKpi,
  type FiltrosFilaJuridico,
  filtrarDemandasFila,
  temFiltroAtivo,
} from '../../utils/filaFilters';
import { formatarLabelPrazo, formatarMoedaBRL } from '../../utils/formatters';
import { DetalheDemandaDrawer } from './DetalheDemandaDrawer';

interface FilaJuridicoProps {
  demandas: DemandaFila[];
  carregando: boolean;
  onAtualizado: () => Promise<void> | void;
}

const TIPOS_OPCOES: TipoDemandaCodigo[] = [
  'regulatorio_compliance',
  'contrato_cliente',
  'contrato_fornecedor',
  'duvida_parecer',
];

export function FilaJuridico({
  demandas,
  carregando,
  onAtualizado,
}: FilaJuridicoProps) {
  const [filtros, setFiltros] = useState<FiltrosFilaJuridico>(
    FILTROS_INICIAIS_FILA
  );
  const [demandaSelecionadaId, setDemandaSelecionadaId] = useState<
    string | null
  >(null);

  const abertas = useMemo(
    () => demandas.filter((d) => d.status !== 'concluida'),
    [demandas]
  );

  const totalVencidas = useMemo(
    () => abertas.filter((d) => d.faixa_prazo === 'VENCIDO').length,
    [abertas]
  );
  const totalHoje = useMemo(
    () => abertas.filter((d) => d.faixa_prazo === 'VENCE HOJE').length,
    [abertas]
  );
  const totalSemana = useMemo(
    () => abertas.filter((d) => d.faixa_prazo === 'ESTA SEMANA').length,
    [abertas]
  );
  const totalOverride = useMemo(
    () => abertas.filter((d) => d.tem_override_manual).length,
    [abertas]
  );

  const demandasFiltradas = useMemo(
    () => filtrarDemandasFila(demandas, filtros),
    [demandas, filtros]
  );

  const demandaSelecionada = useMemo(
    () => demandas.find((d) => d.id === demandaSelecionadaId) ?? null,
    [demandas, demandaSelecionadaId]
  );

  const filtroAtivo = temFiltroAtivo(filtros);

  function alternarKpi(alvo: FiltroPrazoKpi) {
    setFiltros((prev) => ({
      ...prev,
      faixaPrazo: prev.faixaPrazo === alvo ? 'TODAS' : alvo,
    }));
  }

  function limparFiltros() {
    setFiltros(FILTROS_INICIAIS_FILA);
  }

  const cardsKpi: {
    id: FiltroPrazoKpi;
    titulo: string;
    valor: number;
    corBase: string;
    corAtivo: string;
    corTexto: string;
    corNumero: string;
  }[] = [
    {
      id: 'VENCIDO',
      titulo: 'Vencidas',
      valor: totalVencidas,
      corBase: 'border-rose-200 hover:border-rose-300',
      corAtivo: 'border-rose-500 ring-2 ring-rose-200',
      corTexto: 'text-rose-700',
      corNumero: 'text-rose-900',
    },
    {
      id: 'VENCE HOJE',
      titulo: 'Vence Hoje',
      valor: totalHoje,
      corBase: 'border-amber-200 hover:border-amber-300',
      corAtivo: 'border-amber-500 ring-2 ring-amber-200',
      corTexto: 'text-amber-800',
      corNumero: 'text-amber-900',
    },
    {
      id: 'ESTA SEMANA',
      titulo: 'Esta Semana',
      valor: totalSemana,
      corBase: 'border-sky-200 hover:border-sky-300',
      corAtivo: 'border-sky-500 ring-2 ring-sky-200',
      corTexto: 'text-sky-800',
      corNumero: 'text-sky-900',
    },
    {
      id: 'COM_OVERRIDE',
      titulo: 'Com Ajuste Manual',
      valor: totalOverride,
      corBase: 'border-violet-200 hover:border-violet-300',
      corAtivo: 'border-violet-500 ring-2 ring-violet-200',
      corTexto: 'text-violet-800',
      corNumero: 'text-violet-900',
    },
  ];

  return (
    <div className="space-y-5">
      {/* 1. KPIs clicáveis */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cardsKpi.map((card) => {
          const ativo = filtros.faixaPrazo === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => alternarKpi(card.id)}
              aria-pressed={ativo}
              className={`text-left bg-white rounded-xl border p-4 transition ${
                ativo ? card.corAtivo : card.corBase
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className={`text-xs font-medium ${card.corTexto}`}>
                  {card.titulo}
                </p>
                {ativo && (
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                    Filtrando
                  </span>
                )}
              </div>
              <p className={`text-2xl font-bold mt-1 ${card.corNumero}`}>
                {card.valor}
              </p>
            </button>
          );
        })}
      </section>

      {/* 2. Barra de Busca e Filtros */}
      <section className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filtros.busca}
              onChange={(e) =>
                setFiltros((prev) => ({ ...prev, busca: e.target.value }))
              }
              placeholder="Buscar por protocolo, título, cliente, CNPJ ou área..."
              aria-label="Buscar demandas na fila"
              className="w-full rounded-lg border border-slate-300 pl-9 pr-8 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
            />
            {filtros.busca && (
              <button
                type="button"
                onClick={() => setFiltros((prev) => ({ ...prev, busca: '' }))}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="md:col-span-3">
            <select
              value={filtros.tipoDemanda}
              onChange={(e) =>
                setFiltros((prev) => ({
                  ...prev,
                  tipoDemanda: e.target.value as TipoDemandaCodigo | 'TODOS',
                }))
              }
              aria-label="Filtrar por tipo de demanda"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
            >
              <option value="TODOS">Todos os tipos</option>
              {TIPOS_OPCOES.map((codigo) => (
                <option key={codigo} value={codigo}>
                  {TIPOS_DEMANDA_CONFIG[codigo].nomeExibicao}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={filtros.status}
              onChange={(e) =>
                setFiltros((prev) => ({
                  ...prev,
                  status: e.target.value as StatusDemanda | 'TODOS',
                }))
              }
              aria-label="Filtrar por status"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
            >
              <option value="TODOS">Todos os status</option>
              {STATUS_OPCOES.map((st) => (
                <option key={st} value={st}>
                  {STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          <label className="md:col-span-2 inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none px-1">
            <input
              type="checkbox"
              checked={filtros.ocultarConcluidas}
              onChange={(e) =>
                setFiltros((prev) => ({
                  ...prev,
                  ocultarConcluidas: e.target.checked,
                }))
              }
              className="h-4 w-4 rounded border-slate-300 text-alocc-navy focus:ring-alocc-navy"
            />
            Ocultar concluídas
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1">
          <span>
            Exibindo{' '}
            <strong className="text-slate-800">{demandasFiltradas.length}</strong>{' '}
            de <strong className="text-slate-800">{demandas.length}</strong>{' '}
            demandas
          </span>

          {filtroAtivo && (
            <button
              type="button"
              onClick={limparFiltros}
              className="inline-flex items-center gap-1 text-alocc-navy hover:underline font-semibold"
            >
              <FilterX className="h-3.5 w-3.5" />
              Limpar filtros
            </button>
          )}
        </div>
      </section>

      {/* 3. Lista Priorizada */}
      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Fila Priorizada do Jurídico
          </h2>
          <span className="text-xs text-slate-500">
            Clique em um item para detalhes, anexo e atendimento
          </span>
        </div>

        {carregando && demandas.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Carregando fila do Jurídico...
          </div>
        ) : demandasFiltradas.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-slate-600">
              Nenhuma demanda encontrada com os filtros atuais.
            </p>
            {filtroAtivo && (
              <button
                type="button"
                onClick={limparFiltros}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-alocc-navy text-white hover:bg-alocc-navy-light transition"
              >
                <FilterX className="h-3.5 w-3.5" />
                Limpar filtros
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {demandasFiltradas.map((d) => {
              const concluida = d.status === 'concluida';
              const visual = PRIORIDADE_VISUAL[d.nivel_prioridade];

              return (
                <div
                  key={d.id}
                  onClick={() => setDemandaSelecionadaId(d.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setDemandaSelecionadaId(d.id);
                    }
                  }}
                  className={`p-4 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/90 transition ${
                    concluida
                      ? 'border-l-4 border-l-slate-200 bg-slate-50/60 opacity-80'
                      : visual.borda
                  }`}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-semibold text-slate-500">
                        {d.protocolo}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${
                          concluida
                            ? 'bg-slate-100 text-slate-600 border-slate-200'
                            : BADGE_PRAZO_CLASSES[d.faixa_prazo]
                        }`}
                      >
                        {formatarLabelPrazo(
                          d.faixa_prazo,
                          d.data_limite_br,
                          d.dias_ate_prazo,
                          d.status
                        )}
                      </span>
                      {d.trava_compliance && (
                        <span
                          title="Prazo regulatório de alto risco vencido: mantido automaticamente no topo da fila, independentemente do score."
                          className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-rose-700 text-white"
                        >
                          <Lock className="h-3 w-3" />
                          Trava Regulatória — topo automático
                        </span>
                      )}
                      {d.tem_override_manual && (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 border border-violet-200">
                          Prioridade Ajustada Manualmente
                        </span>
                      )}
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded-full border ${
                          STATUS_BADGE_CLASSES[d.status]
                        }`}
                      >
                        {STATUS_LABELS[d.status]}
                      </span>
                    </div>

                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {d.titulo}
                    </p>

                    <p className="text-xs text-slate-600">
                      {d.motivo_prioridade}
                    </p>

                    {d.status === 'aguardando_solicitante' &&
                      d.pendencia_descricao && (
                        <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1 inline-flex items-center gap-1.5 max-w-full">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                          <span className="truncate">
                            <strong>Pendência:</strong> {d.pendencia_descricao}
                          </span>
                        </p>
                      )}

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span>{d.area_solicitante}</span>
                      <span>·</span>
                      <span>{d.tipo_demanda_nome}</span>
                      <span>·</span>
                      <span>Valor: {formatarMoedaBRL(d.valor_financeiro)}</span>
                      {d.responsavel_juridico && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 text-alocc-navy font-medium">
                            <UserCheck className="h-3.5 w-3.5" />
                            {d.responsavel_juridico}
                          </span>
                        </>
                      )}
                      {d.anexo_nome && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 text-slate-600">
                            <FileText className="h-3.5 w-3.5" />
                            {d.anexo_nome}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center justify-between md:justify-end gap-4 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
                    <div className="flex md:flex-col items-center md:items-end gap-2 md:gap-1">
                      <div className="flex items-center gap-2">
                        {!concluida && (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${visual.badge}`}
                          >
                            {visual.label}
                          </span>
                        )}
                        <span
                          className={`text-2xl font-bold tabular-nums ${
                            concluida ? 'text-slate-500' : visual.scoreTexto
                          }`}
                        >
                          {d.score_efetivo}
                        </span>
                      </div>
                      <span
                        className={`text-[11px] font-medium tracking-wide ${
                          d.tem_override_manual
                            ? 'text-violet-700'
                            : 'text-slate-500 uppercase'
                        }`}
                      >
                        {d.tem_override_manual
                          ? (() => {
                              const delta =
                                d.score_efetivo - d.score_automatico;
                              return `Auto ${d.score_automatico} → ${
                                delta >= 0 ? `+${delta}` : delta
                              }`;
                            })()
                          : 'Score / 100'}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-alocc-navy">
                      Atender
                      <ChevronRight className="h-4 w-4" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {demandaSelecionada && (
        <DetalheDemandaDrawer
          demanda={demandaSelecionada}
          onFechar={() => setDemandaSelecionadaId(null)}
          onSalvo={onAtualizado}
        />
      )}
    </div>
  );
}
