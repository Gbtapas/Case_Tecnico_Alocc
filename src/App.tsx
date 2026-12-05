import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ClipboardList,
  PlusCircle,
  RefreshCw,
  Scale,
  Send,
  SlidersHorizontal,
} from 'lucide-react';
import { FilaJuridico } from './components/juridico/FilaJuridico';
import { FormularioDemanda } from './components/solicitante/FormularioDemanda';
import { MeusPedidos } from './components/solicitante/MeusPedidos';
import { ProtocoloSucesso } from './components/solicitante/ProtocoloSucesso';
import { supabase } from './lib/supabase';
import {
  listarFilaJuridico,
  listarTiposDemanda,
} from './services/demandasService';
import type {
  DemandaCriada,
  DemandaFila,
  TipoDemanda,
} from './types/demanda';

type ModoVisao = 'solicitante' | 'juridico';
type AbaSolicitante = 'nova' | 'meus_pedidos';

export function App() {
  const [modo, setModo] = useState<ModoVisao>('solicitante');
  const [abaSolicitante, setAbaSolicitante] = useState<AbaSolicitante>('nova');
  const [protocoloBuscaInicial, setProtocoloBuscaInicial] = useState<
    string | null
  >(null);
  const [demandas, setDemandas] = useState<DemandaFila[]>([]);
  const [tipos, setTipos] = useState<TipoDemanda[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [realtimeAtivo, setRealtimeAtivo] = useState(false);
  const [demandaCriada, setDemandaCriada] = useState<DemandaCriada | null>(null);

  const carregarDados = useCallback(
    async (opcoes?: { silencioso?: boolean }) => {
      const silencioso = opcoes?.silencioso ?? false;
      if (!silencioso) {
        setCarregando(true);
        setErro(null);
      }
      try {
        const [tiposData, filaData] = await Promise.all([
          listarTiposDemanda(),
          listarFilaJuridico(),
        ]);
        setTipos(tiposData);
        setDemandas(filaData);
        if (silencioso) {
          setErro(null);
        }
      } catch (err) {
        if (!silencioso) {
          setErro(
            err instanceof Error ? err.message : 'Erro ao conectar no Supabase.'
          );
        }
      } finally {
        if (!silencioso) {
          setCarregando(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    void carregarDados();
  }, [carregarDados]);

  useEffect(() => {
    const channel = supabase
      .channel('fila-juridico-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'demandas' },
        () => {
          void carregarDados({ silencioso: true });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'historico_prioridade' },
        () => {
          void carregarDados({ silencioso: true });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'historico_status' },
        () => {
          void carregarDados({ silencioso: true });
        }
      )
      .subscribe((status) => {
        setRealtimeAtivo(status === 'SUBSCRIBED');
      });

    return () => {
      setRealtimeAtivo(false);
      void supabase.removeChannel(channel);
    };
  }, [carregarDados]);

  function handleDemandaCriada(nova: DemandaCriada) {
    setDemandaCriada(nova);
    void carregarDados({ silencioso: true });
  }

  const abertasCount = demandas.filter((d) => d.status !== 'concluida').length;
  const pendenciasSolicitanteCount = demandas.filter(
    (d) => d.status === 'aguardando_solicitante'
  ).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-alocc-navy text-white border-b border-alocc-gold/30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-alocc-gold/20 border border-alocc-gold/50 flex items-center justify-center">
              <Scale className="h-5 w-5 text-alocc-gold" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest text-alocc-gold font-semibold">
                Alocc Gestão Patrimonial
              </p>
              <h1 className="text-lg font-semibold leading-tight">
                Central de Demandas do Jurídico
              </h1>
            </div>
          </div>

          <div
            className="inline-flex rounded-lg bg-alocc-navy-light p-1 border border-white/10 self-start sm:self-auto"
            role="tablist"
            aria-label="Seletor de visão"
          >
            <button
              type="button"
              role="tab"
              aria-selected={modo === 'solicitante'}
              onClick={() => setModo('solicitante')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-sm font-medium transition ${
                modo === 'solicitante'
                  ? 'bg-white text-alocc-navy shadow-sm'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              <Send className="h-4 w-4" />
              Modo Solicitante
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={modo === 'juridico'}
              onClick={() => setModo('juridico')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-sm font-medium transition ${
                modo === 'juridico'
                  ? 'bg-white text-alocc-navy shadow-sm'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              Modo Jurídico
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Barra discreta de status e sincronização */}
        <section className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-medium ${
                realtimeAtivo
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  realtimeAtivo ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              {realtimeAtivo
                ? 'Ao vivo'
                : carregando
                  ? 'Conectando...'
                  : 'Sincronizado'}
            </span>
            <span>
              {abertasCount}{' '}
              {abertasCount === 1 ? 'demanda aberta' : 'demandas abertas'} na fila
            </span>
          </div>

          <button
            type="button"
            onClick={() => void carregarDados()}
            disabled={carregando}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 font-medium transition"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${carregando ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </section>

        {erro && (
          <section className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-rose-900">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold">Falha ao consultar o Supabase</p>
                <p className="text-rose-700 text-xs mt-0.5">{erro}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void carregarDados()}
              className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold text-rose-800 hover:bg-rose-100 self-start sm:self-auto"
            >
              Tentar novamente
            </button>
          </section>
        )}

        {modo === 'solicitante' ? (
          <div className="space-y-5">
            <div
              className="inline-flex flex-wrap gap-2 bg-white border border-slate-200 rounded-xl p-1.5 shadow-xs"
              role="tablist"
              aria-label="Navegação do solicitante"
            >
              <button
                type="button"
                role="tab"
                aria-selected={abaSolicitante === 'nova'}
                onClick={() => {
                  setAbaSolicitante('nova');
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition ${
                  abaSolicitante === 'nova'
                    ? 'bg-alocc-navy text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <PlusCircle className="h-4 w-4" />
                Nova Demanda
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={abaSolicitante === 'meus_pedidos'}
                onClick={() => {
                  setDemandaCriada(null);
                  setAbaSolicitante('meus_pedidos');
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition ${
                  abaSolicitante === 'meus_pedidos'
                    ? 'bg-alocc-navy text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <ClipboardList className="h-4 w-4" />
                Meus Pedidos
                {pendenciasSolicitanteCount > 0 && (
                  <span
                    className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full ${
                      abaSolicitante === 'meus_pedidos'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {pendenciasSolicitanteCount}{' '}
                    {pendenciasSolicitanteCount === 1
                      ? 'pendência'
                      : 'pendências'}
                  </span>
                )}
              </button>
            </div>

            {abaSolicitante === 'meus_pedidos' ? (
              <MeusPedidos
                demandas={demandas}
                carregando={carregando}
                protocoloInicial={protocoloBuscaInicial}
                onNovaDemanda={() => {
                  setDemandaCriada(null);
                  setAbaSolicitante('nova');
                }}
              />
            ) : demandaCriada ? (
              <ProtocoloSucesso
                demanda={demandaCriada}
                onNovaDemanda={() => setDemandaCriada(null)}
                onAcompanharPedido={(protocolo) => {
                  setDemandaCriada(null);
                  setProtocoloBuscaInicial(protocolo);
                  setAbaSolicitante('meus_pedidos');
                }}
                onIrParaFila={() => {
                  setDemandaCriada(null);
                  setModo('juridico');
                }}
              />
            ) : (
              <FormularioDemanda tipos={tipos} onCriada={handleDemandaCriada} />
            )}
          </div>
        ) : (
          <FilaJuridico
            demandas={demandas}
            carregando={carregando}
            onAtualizado={() => carregarDados({ silencioso: true })}
          />
        )}
      </main>
    </div>
  );
}

export default App;
