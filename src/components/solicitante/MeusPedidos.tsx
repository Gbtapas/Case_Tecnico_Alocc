import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  History,
  PlusCircle,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import {
  BADGE_PRAZO_CLASSES,
  STATUS_BADGE_CLASSES,
  STATUS_LABELS,
} from '../../config/tiposDemandaConfig';
import { buscarHistoricoStatus } from '../../services/demandasService';
import type { DemandaFila, HistoricoStatus } from '../../types/demanda';
import { filtrarMeusPedidos } from '../../utils/filaFilters';
import {
  formatarDataHoraBR,
  formatarLabelPrazo,
  formatarMoedaBRL,
} from '../../utils/formatters';
import { TimelineStatus } from '../shared/TimelineStatus';

interface MeusPedidosProps {
  demandas: DemandaFila[];
  carregando: boolean;
  protocoloInicial?: string | null;
  onNovaDemanda: () => void;
}

function CardPedido({
  demanda,
  expandidoPorPadrao,
}: {
  demanda: DemandaFila;
  expandidoPorPadrao: boolean;
}) {
  const [expandido, setExpandido] = useState(expandidoPorPadrao);
  const [historico, setHistorico] = useState<HistoricoStatus[]>([]);
  const [carregandoHist, setCarregandoHist] = useState(false);
  const [erroHist, setErroHist] = useState<string | null>(null);

  useEffect(() => {
    if (expandidoPorPadrao) {
      setExpandido(true);
    }
  }, [expandidoPorPadrao]);

  const carregarHistorico = useCallback(async () => {
    setCarregandoHist(true);
    setErroHist(null);
    try {
      const dados = await buscarHistoricoStatus(demanda.id);
      setHistorico(dados);
    } catch (err) {
      setErroHist(
        err instanceof Error ? err.message : 'Erro ao carregar linha do tempo.'
      );
    } finally {
      setCarregandoHist(false);
    }
  }, [demanda.id]);

  useEffect(() => {
    if (expandido) {
      void carregarHistorico();
    }
  }, [expandido, carregarHistorico, demanda.atualizado_em]);

  const concluida = demanda.status === 'concluida';

  return (
    <article className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono font-bold text-alocc-navy bg-slate-100 px-2 py-0.5 rounded">
              {demanda.protocolo}
            </span>
            <span
              className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${
                STATUS_BADGE_CLASSES[demanda.status]
              }`}
            >
              {STATUS_LABELS[demanda.status]}
            </span>
            <span
              className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${
                concluida
                  ? 'bg-slate-100 text-slate-600 border-slate-200'
                  : BADGE_PRAZO_CLASSES[demanda.faixa_prazo]
              }`}
            >
              {formatarLabelPrazo(
                demanda.faixa_prazo,
                demanda.data_limite_br,
                demanda.dias_ate_prazo,
                demanda.status
              )}
            </span>
          </div>

          <h3 className="text-base font-semibold text-slate-900">
            {demanda.titulo}
          </h3>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span>{demanda.tipo_demanda_nome}</span>
            <span>·</span>
            <span>
              Solicitante: {demanda.solicitante_nome} ({demanda.area_solicitante})
            </span>
            <span>·</span>
            <span>Valor: {formatarMoedaBRL(demanda.valor_financeiro)}</span>
            {demanda.anexo_nome && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <FileText className="h-3.5 w-3.5" />
                  {demanda.anexo_nome}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="shrink-0 flex flex-col md:items-end gap-1 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
            <UserCheck className="h-3.5 w-3.5 text-alocc-navy" />
            {demanda.responsavel_juridico ?? 'Aguardando atribuição'}
          </span>
          <span className="inline-flex items-center gap-1 text-slate-500">
            <Clock className="h-3 w-3" />
            Atualizado em {formatarDataHoraBR(demanda.atualizado_em)}
          </span>
        </div>
      </div>

      {/* Caixa de destaque quando devolvido para o solicitante */}
      {demanda.status === 'aguardando_solicitante' &&
        demanda.pendencia_descricao && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-amber-950 space-y-1">
              <p className="font-semibold">
                Ação necessária do solicitante — o Jurídico aguarda complemento
              </p>
              <p className="leading-relaxed">{demanda.pendencia_descricao}</p>
            </div>
          </div>
        )}

      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          Critério na fila: <span className="text-slate-700">{demanda.motivo_prioridade}</span>
        </p>

        <button
          type="button"
          onClick={() => setExpandido((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-slate-50 text-alocc-navy hover:bg-slate-100 shrink-0 transition"
        >
          <History className="h-3.5 w-3.5" />
          {expandido ? 'Ocultar linha do tempo' : 'Ver linha do tempo'}
          {expandido ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {expandido && (
        <div className="pt-3 border-t border-slate-100 space-y-3">
          <p className="text-xs font-semibold text-slate-700">
            Histórico cronológico de andamento
          </p>
          <TimelineStatus
            historico={historico}
            carregando={carregandoHist}
            erro={erroHist}
          />
        </div>
      )}
    </article>
  );
}

export function MeusPedidos({
  demandas,
  carregando,
  protocoloInicial,
  onNovaDemanda,
}: MeusPedidosProps) {
  const [termoBusca, setTermoBusca] = useState<string>(protocoloInicial ?? '');
  const [mostrarTodas, setMostrarTodas] = useState<boolean>(false);

  useEffect(() => {
    if (protocoloInicial) {
      setTermoBusca(protocoloInicial);
      setMostrarTodas(false);
    }
  }, [protocoloInicial]);

  const atalhosExemplo = useMemo(() => {
    const pendentes = demandas.filter(
      (d) => d.status === 'aguardando_solicitante'
    );
    const outras = demandas.filter(
      (d) => d.status !== 'aguardando_solicitante'
    );
    return [...pendentes, ...outras].slice(0, 3);
  }, [demandas]);

  const resultados = useMemo(() => {
    if (termoBusca.trim()) {
      return filtrarMeusPedidos(demandas, termoBusca);
    }
    if (mostrarTodas) {
      return [...demandas].sort(
        (a, b) =>
          new Date(b.criado_em).getTime() - new Date(a.criado_em).getTime()
      );
    }
    return [];
  }, [demandas, termoBusca, mostrarTodas]);

  return (
    <div className="space-y-5">
      <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Acompanhamento de Pedidos
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Consulte o status atualizado, o responsável jurídico e eventuais
              pendências sem precisar acionar o time por e-mail ou WhatsApp.
            </p>
          </div>
          <button
            type="button"
            onClick={onNovaDemanda}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 self-start sm:self-auto shrink-0 transition"
          >
            <PlusCircle className="h-4 w-4" />
            Nova Demanda
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={termoBusca}
              onChange={(e) => setTermoBusca(e.target.value)}
              placeholder="Digite o protocolo (ex.: JUR-2026-0005), e-mail corporativo ou nome..."
              aria-label="Consultar pedido por protocolo, e-mail ou nome"
              className="w-full rounded-lg border border-slate-300 pl-9 pr-9 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
            />
            {termoBusca && (
              <button
                type="button"
                onClick={() => setTermoBusca('')}
                aria-label="Limpar consulta"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMostrarTodas((v) => !v)}
            aria-pressed={mostrarTodas}
            className={`px-4 py-2.5 rounded-lg text-xs font-semibold border transition shrink-0 ${
              mostrarTodas
                ? 'bg-alocc-navy text-white border-alocc-navy'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {mostrarTodas
              ? 'Ocultar lista completa'
              : `Listar todos (${demandas.length})`}
          </button>
        </div>

        {!termoBusca.trim() && atalhosExemplo.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="font-medium">Atalhos rápidos:</span>
            {atalhosExemplo.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTermoBusca(item.protocolo)}
                className={`px-2.5 py-1 rounded-full border transition ${
                  item.status === 'aguardando_solicitante'
                    ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100 font-semibold'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {item.protocolo}
                {item.status === 'aguardando_solicitante'
                  ? ' · Com pendência'
                  : ` · ${item.solicitante_nome.split(' ')[0]}`}
              </button>
            ))}
          </div>
        )}
      </section>

      {carregando && demandas.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Carregando solicitações...
        </div>
      ) : !termoBusca.trim() && !mostrarTodas ? (
        <div className="bg-white rounded-xl border border-dashed border-slate-300 p-8 text-center space-y-2">
          <p className="text-sm font-medium text-slate-700">
            Informe seu protocolo ou e-mail corporativo acima para acompanhar o
            andamento.
          </p>
          <p className="text-xs text-slate-500">
            Você também pode clicar em um dos atalhos acima ou em &ldquo;Listar
            todos&rdquo; para navegar pelos pedidos de exemplo.
          </p>
        </div>
      ) : resultados.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
          <p className="text-sm font-medium text-slate-700">
            Nenhum pedido encontrado para &ldquo;{termoBusca}&rdquo;.
          </p>
          <p className="text-xs text-slate-500">
            Confira o protocolo (ex.: JUR-2026-0005) ou o e-mail corporativo
            utilizado no envio.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {resultados.map((demanda) => (
            <CardPedido
              key={demanda.id}
              demanda={demanda}
              expandidoPorPadrao={resultados.length === 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}
