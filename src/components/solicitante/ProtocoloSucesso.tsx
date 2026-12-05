import { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  History,
  PlusCircle,
} from 'lucide-react';
import {
  STATUS_LABELS,
  TIPOS_DEMANDA_CONFIG,
} from '../../config/tiposDemandaConfig';
import type { DemandaCriada } from '../../types/demanda';
import { formatarDataHoraBR, formatarMoedaBRL } from '../../utils/formatters';

interface ProtocoloSucessoProps {
  demanda: DemandaCriada;
  onNovaDemanda: () => void;
  onAcompanharPedido: (protocolo: string) => void;
  onIrParaFila: () => void;
}

export function ProtocoloSucesso({
  demanda,
  onNovaDemanda,
  onAcompanharPedido,
  onIrParaFila,
}: ProtocoloSucessoProps) {
  const [copiado, setCopiado] = useState(false);

  const tipoConfig = TIPOS_DEMANDA_CONFIG[demanda.tipo_demanda];
  const dataLimiteBr = demanda.data_limite.split('-').reverse().join('/');

  async function copiarProtocolo() {
    try {
      await navigator.clipboard.writeText(demanda.protocolo);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <section className="bg-white rounded-xl border border-emerald-200 p-6 sm:p-8 shadow-xs max-w-2xl mx-auto space-y-6">
      <div className="flex flex-col items-center text-center space-y-3">
        <div className="h-12 w-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
          <CheckCircle2 className="h-7 w-7" />
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Demanda registrada e validada
          </p>
          <h2 className="text-xl font-bold text-slate-900 mt-1">
            Solicitação enviada para a fila do Jurídico
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Guarde o número de protocolo abaixo para acompanhar o andamento.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
          <span className="text-lg sm:text-xl font-mono font-bold text-alocc-navy tracking-wide">
            {demanda.protocolo}
          </span>
          <button
            type="button"
            onClick={() => void copiarProtocolo()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition"
          >
            {copiado ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Copiado
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copiar
              </>
            )}
          </button>
        </div>
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 rounded-xl border border-slate-200 p-4 text-sm">
        <div className="sm:col-span-2">
          <dt className="text-xs text-slate-500">Título</dt>
          <dd className="font-semibold text-slate-900">{demanda.titulo}</dd>
        </div>

        <div>
          <dt className="text-xs text-slate-500">Tipo de demanda</dt>
          <dd className="font-medium text-slate-800">
            {tipoConfig?.nomeExibicao ?? demanda.tipo_demanda}
          </dd>
        </div>

        <div>
          <dt className="text-xs text-slate-500">Status inicial</dt>
          <dd className="font-medium text-slate-800">
            {STATUS_LABELS[demanda.status]}
          </dd>
        </div>

        <div>
          <dt className="text-xs text-slate-500">Data-limite informada</dt>
          <dd className="font-medium text-slate-800">{dataLimiteBr}</dd>
        </div>

        <div>
          <dt className="text-xs text-slate-500">Valor financeiro</dt>
          <dd className="font-medium text-slate-800">
            {formatarMoedaBRL(demanda.valor_financeiro)}
          </dd>
        </div>

        <div>
          <dt className="text-xs text-slate-500">Registrado em</dt>
          <dd className="font-medium text-slate-800">
            {formatarDataHoraBR(demanda.criado_em)}
          </dd>
        </div>

        <div>
          <dt className="text-xs text-slate-500">Anexo</dt>
          <dd className="font-medium text-slate-800 flex items-center gap-1.5 truncate">
            {demanda.anexo_nome ? (
              <>
                <FileText className="h-4 w-4 text-slate-500 shrink-0" />
                <span className="truncate">{demanda.anexo_nome}</span>
              </>
            ) : (
              'Sem anexo'
            )}
          </dd>
        </div>
      </dl>

      <div className="flex flex-col sm:flex-row flex-wrap gap-3 justify-center pt-1">
        <button
          type="button"
          onClick={onNovaDemanda}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border border-slate-300 text-slate-700 hover:bg-slate-50 transition"
        >
          <PlusCircle className="h-4 w-4" />
          Enviar Nova Demanda
        </button>

        <button
          type="button"
          onClick={() => onAcompanharPedido(demanda.protocolo)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold border border-alocc-navy text-alocc-navy bg-white hover:bg-slate-50 transition"
        >
          <History className="h-4 w-4" />
          Acompanhar em Meus Pedidos
        </button>

        <button
          type="button"
          onClick={onIrParaFila}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-alocc-navy text-white hover:bg-alocc-navy-light transition"
        >
          Ver na Fila do Jurídico
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
