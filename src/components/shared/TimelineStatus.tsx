import { AlertCircle, ArrowRight, Clock, UserCheck } from 'lucide-react';
import {
  STATUS_BADGE_CLASSES,
  STATUS_LABELS,
} from '../../config/tiposDemandaConfig';
import type { HistoricoStatus } from '../../types/demanda';
import { formatarDataHoraBR } from '../../utils/formatters';

interface TimelineStatusProps {
  historico: HistoricoStatus[];
  carregando: boolean;
  erro: string | null;
}

export function TimelineStatus({
  historico,
  carregando,
  erro,
}: TimelineStatusProps) {
  if (carregando && historico.length === 0) {
    return (
      <p className="text-xs text-slate-500">
        Carregando linha do tempo do atendimento...
      </p>
    );
  }

  if (erro) {
    return (
      <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{erro}</span>
      </div>
    );
  }

  if (historico.length === 0) {
    return (
      <p className="text-xs text-slate-500">
        Nenhum evento de status registrado ainda.
      </p>
    );
  }

  return (
    <ol className="relative border-l border-slate-200 ml-2 space-y-4">
      {historico.map((item, idx) => {
        const ehAtual = idx === 0;
        const ehPendencia = item.status_novo === 'aguardando_solicitante';

        return (
          <li key={item.id} className="pl-5 relative">
            <span
              className={`absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                ehPendencia
                  ? 'bg-amber-500'
                  : ehAtual
                    ? 'bg-alocc-navy'
                    : 'bg-slate-300'
              }`}
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {item.status_anterior && (
                  <>
                    <span className="text-[11px] text-slate-500">
                      {STATUS_LABELS[item.status_anterior]}
                    </span>
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                  </>
                )}
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                    STATUS_BADGE_CLASSES[item.status_novo]
                  }`}
                >
                  {STATUS_LABELS[item.status_novo]}
                </span>
              </div>

              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <Clock className="h-3 w-3" />
                {formatarDataHoraBR(item.criado_em)}
              </span>
            </div>

            {item.responsavel_juridico && (
              <p className="text-xs text-slate-600 mt-1 inline-flex items-center gap-1">
                <UserCheck className="h-3.5 w-3.5 text-alocc-navy" />
                Responsável: <strong>{item.responsavel_juridico}</strong>
              </p>
            )}

            {item.observacao && (
              <p
                className={`text-xs mt-1.5 rounded-lg px-2.5 py-2 ${
                  ehPendencia
                    ? 'bg-amber-50 border border-amber-200 text-amber-950 font-medium'
                    : 'bg-slate-50 border border-slate-200 text-slate-700'
                }`}
              >
                {item.observacao}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
