import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  History,
  Lock,
  RotateCcw,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  UserCheck,
  X,
} from 'lucide-react';
import {
  BADGE_PRAZO_CLASSES,
  PRIORIDADE_VISUAL,
  RESPONSAVEIS_JURIDICO_SUGERIDOS,
  STATUS_LABELS,
  STATUS_OPCOES,
  TIPOS_DEMANDA_CONFIG,
} from '../../config/tiposDemandaConfig';
import {
  atualizarAtendimentoDemanda,
  buscarHistoricoPrioridade,
  buscarHistoricoStatus,
  gerarUrlAssinadaAnexo,
  registrarAjustePrioridade,
} from '../../services/demandasService';
import type {
  DemandaFila,
  HistoricoPrioridade,
  HistoricoStatus,
  StatusDemanda,
} from '../../types/demanda';
import {
  formatarDataHoraBR,
  formatarLabelPrazo,
  formatarMoedaBRL,
} from '../../utils/formatters';
import {
  validarAjustePrioridade,
  validarAtendimentoDemanda,
} from '../../utils/validators';
import { TimelineStatus } from '../shared/TimelineStatus';

interface DetalheDemandaDrawerProps {
  demanda: DemandaFila;
  onFechar: () => void;
  onSalvo: () => Promise<void> | void;
}

export function DetalheDemandaDrawer({
  demanda,
  onFechar,
  onSalvo,
}: DetalheDemandaDrawerProps) {
  const [status, setStatus] = useState<StatusDemanda>(demanda.status);
  const [responsavel, setResponsavel] = useState<string>(
    demanda.responsavel_juridico ?? ''
  );
  const [pendenciaDescricao, setPendenciaDescricao] = useState<string>(
    demanda.pendencia_descricao ?? ''
  );
  const [salvando, setSalvando] = useState(false);
  const [salvoOk, setSalvoOk] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);

  const [scoreManual, setScoreManual] = useState<string>(
    String(demanda.score_efetivo)
  );
  const [alteradoPor, setAlteradoPor] = useState<string>(
    demanda.responsavel_juridico ?? ''
  );
  const [justificativa, setJustificativa] = useState<string>('');
  const [salvandoOverride, setSalvandoOverride] = useState(false);
  const [overrideOk, setOverrideOk] = useState<string | null>(null);
  const [erroOverride, setErroOverride] = useState<string | null>(null);

  const [historicoPrioridade, setHistoricoPrioridade] = useState<
    HistoricoPrioridade[]
  >([]);
  const [carregandoHistoricoPrioridade, setCarregandoHistoricoPrioridade] =
    useState(false);
  const [erroHistoricoPrioridade, setErroHistoricoPrioridade] = useState<
    string | null
  >(null);

  const [historicoStatus, setHistoricoStatus] = useState<HistoricoStatus[]>([]);
  const [carregandoHistoricoStatus, setCarregandoHistoricoStatus] =
    useState(false);
  const [erroHistoricoStatus, setErroHistoricoStatus] = useState<string | null>(
    null
  );

  const [abrindoAnexo, setAbrindoAnexo] = useState(false);
  const [erroAnexo, setErroAnexo] = useState<string | null>(null);

  useEffect(() => {
    setSalvoOk(false);
    setErroSalvar(null);
    setErroAnexo(null);
    setJustificativa('');
    setOverrideOk(null);
    setErroOverride(null);
    setAlteradoPor(demanda.responsavel_juridico ?? '');
  }, [demanda.id]);

  useEffect(() => {
    setStatus(demanda.status);
    setResponsavel(demanda.responsavel_juridico ?? '');
    setPendenciaDescricao(demanda.pendencia_descricao ?? '');
  }, [demanda.status, demanda.responsavel_juridico, demanda.pendencia_descricao]);

  useEffect(() => {
    setScoreManual(String(demanda.score_efetivo));
  }, [demanda.score_efetivo]);

  const carregarHistoricoPrioridade = useCallback(async () => {
    setCarregandoHistoricoPrioridade(true);
    setErroHistoricoPrioridade(null);
    try {
      const dados = await buscarHistoricoPrioridade(demanda.id);
      setHistoricoPrioridade(dados);
    } catch (err) {
      setErroHistoricoPrioridade(
        err instanceof Error
          ? err.message
          : 'Erro ao carregar histórico de prioridade.'
      );
    } finally {
      setCarregandoHistoricoPrioridade(false);
    }
  }, [demanda.id]);

  const carregarHistoricoStatus = useCallback(async () => {
    setCarregandoHistoricoStatus(true);
    setErroHistoricoStatus(null);
    try {
      const dados = await buscarHistoricoStatus(demanda.id);
      setHistoricoStatus(dados);
    } catch (err) {
      setErroHistoricoStatus(
        err instanceof Error
          ? err.message
          : 'Erro ao carregar histórico de status.'
      );
    } finally {
      setCarregandoHistoricoStatus(false);
    }
  }, [demanda.id]);

  useEffect(() => {
    void carregarHistoricoPrioridade();
  }, [
    carregarHistoricoPrioridade,
    demanda.total_ajustes_prioridade,
    demanda.override_em,
  ]);

  useEffect(() => {
    void carregarHistoricoStatus();
  }, [carregarHistoricoStatus, demanda.atualizado_em]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onFechar();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onFechar]);

  const tipoConfig = TIPOS_DEMANDA_CONFIG[demanda.tipo_demanda];
  const visual = PRIORIDADE_VISUAL[demanda.nivel_prioridade];
  const concluida = demanda.status === 'concluida';

  const pendenciaAtual =
    status === 'aguardando_solicitante' ? pendenciaDescricao.trim() || null : null;
  const houveAlteracao =
    status !== demanda.status ||
    (responsavel.trim() || null) !== (demanda.responsavel_juridico || null) ||
    pendenciaAtual !== (demanda.pendencia_descricao || null);

  const validacaoAtendimento = validarAtendimentoDemanda({
    status,
    pendenciaDescricao,
  });

  const validacaoManual = validarAjustePrioridade({
    acao: 'ajuste_manual',
    scoreTexto: scoreManual,
    alteradoPor,
    justificativa,
    statusDemanda: demanda.status,
    temOverrideAtual: demanda.tem_override_manual,
  });

  const validacaoReverter = validarAjustePrioridade({
    acao: 'reverter_automatico',
    scoreTexto: '',
    alteradoPor,
    justificativa,
    statusDemanda: demanda.status,
    temOverrideAtual: demanda.tem_override_manual,
  });

  async function handleSalvarAtendimento(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!houveAlteracao || salvando) return;

    if (!validacaoAtendimento.valido) {
      setErroSalvar(validacaoAtendimento.erro);
      return;
    }

    setSalvando(true);
    setSalvoOk(false);
    setErroSalvar(null);

    try {
      await atualizarAtendimentoDemanda(demanda.id, {
        status,
        responsavel_juridico: responsavel,
        pendencia_descricao:
          status === 'aguardando_solicitante' ? pendenciaDescricao : null,
      });
      await onSalvo();
      await carregarHistoricoStatus();
      setSalvoOk(true);
    } catch (err) {
      setErroSalvar(
        err instanceof Error ? err.message : 'Erro ao salvar alterações.'
      );
    } finally {
      setSalvando(false);
    }
  }

  async function handleAplicarOverride(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (salvandoOverride) return;

    if (!validacaoManual.valido || validacaoManual.scoreNumerico === null) {
      setErroOverride(validacaoManual.erros[0] ?? 'Dados de ajuste inválidos.');
      return;
    }

    setSalvandoOverride(true);
    setOverrideOk(null);
    setErroOverride(null);

    try {
      await registrarAjustePrioridade({
        demanda_id: demanda.id,
        acao: 'ajuste_manual',
        score_novo: validacaoManual.scoreNumerico,
        alterado_por: alteradoPor,
        justificativa,
      });
      setJustificativa('');
      await onSalvo();
      await carregarHistoricoPrioridade();
      setOverrideOk(
        `Prioridade ajustada para ${validacaoManual.scoreNumerico} e registrada no histórico imutável.`
      );
    } catch (err) {
      setErroOverride(
        err instanceof Error
          ? err.message
          : 'Não foi possível registrar o ajuste manual.'
      );
    } finally {
      setSalvandoOverride(false);
    }
  }

  async function handleReverterAutomatico() {
    if (salvandoOverride) return;

    if (!validacaoReverter.valido) {
      setErroOverride(
        validacaoReverter.erros[0] ??
          'Informe quem reverte e a justificativa (>= 10 caracteres).'
      );
      return;
    }

    setSalvandoOverride(true);
    setOverrideOk(null);
    setErroOverride(null);

    try {
      await registrarAjustePrioridade({
        demanda_id: demanda.id,
        acao: 'reverter_automatico',
        score_novo: null,
        alterado_por: alteradoPor,
        justificativa,
      });
      setJustificativa('');
      await onSalvo();
      await carregarHistoricoPrioridade();
      setOverrideOk(
        `Priorização revertida para o cálculo automático (${demanda.score_automatico} pts).`
      );
    } catch (err) {
      setErroOverride(
        err instanceof Error
          ? err.message
          : 'Não foi possível reverter para o cálculo automático.'
      );
    } finally {
      setSalvandoOverride(false);
    }
  }

  async function handleAbrirAnexo() {
    if (!demanda.anexo_path || abrindoAnexo) return;
    setAbrindoAnexo(true);
    setErroAnexo(null);

    try {
      const signedUrl = await gerarUrlAssinadaAnexo(demanda.anexo_path, 120);
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setErroAnexo(
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar o link temporário do documento.'
      );
    } finally {
      setAbrindoAnexo(false);
    }
  }

  const chavesCatalogo = new Set(
    tipoConfig.camposEspecificos.map((c) => c.chave)
  );
  const camposExtras = Object.entries(demanda.dados_especificos ?? {}).filter(
    ([chave, val]) => !chavesCatalogo.has(chave) && val
  );

  const scorePreview = validacaoManual.scoreNumerico ?? demanda.score_efetivo;
  const deltaPreview = scorePreview - demanda.score_automatico;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-titulo-demanda"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onFechar();
        }
      }}
    >
      <aside className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Cabeçalho fixo */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono font-bold text-alocc-navy">
                {demanda.protocolo}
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
              {demanda.trava_compliance && (
                <span
                  title="Prazo regulatório de alto risco vencido: mantido automaticamente no topo da fila, independentemente do score."
                  className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-rose-700 text-white"
                >
                  <Lock className="h-3 w-3" />
                  Trava Regulatória — topo automático
                </span>
              )}
            </div>
            <h2
              id="drawer-titulo-demanda"
              className="text-base sm:text-lg font-semibold text-slate-900 leading-snug"
            >
              {demanda.titulo}
            </h2>
          </div>

          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar painel de detalhes"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Corpo com scroll */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* 1. Transparência da Prioridade */}
          <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Prioridade na Fila
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {demanda.motivo_prioridade}
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className="flex items-center justify-end gap-2">
                  {!concluida && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${visual.badge}`}
                    >
                      {visual.label}
                    </span>
                  )}
                  <span
                    className={`text-2xl font-bold tabular-nums ${
                      concluida ? 'text-slate-600' : visual.scoreTexto
                    }`}
                  >
                    {demanda.score_efetivo}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {demanda.tem_override_manual
                    ? (() => {
                        const delta =
                          demanda.score_efetivo - demanda.score_automatico;
                        return `Auto ${demanda.score_automatico} → ${
                          delta >= 0 ? `+${delta}` : delta
                        }`;
                      })()
                    : 'de 100 pontos'}
                </p>
              </div>
            </div>

            {demanda.tem_override_manual && (
              <div className="rounded-lg border border-violet-200 bg-violet-50 p-3 text-xs text-violet-950 space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-violet-700" />
                  Ajuste manual ativo — registrado por {demanda.override_por}
                </p>
                <p>{demanda.override_justificativa}</p>
                {demanda.override_em && (
                  <p className="text-[11px] text-violet-700">
                    Em {formatarDataHoraBR(demanda.override_em)}
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              <div className="bg-white rounded-lg border border-slate-200 p-2.5">
                <p className="text-[11px] text-slate-500">Prazo</p>
                <p className="text-sm font-bold text-slate-900">
                  {demanda.pontos_prazo}{' '}
                  <span className="text-xs font-normal text-slate-400">/ 40</span>
                </p>
              </div>
              <div className="bg-white rounded-lg border border-slate-200 p-2.5">
                <p className="text-[11px] text-slate-500">Valor</p>
                <p className="text-sm font-bold text-slate-900">
                  {demanda.pontos_valor}{' '}
                  <span className="text-xs font-normal text-slate-400">/ 30</span>
                </p>
              </div>
              <div className="bg-white rounded-lg border border-slate-200 p-2.5">
                <p className="text-[11px] text-slate-500">
                  Risco ({demanda.nivel_risco})
                </p>
                <p className="text-sm font-bold text-slate-900">
                  {demanda.pontos_risco}{' '}
                  <span className="text-xs font-normal text-slate-400">/ 20</span>
                </p>
              </div>
              <div className="bg-white rounded-lg border border-slate-200 p-2.5">
                <p className="text-[11px] text-slate-500">
                  Fila ({demanda.dias_na_fila}d)
                </p>
                <p className="text-sm font-bold text-slate-900">
                  {demanda.pontos_fila}{' '}
                  <span className="text-xs font-normal text-slate-400">/ 10</span>
                </p>
              </div>
            </div>
          </section>

          {/* 2. Atendimento Jurídico (Status, Responsável e Pendência) */}
          <form
            onSubmit={handleSalvarAtendimento}
            className="rounded-xl border border-slate-200 p-4 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-alocc-navy" />
                Atendimento do Time Jurídico
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="drawer_status"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Status da demanda
                </label>
                <select
                  id="drawer_status"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value as StatusDemanda);
                    setSalvoOk(false);
                    setErroSalvar(null);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
                >
                  {STATUS_OPCOES.map((st) => (
                    <option key={st} value={st}>
                      {STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="drawer_responsavel"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Responsável jurídico
                </label>
                <input
                  id="drawer_responsavel"
                  type="text"
                  list="responsaveis-juridico-lista"
                  value={responsavel}
                  onChange={(e) => {
                    setResponsavel(e.target.value);
                    setSalvoOk(false);
                    setErroSalvar(null);
                  }}
                  placeholder="Ex.: Dra. Camila Torres"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
                />
                <datalist id="responsaveis-juridico-lista">
                  {RESPONSAVEIS_JURIDICO_SUGERIDOS.map((nome) => (
                    <option key={nome} value={nome} />
                  ))}
                </datalist>
              </div>
            </div>

            {status === 'aguardando_solicitante' && (
              <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="drawer_pendencia"
                    className="flex items-center gap-1.5 text-xs font-semibold text-amber-950"
                  >
                    <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                    O que falta o solicitante enviar? *
                  </label>
                  <span className="text-[11px] text-amber-900 tabular-nums">
                    {pendenciaDescricao.trim().length}/10 mín.
                  </span>
                </div>
                <textarea
                  id="drawer_pendencia"
                  rows={2}
                  value={pendenciaDescricao}
                  onChange={(e) => {
                    setPendenciaDescricao(e.target.value);
                    setSalvoOk(false);
                    setErroSalvar(null);
                  }}
                  placeholder="Ex.: Falta anexar o comprovante de residência atualizado e a procuração assinada."
                  className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-300 focus:border-amber-500"
                />
                <p className="text-[11px] text-amber-900">
                  Essa mensagem fica destacada para o solicitante na aba{' '}
                  <strong>Meus Pedidos</strong> e é validada no PostgreSQL
                  (mínimo 10 caracteres).
                </p>
              </div>
            )}

            {erroSalvar && (
              <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{erroSalvar}</span>
              </div>
            )}

            {salvoOk && (
              <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Alterações salvas e refletidas na fila.</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={
                  !houveAlteracao || !validacaoAtendimento.valido || salvando
                }
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-alocc-navy text-white hover:bg-alocc-navy-light disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition"
              >
                <Save className="h-4 w-4" />
                {salvando ? 'Salvando...' : 'Salvar Atendimento'}
              </button>
            </div>
          </form>

          {/* 3. Ajuste Manual de Prioridade (Override) & Histórico Imutável */}
          <section className="rounded-xl border border-slate-200 p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-alocc-navy" />
                Ajuste Manual de Prioridade &amp; Auditoria
              </h3>
              <span className="text-[11px] text-slate-500">
                Score automático: <strong>{demanda.score_automatico}</strong>
              </span>
            </div>

            {concluida ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 flex items-center gap-2">
                <Lock className="h-4 w-4 text-slate-500 shrink-0" />
                Ajuste manual bloqueado para demandas concluídas (garantia no
                front-end e no trigger do PostgreSQL).
              </div>
            ) : (
              <form onSubmit={handleAplicarOverride} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-7 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label
                        htmlFor="override_score"
                        className="font-semibold text-slate-700"
                      >
                        Nova prioridade (0–100) *
                      </label>
                      <span className="text-[11px] text-slate-500">
                        Delta vs. auto:{' '}
                        <strong
                          className={
                            deltaPreview > 0
                              ? 'text-violet-700'
                              : deltaPreview < 0
                                ? 'text-sky-700'
                                : 'text-slate-700'
                          }
                        >
                          {deltaPreview >= 0
                            ? `+${deltaPreview}`
                            : deltaPreview}
                        </strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={
                          validacaoManual.scoreNumerico ?? demanda.score_efetivo
                        }
                        onChange={(e) => {
                          setScoreManual(e.target.value);
                          setOverrideOk(null);
                          setErroOverride(null);
                        }}
                        aria-label="Controle deslizante de nova prioridade"
                        className="flex-1 accent-alocc-navy cursor-pointer"
                      />
                      <input
                        id="override_score"
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={scoreManual}
                        onChange={(e) => {
                          setScoreManual(e.target.value);
                          setOverrideOk(null);
                          setErroOverride(null);
                        }}
                        className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-semibold text-slate-900 text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-5">
                    <label
                      htmlFor="override_alterado_por"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Alterado por *
                    </label>
                    <input
                      id="override_alterado_por"
                      type="text"
                      list="responsaveis-juridico-lista"
                      value={alteradoPor}
                      onChange={(e) => {
                        setAlteradoPor(e.target.value);
                        setOverrideOk(null);
                        setErroOverride(null);
                      }}
                      placeholder="Ex.: Dra. Camila Torres"
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
                    />
                  </div>
                </div>

                <p className="text-[11px] text-slate-500">
                  Autoria declarada (sem login/SSO nesta versão MVP); o{' '}
                  <code>score_anterior</code> é derivado automaticamente no
                  PostgreSQL para impedir adulteração do histórico.
                </p>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="override_justificativa"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Justificativa objetiva *
                    </label>
                    <span className="text-[11px] text-slate-500">
                      {justificativa.trim().length}/10 mín.
                    </span>
                  </div>
                  <textarea
                    id="override_justificativa"
                    rows={2}
                    value={justificativa}
                    onChange={(e) => {
                      setJustificativa(e.target.value);
                      setOverrideOk(null);
                      setErroOverride(null);
                    }}
                    placeholder="Explique o motivo jurídico ou de negócio para alterar ou reverter a prioridade (mín. 10 caracteres)..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
                  />
                </div>

                {erroOverride && (
                  <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{erroOverride}</span>
                  </div>
                )}

                {overrideOk && (
                  <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{overrideOk}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {demanda.tem_override_manual && (
                    <button
                      type="button"
                      onClick={() => void handleReverterAutomatico()}
                      disabled={!validacaoReverter.valido || salvandoOverride}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-violet-300 bg-violet-50 text-violet-900 hover:bg-violet-100 disabled:opacity-50 disabled:cursor-not-allowed transition"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reverter para Automático ({demanda.score_automatico})
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={!validacaoManual.valido || salvandoOverride}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-alocc-navy text-white hover:bg-alocc-navy-light disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    {salvandoOverride
                      ? 'Registrando...'
                      : 'Aplicar Ajuste Manual'}
                  </button>
                </div>
              </form>
            )}

            {/* Histórico imutável de ajustes de prioridade */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5 text-slate-500" />
                  Histórico Imutável de Prioridade (
                  {historicoPrioridade.length})
                </p>
                <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                  <Lock className="h-3 w-3" />
                  Append-only
                </span>
              </div>

              {carregandoHistoricoPrioridade &&
              historicoPrioridade.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Carregando histórico de ajustes...
                </p>
              ) : erroHistoricoPrioridade ? (
                <p className="text-xs text-rose-700">{erroHistoricoPrioridade}</p>
              ) : historicoPrioridade.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Nenhum ajuste manual registrado — esta demanda segue 100% no
                  cálculo automático.
                </p>
              ) : (
                <ul className="space-y-2">
                  {historicoPrioridade.map((item) => {
                    const ehReversao = item.acao === 'reverter_automatico';
                    return (
                      <li
                        key={item.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-semibold px-2 py-0.5 rounded-full border ${
                                ehReversao
                                  ? 'bg-sky-50 text-sky-800 border-sky-200'
                                  : 'bg-violet-50 text-violet-800 border-violet-200'
                              }`}
                            >
                              {ehReversao
                                ? `${item.score_anterior ?? '?'} → Automático`
                                : `${item.score_anterior ?? '?'} → ${
                                    item.score_novo ?? '?'
                                  }`}
                            </span>
                            <span className="font-medium text-slate-800">
                              {item.alterado_por}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-500">
                            {formatarDataHoraBR(item.criado_em)}
                          </span>
                        </div>
                        <p className="text-slate-700">{item.justificativa}</p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          {/* 4. Linha do Tempo do Atendimento (historico_status) */}
          <section className="rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <History className="h-4 w-4 text-alocc-navy" />
                Linha do Tempo do Atendimento
              </h3>
              <span className="text-[11px] text-slate-500">
                Gerada no servidor
              </span>
            </div>

            <TimelineStatus
              historico={historicoStatus}
              carregando={carregandoHistoricoStatus}
              erro={erroHistoricoStatus}
            />
          </section>

          {/* 5. Documento Anexo (Bucket Privado / Signed URL) */}
          <section className="rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <FileText className="h-4 w-4 text-alocc-navy" />
                Documento Anexado
              </h3>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <Lock className="h-3 w-3" />
                Bucket privado
              </span>
            </div>

            {demanda.anexo_path ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 rounded-lg border border-slate-200 p-3">
                <span className="text-sm font-medium text-slate-800 truncate">
                  {demanda.anexo_nome ?? 'Documento anexado'}
                </span>
                <button
                  type="button"
                  onClick={() => void handleAbrirAnexo()}
                  disabled={abrindoAnexo}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-alocc-navy hover:bg-slate-100 disabled:opacity-50 shrink-0 transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  {abrindoAnexo
                    ? 'Gerando link...'
                    : 'Abrir / Baixar (Signed URL)'}
                </button>
              </div>
            ) : demanda.anexo_nome ? (
              <div className="bg-slate-50 rounded-lg border border-slate-200 p-3 space-y-1">
                <p className="text-sm font-medium text-slate-800">
                  {demanda.anexo_nome}
                </p>
                <p className="text-xs text-slate-500">
                  Anexo ilustrativo do seed inicial. Envie uma nova demanda no
                  Modo Solicitante com arquivo real para testar o download via
                  Signed URL temporária.
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Nenhum documento anexado nesta solicitação.
              </p>
            )}

            {erroAnexo && (
              <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{erroAnexo}</span>
              </div>
            )}
          </section>

          {/* 6. Contexto e Metadados */}
          <section className="rounded-xl border border-slate-200 p-4 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Resumo e Dados do Solicitante
            </h3>

            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {demanda.descricao}
            </p>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
              <div>
                <dt className="text-slate-500">Solicitante</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {demanda.solicitante_nome} ({demanda.solicitante_email})
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Área / Empresa</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {demanda.area_solicitante} · {demanda.empresa_grupo}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Tipo de Demanda</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {demanda.tipo_demanda_nome}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Valor Financeiro</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {formatarMoedaBRL(demanda.valor_financeiro)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Criado em</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {formatarDataHoraBR(demanda.criado_em)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Última atualização</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {formatarDataHoraBR(demanda.atualizado_em)}
                </dd>
              </div>
              {demanda.concluido_em && (
                <div className="sm:col-span-2">
                  <dt className="text-slate-500">Concluído em</dt>
                  <dd className="font-medium text-emerald-700 mt-0.5">
                    {formatarDataHoraBR(demanda.concluido_em)}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          {/* 7. Campos Específicos e Checklist */}
          <section className="rounded-xl border border-slate-200 p-4 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Informações Específicas e Checklist Pré-Envio
            </h3>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {tipoConfig.camposEspecificos.map((campo) => (
                <div
                  key={campo.chave}
                  className={
                    campo.tipo === 'textarea' ? 'sm:col-span-2' : undefined
                  }
                >
                  <dt className="text-slate-500">{campo.label}</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {demanda.dados_especificos?.[campo.chave] || '—'}
                  </dd>
                </div>
              ))}
              {camposExtras.map(([chave, valor]) => (
                <div key={chave}>
                  <dt className="text-slate-500">{chave}</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">{valor}</dd>
                </div>
              ))}
            </dl>

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Checklist validado no envio
              </p>
              <ul className="space-y-1.5">
                {tipoConfig.checklist.map((item) => {
                  const confirmado =
                    demanda.checklist_confirmado?.[item.chave] === true;
                  return (
                    <li
                      key={item.chave}
                      className="flex items-start gap-2 text-xs text-slate-700"
                    >
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 mt-0.5 ${
                          confirmado ? 'text-emerald-600' : 'text-slate-300'
                        }`}
                      />
                      <span>{item.texto}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}
