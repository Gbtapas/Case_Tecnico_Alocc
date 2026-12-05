import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckSquare,
  FileText,
  Info,
  Lock,
  Paperclip,
  Send,
  ShieldAlert,
  Square,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  AREAS_SOLICITANTES,
  EMPRESAS_GRUPO,
  TIPOS_DEMANDA_CONFIG,
} from '../../config/tiposDemandaConfig';
import { criarDemanda } from '../../services/demandasService';
import type {
  AreaSolicitante,
  DemandaCriada,
  EstadoFormularioDemanda,
  TipoDemanda,
  TipoDemandaCodigo,
} from '../../types/demanda';
import { formatarMoedaBRL, hojeBrasiliaISO } from '../../utils/formatters';
import {
  formatarTamanhoArquivo,
  gerarCaminhoAnexo,
  isDataPassada,
  validarArquivoAnexo,
  validarFormularioDemanda,
} from '../../utils/validators';

interface FormularioDemandaProps {
  tipos: TipoDemanda[];
  onCriada: (demanda: DemandaCriada) => void;
}

const ORDEM_TIPOS: TipoDemandaCodigo[] = [
  'regulatorio_compliance',
  'contrato_cliente',
  'contrato_fornecedor',
  'duvida_parecer',
];

const BADGE_RISCO: Record<string, string> = {
  Alto: 'bg-rose-100 text-rose-800 border-rose-200',
  'Médio-Alto': 'bg-amber-100 text-amber-900 border-amber-200',
  Médio: 'bg-sky-100 text-sky-800 border-sky-200',
  Baixo: 'bg-slate-100 text-slate-700 border-slate-200',
};

function criarEstadoInicial(tipo: TipoDemandaCodigo): EstadoFormularioDemanda {
  return {
    tipo_demanda: tipo,
    titulo: '',
    descricao: '',
    solicitante_nome: '',
    solicitante_email: '',
    area_solicitante: '',
    empresa_grupo: EMPRESAS_GRUPO[0],
    data_limite: '',
    valor_texto: '',
    dados_especificos: {},
    checklist_confirmado: {},
    arquivo: null,
  };
}

export function FormularioDemanda({ tipos, onCriada }: FormularioDemandaProps) {
  const [estado, setEstado] = useState<EstadoFormularioDemanda>(() =>
    criarEstadoInicial('contrato_cliente')
  );
  const [erroArquivo, setErroArquivo] = useState<string | null>(null);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const inputArquivoRef = useRef<HTMLInputElement | null>(null);
  const caminhoReservadoRef = useRef<{
    tipo: TipoDemandaCodigo;
    arquivo: File;
    path: string;
  } | null>(null);
  const uploadCacheRef = useRef<{
    tipo: TipoDemandaCodigo;
    arquivo: File;
    nome: string;
    path: string;
  } | null>(null);

  const hojeBr = useMemo(() => hojeBrasiliaISO(), []);
  const dataPassada = useMemo(
    () => isDataPassada(estado.data_limite, hojeBr),
    [estado.data_limite, hojeBr]
  );

  const mapaTiposBanco = useMemo(() => {
    const mapa = new Map<TipoDemandaCodigo, TipoDemanda>();
    for (const item of tipos) {
      mapa.set(item.codigo, item);
    }
    return mapa;
  }, [tipos]);

  const configAtual = TIPOS_DEMANDA_CONFIG[estado.tipo_demanda];
  const validacao = useMemo(() => validarFormularioDemanda(estado), [estado]);

  const totalChecklist = configAtual.checklist.length;
  const checklistMarcados = configAtual.checklist.filter(
    (item) => estado.checklist_confirmado[item.chave] === true
  ).length;

  function selecionarTipo(novoTipo: TipoDemandaCodigo) {
    if (novoTipo === estado.tipo_demanda) return;
    setErroEnvio(null);
    caminhoReservadoRef.current = null;
    uploadCacheRef.current = null;
    setEstado((prev) => ({
      ...prev,
      tipo_demanda: novoTipo,
      dados_especificos: {},
      checklist_confirmado: {},
    }));
  }

  function atualizarCampoEspecifico(chave: string, valor: string) {
    setEstado((prev) => ({
      ...prev,
      dados_especificos: {
        ...prev.dados_especificos,
        [chave]: valor,
      },
    }));
  }

  function alternarChecklist(chave: string) {
    setEstado((prev) => ({
      ...prev,
      checklist_confirmado: {
        ...prev.checklist_confirmado,
        [chave]: !prev.checklist_confirmado[chave],
      },
    }));
  }

  function handleSelecionarArquivo(file: File | null) {
    setErroEnvio(null);
    caminhoReservadoRef.current = null;
    uploadCacheRef.current = null;
    if (!file) {
      setErroArquivo(null);
      setEstado((prev) => ({ ...prev, arquivo: null }));
      return;
    }

    const res = validarArquivoAnexo(file);
    if (!res.valido) {
      setErroArquivo(res.erro);
      setEstado((prev) => ({ ...prev, arquivo: null }));
      if (inputArquivoRef.current) {
        inputArquivoRef.current.value = '';
      }
      return;
    }

    setErroArquivo(null);
    setEstado((prev) => ({ ...prev, arquivo: file }));
  }

  function removerArquivo() {
    setErroArquivo(null);
    caminhoReservadoRef.current = null;
    uploadCacheRef.current = null;
    setEstado((prev) => ({ ...prev, arquivo: null }));
    if (inputArquivoRef.current) {
      inputArquivoRef.current.value = '';
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!validacao.valido || enviando || !estado.area_solicitante) return;

    setEnviando(true);
    setErroEnvio(null);

    let anexoJaEnviado: { nome: string; path: string } | null = null;
    let caminhoAnexoReservado: string | null = null;

    if (estado.arquivo) {
      if (
        uploadCacheRef.current &&
        uploadCacheRef.current.arquivo === estado.arquivo &&
        uploadCacheRef.current.tipo === estado.tipo_demanda
      ) {
        anexoJaEnviado = {
          nome: uploadCacheRef.current.nome,
          path: uploadCacheRef.current.path,
        };
      } else {
        if (
          !caminhoReservadoRef.current ||
          caminhoReservadoRef.current.arquivo !== estado.arquivo ||
          caminhoReservadoRef.current.tipo !== estado.tipo_demanda
        ) {
          caminhoReservadoRef.current = {
            tipo: estado.tipo_demanda,
            arquivo: estado.arquivo,
            path: gerarCaminhoAnexo(estado.tipo_demanda, estado.arquivo.name),
          };
        }
        caminhoAnexoReservado = caminhoReservadoRef.current.path;
      }
    }

    try {
      const criada = await criarDemanda({
        tipo_demanda: estado.tipo_demanda,
        titulo: estado.titulo,
        descricao: estado.descricao,
        solicitante_nome: estado.solicitante_nome,
        solicitante_email: estado.solicitante_email,
        area_solicitante: estado.area_solicitante,
        empresa_grupo: estado.empresa_grupo,
        data_limite: estado.data_limite,
        valor_financeiro: validacao.valorNumerico,
        dados_especificos: estado.dados_especificos,
        checklist_confirmado: estado.checklist_confirmado,
        arquivo: estado.arquivo,
        anexoJaEnviado,
        caminhoAnexoReservado,
        onAnexoEnviado: (anexo) => {
          if (estado.arquivo) {
            uploadCacheRef.current = {
              tipo: estado.tipo_demanda,
              arquivo: estado.arquivo,
              nome: anexo.nome,
              path: anexo.path,
            };
          }
        },
      });
      caminhoReservadoRef.current = null;
      uploadCacheRef.current = null;
      onCriada(criada);
    } catch (err) {
      setErroEnvio(
        err instanceof Error
          ? err.message
          : 'Não foi possível enviar a demanda. Tente novamente.'
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Aviso de priorização objetiva */}
      <div className="bg-alocc-gold-soft/70 border border-alocc-gold/40 rounded-xl p-4 flex items-start gap-3">
        <Info className="h-5 w-5 text-alocc-navy shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-slate-700 space-y-0.5">
          <p className="font-semibold text-alocc-navy">
            Priorização objetiva sem campo manual de &ldquo;urgência&rdquo;
          </p>
          <p>
            A ordem de atendimento pelo Jurídico é calculada automaticamente por
            prazo oficial, valor financeiro envolvido, risco regulatório do tipo
            e tempo em fila. Preencha todos os requisitos para evitar retrabalho.
          </p>
        </div>
      </div>

      {/* 1. Seleção do Tipo de Demanda */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-alocc-gold">
            Passo 1 de 5
          </span>
          <h2 className="text-base font-semibold text-slate-900">
            Selecione o tipo de demanda jurídica
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ORDEM_TIPOS.map((codigo) => {
            const cfg = TIPOS_DEMANDA_CONFIG[codigo];
            const infoBanco = mapaTiposBanco.get(codigo);
            const selecionado = estado.tipo_demanda === codigo;

            return (
              <button
                key={codigo}
                type="button"
                onClick={() => selecionarTipo(codigo)}
                className={`text-left rounded-xl border p-4 transition ${
                  selecionado
                    ? 'border-alocc-navy bg-slate-50 ring-2 ring-alocc-navy/15'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">
                    {cfg.nomeExibicao}
                  </p>
                  <span
                    className={`shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                      BADGE_RISCO[cfg.nivelRisco] ?? BADGE_RISCO.Baixo
                    }`}
                  >
                    Risco {cfg.nivelRisco}
                  </span>
                </div>

                {infoBanco?.descricao && (
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    {infoBanco.descricao}
                  </p>
                )}

                <div className="flex flex-wrap gap-2 mt-3 text-[11px] text-slate-500">
                  <span className="px-2 py-0.5 rounded bg-slate-100">
                    {cfg.anexoObrigatorio ? 'Anexo obrigatório' : 'Anexo opcional'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100">
                    {cfg.valorObrigatorio ? 'Valor obrigatório' : 'Valor opcional'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Dados Gerais da Solicitação */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-alocc-gold">
            Passo 2 de 5
          </span>
          <h2 className="text-base font-semibold text-slate-900">
            Dados da solicitação e solicitante
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label
              htmlFor="titulo"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Título objetivo da demanda *
            </label>
            <input
              id="titulo"
              type="text"
              value={estado.titulo}
              onChange={(e) =>
                setEstado((prev) => ({ ...prev, titulo: e.target.value }))
              }
              placeholder="Ex.: Contrato de Gestão Patrimonial — Família Monteiro"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="descricao"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Contexto e resumo do pedido *
            </label>
            <textarea
              id="descricao"
              rows={3}
              value={estado.descricao}
              onChange={(e) =>
                setEstado((prev) => ({ ...prev, descricao: e.target.value }))
              }
              placeholder="Descreva o que precisa ser analisado, pontos de atenção e impacto operacional..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
            />
          </div>

          <div>
            <label
              htmlFor="solicitante_nome"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Nome do solicitante *
            </label>
            <input
              id="solicitante_nome"
              type="text"
              value={estado.solicitante_nome}
              onChange={(e) =>
                setEstado((prev) => ({
                  ...prev,
                  solicitante_nome: e.target.value,
                }))
              }
              placeholder="Ex.: Lucas Andrade"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
            />
          </div>

          <div>
            <label
              htmlFor="solicitante_email"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              E-mail corporativo *
            </label>
            <input
              id="solicitante_email"
              type="email"
              value={estado.solicitante_email}
              onChange={(e) =>
                setEstado((prev) => ({
                  ...prev,
                  solicitante_email: e.target.value,
                }))
              }
              placeholder="nome@alocc.com.br"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
            />
          </div>

          <div>
            <label
              htmlFor="area_solicitante"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Área solicitante *
            </label>
            <select
              id="area_solicitante"
              value={estado.area_solicitante}
              onChange={(e) =>
                setEstado((prev) => ({
                  ...prev,
                  area_solicitante: e.target.value as AreaSolicitante | '',
                }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
            >
              <option value="">Selecione a área...</option>
              {AREAS_SOLICITANTES.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="empresa_grupo"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Empresa do grupo *
            </label>
            <select
              id="empresa_grupo"
              value={estado.empresa_grupo}
              onChange={(e) =>
                setEstado((prev) => ({
                  ...prev,
                  empresa_grupo: e.target.value,
                }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
            >
              {EMPRESAS_GRUPO.map((emp) => (
                <option key={emp} value={emp}>
                  {emp}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="data_limite"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Data-limite oficial *{' '}
              <span className="font-normal text-slate-500">
                (Hoje em Brasília: {hojeBr.split('-').reverse().join('/')})
              </span>
            </label>
            <input
              id="data_limite"
              type="date"
              value={estado.data_limite}
              onChange={(e) =>
                setEstado((prev) => ({ ...prev, data_limite: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
            />
            {dataPassada && (
              <p className="mt-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 flex items-start gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  Data anterior a hoje em Brasília. O envio segue liberado para
                  ofícios ou contratos já recebidos com prazo vencido.
                </span>
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="valor_financeiro"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Valor financeiro envolvido (R$){' '}
              {configAtual.valorObrigatorio ? '*' : '(opcional)'}
            </label>
            <input
              id="valor_financeiro"
              type="text"
              inputMode="decimal"
              value={estado.valor_texto}
              onChange={(e) =>
                setEstado((prev) => ({ ...prev, valor_texto: e.target.value }))
              }
              placeholder={
                configAtual.valorObrigatorio
                  ? 'Ex.: 250.000,00 (obrigatório > 0)'
                  : 'Ex.: 7.500,00 ou deixe vazio'
              }
              className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                estado.valor_texto && validacao.erroValor
                  ? 'border-rose-300 focus:ring-rose-200 focus:border-rose-500'
                  : 'border-slate-300 focus:ring-alocc-navy/20 focus:border-alocc-navy'
              }`}
            />
            {validacao.erroValor && estado.valor_texto.trim().length > 0 ? (
              <p className="text-xs text-rose-600 mt-1">{validacao.erroValor}</p>
            ) : validacao.valorNumerico !== null ? (
              <p className="text-xs text-emerald-700 mt-1">
                Reconhecido: {formatarMoedaBRL(validacao.valorNumerico)}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {/* 3. Campos Específicos Dinâmicos */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-alocc-gold">
            Passo 3 de 5
          </span>
          <h2 className="text-base font-semibold text-slate-900">
            Informações específicas: {configAtual.nomeExibicao}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {configAtual.camposEspecificos.map((campo) => {
            const valor = estado.dados_especificos[campo.chave] ?? '';
            const spanFull = campo.tipo === 'textarea';

            return (
              <div
                key={campo.chave}
                className={spanFull ? 'md:col-span-2' : undefined}
              >
                <label
                  htmlFor={`spec_${campo.chave}`}
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {campo.label} {campo.obrigatorio ? '*' : ''}
                </label>
                {campo.tipo === 'textarea' ? (
                  <textarea
                    id={`spec_${campo.chave}`}
                    rows={2}
                    value={valor}
                    onChange={(e) =>
                      atualizarCampoEspecifico(campo.chave, e.target.value)
                    }
                    placeholder={campo.placeholder}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
                  />
                ) : (
                  <input
                    id={`spec_${campo.chave}`}
                    type="text"
                    value={valor}
                    onChange={(e) =>
                      atualizarCampoEspecifico(campo.chave, e.target.value)
                    }
                    placeholder={campo.placeholder}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-alocc-navy/20 focus:border-alocc-navy"
                  />
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Upload de Documento para Bucket Privado */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-alocc-gold">
              Passo 4 de 5
            </span>
            <h2 className="text-base font-semibold text-slate-900">
              {configAtual.labelAnexo}{' '}
              {configAtual.anexoObrigatorio ? '*' : '(opcional)'}
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full self-start sm:self-auto">
            <Lock className="h-3.5 w-3.5 text-alocc-navy" />
            Bucket privado · link temporário
          </span>
        </div>

        <input
          ref={inputArquivoRef}
          id="anexo_demanda"
          type="file"
          accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
          onChange={(e) =>
            handleSelecionarArquivo(e.target.files?.[0] ?? null)
          }
          className="sr-only"
        />

        {estado.arquivo ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-9 w-9 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">
                  {estado.arquivo.name}
                </p>
                <p className="text-xs text-slate-600">
                  {formatarTamanhoArquivo(estado.arquivo.size)} · pronto para envio
                  seguro
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={removerArquivo}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-700 hover:bg-rose-100 transition shrink-0"
            >
              <Trash2 className="h-4 w-4" />
              Remover
            </button>
          </div>
        ) : (
          <label
            htmlFor="anexo_demanda"
            className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 hover:border-alocc-navy/60 bg-slate-50/70 hover:bg-slate-50 p-6 cursor-pointer transition text-center"
          >
            <UploadCloud className="h-7 w-7 text-alocc-navy mb-2" />
            <span className="text-sm font-medium text-slate-800">
              Clique para selecionar o documento
            </span>
            <span className="text-xs text-slate-500 mt-1">
              Formatos aceitos: PDF, DOC, DOCX, PNG ou JPG (máx. 10 MB)
            </span>
          </label>
        )}

        {erroArquivo && (
          <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{erroArquivo}</span>
          </div>
        )}
      </section>

      {/* 5. Checklist Pré-Envio Obrigatório */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-alocc-gold">
              Passo 5 de 5
            </span>
            <h2 className="text-base font-semibold text-slate-900">
              Checklist obrigatório pré-envio
            </h2>
          </div>
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
              checklistMarcados === totalChecklist
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            {checklistMarcados}/{totalChecklist} confirmados
          </span>
        </div>

        <div className="space-y-2.5">
          {configAtual.checklist.map((item) => {
            const marcado = estado.checklist_confirmado[item.chave] === true;
            return (
              <button
                key={item.chave}
                type="button"
                role="checkbox"
                aria-checked={marcado}
                onClick={() => alternarChecklist(item.chave)}
                className={`w-full text-left flex items-start gap-3 rounded-lg border p-3.5 transition ${
                  marcado
                    ? 'border-emerald-300 bg-emerald-50/50 text-slate-900'
                    : 'border-slate-200 hover:border-slate-300 bg-white text-slate-700'
                }`}
              >
                {marcado ? (
                  <CheckSquare className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <Square className="h-5 w-5 text-slate-400 shrink-0 mt-0.5" />
                )}
                <span className="text-sm leading-snug">{item.texto}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Erro de envio */}
      {erroEnvio && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start gap-3 text-rose-900">
          <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold">Não foi possível registrar a demanda</p>
            <p className="text-rose-700 mt-0.5">{erroEnvio}</p>
          </div>
        </div>
      )}

      {/* Rodapé bloqueante */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div className="text-xs text-slate-600 space-y-1">
          {validacao.valido ? (
            <p className="text-emerald-700 font-medium flex items-center gap-1.5">
              <Paperclip className="h-4 w-4" />
              Todos os requisitos preenchidos. Pronto para gerar o protocolo.
            </p>
          ) : (
            <>
              <p className="font-semibold text-slate-800">
                Preencha para liberar o envio ({validacao.pendencias.length}{' '}
                {validacao.pendencias.length === 1 ? 'pendência' : 'pendências'}
                ):
              </p>
              <p className="text-slate-500">
                {validacao.pendencias.slice(0, 4).join(' · ')}
                {validacao.pendencias.length > 4
                  ? ` · +${validacao.pendencias.length - 4} item(ns)`
                  : ''}
              </p>
            </>
          )}
        </div>

        <button
          type="submit"
          disabled={!validacao.valido || enviando}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-alocc-navy text-white hover:bg-alocc-navy-light disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition shrink-0"
        >
          <Send className="h-4 w-4" />
          {enviando ? 'Enviando ao Jurídico...' : 'Enviar Demanda ao Jurídico'}
        </button>
      </section>
    </form>
  );
}
