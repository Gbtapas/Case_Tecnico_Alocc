-- =============================================================================
-- Fila de Demandas do Jurídico — Alocc Gestão Patrimonial
-- Schema, validação no servidor, funções IMMUTABLE, VIEW com trava de
-- compliance, auditoria imutável, bucket privado e Seed inicial
-- PostgreSQL 15+ (Supabase) | Fuso de negócio: America/Sao_Paulo
-- =============================================================================

-- 0. Reset limpo para reexecução em desenvolvimento
DROP VIEW IF EXISTS public.vw_fila_juridico;
DROP TABLE IF EXISTS public.historico_status CASCADE;
DROP TABLE IF EXISTS public.historico_prioridade CASCADE;
DROP TABLE IF EXISTS public.demandas CASCADE;
DROP TABLE IF EXISTS public.tipos_demanda CASCADE;
DROP SEQUENCE IF EXISTS public.seq_protocolo_demanda;
DROP FUNCTION IF EXISTS public.fn_completude_servidor() CASCADE;
DROP FUNCTION IF EXISTS public.fn_historico_imutavel() CASCADE;
DROP FUNCTION IF EXISTS public.fn_historico_prioridade_preparar() CASCADE;
DROP FUNCTION IF EXISTS public.fn_registrar_historico_status() CASCADE;
DROP FUNCTION IF EXISTS public.fn_demandas_atualizado_em() CASCADE;
DROP FUNCTION IF EXISTS public.fn_pontos_prazo(INTEGER);
DROP FUNCTION IF EXISTS public.fn_pontos_valor(NUMERIC);
DROP FUNCTION IF EXISTS public.fn_pontos_fila(INTEGER);

-- 1. Sequence de protocolo legível (ex.: JUR-2026-0001)
CREATE SEQUENCE public.seq_protocolo_demanda START WITH 1 INCREMENT BY 1;

-- 2. Catálogo dos 4 tipos de demanda, pesos de risco e contrato obrigatório
CREATE TABLE public.tipos_demanda (
    codigo TEXT PRIMARY KEY,
    nome_exibicao TEXT NOT NULL,
    nivel_risco TEXT NOT NULL CHECK (nivel_risco IN ('Alto', 'Médio-Alto', 'Médio', 'Baixo')),
    peso_risco INTEGER NOT NULL CHECK (peso_risco BETWEEN 0 AND 20),
    descricao TEXT NOT NULL,
    campos_obrigatorios TEXT[] NOT NULL DEFAULT '{}',
    checklist_itens TEXT[] NOT NULL DEFAULT '{}'
);

INSERT INTO public.tipos_demanda (
    codigo, nome_exibicao, nivel_risco, peso_risco, descricao,
    campos_obrigatorios, checklist_itens
)
VALUES
    (
        'regulatorio_compliance',
        'Demanda Regulatória / Compliance',
        'Alto',
        20,
        'Ofícios (CVM, Bacen, ANBIMA), PLD/FTP, LGPD e exigências normativas.',
        ARRAY['orgao_regulador', 'numero_oficio_ou_referencia', 'impacto_regulatorio'],
        ARRAY['oficio_integral_anexado', 'compliance_ciente', 'prazo_confirmado_orgao']
    ),
    (
        'contrato_cliente',
        'Contrato com Cliente',
        'Médio-Alto',
        15,
        'Mandatos de gestão patrimonial, family office e aditivos com clientes.',
        ARRAY['nome_cliente', 'tipo_servico', 'condicoes_comerciais', 'assessor_responsavel'],
        ARRAY['condicoes_comerciais_aprovadas', 'kyc_suitability_validado', 'documento_versao_final']
    ),
    (
        'contrato_fornecedor',
        'Revisão de Contrato com Fornecedor',
        'Médio',
        10,
        'Minutas, NDAs, renovações de software e prestadores do grupo.',
        ARRAY['razao_social', 'cnpj', 'objeto_contrato', 'vigencia'],
        ARRAY['gestor_area_aprovou', 'verificou_contrato_anterior', 'minuta_versao_final']
    ),
    (
        'duvida_parecer',
        'Dúvida / Parecer Jurídico',
        'Baixo',
        5,
        'Consultas pontuais, interpretações contratuais, RH ou análise preliminar.',
        ARRAY['tema_juridico', 'pergunta_objetiva', 'contexto_decisao'],
        ARRAY['gestor_ciente_duvida', 'contexto_completo_informado', 'sem_prazo_judicial_oculto']
    );

-- 3. Tabela principal de demandas (sem campo de urgência livre para o solicitante)
CREATE TABLE public.demandas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    protocolo TEXT NOT NULL UNIQUE DEFAULT (
        'JUR-' || TO_CHAR(NOW() AT TIME ZONE 'America/Sao_Paulo', 'YYYY')
        || '-' || LPAD(nextval('public.seq_protocolo_demanda')::TEXT, 4, '0')
    ),
    tipo_demanda TEXT NOT NULL REFERENCES public.tipos_demanda (codigo),
    titulo TEXT NOT NULL CHECK (LENGTH(TRIM(titulo)) >= 5),
    descricao TEXT NOT NULL CHECK (LENGTH(TRIM(descricao)) >= 10),

    solicitante_nome TEXT NOT NULL CHECK (LENGTH(TRIM(solicitante_nome)) >= 2),
    solicitante_email TEXT NOT NULL CHECK (solicitante_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
    area_solicitante TEXT NOT NULL CHECK (
        area_solicitante IN ('Comercial', 'Operações', 'Financeiro', 'RH', 'Compliance', 'Diretoria', 'Tecnologia')
    ),
    empresa_grupo TEXT NOT NULL DEFAULT 'Alocc Gestão Patrimonial',

    data_limite DATE NOT NULL,
    valor_financeiro NUMERIC(15, 2) CHECK (valor_financeiro IS NULL OR valor_financeiro >= 0),

    status TEXT NOT NULL DEFAULT 'aguardando_triagem' CHECK (
        status IN ('aguardando_triagem', 'em_analise', 'aguardando_solicitante', 'concluida')
    ),
    responsavel_juridico TEXT,
    pendencia_descricao TEXT,

    anexo_nome TEXT,
    anexo_path TEXT,
    dados_especificos JSONB NOT NULL DEFAULT '{}'::jsonb,
    checklist_confirmado JSONB NOT NULL DEFAULT '{}'::jsonb,
    -- Derivado no servidor por fn_completude_servidor(); jamais confiado ao cliente
    checklist_completo BOOLEAN NOT NULL DEFAULT FALSE CHECK (checklist_completo = TRUE),

    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    concluido_em TIMESTAMPTZ,

    CONSTRAINT chk_valor_contratos CHECK (
        tipo_demanda NOT IN ('contrato_fornecedor', 'contrato_cliente')
        OR (valor_financeiro IS NOT NULL AND valor_financeiro > 0)
    ),
    CONSTRAINT chk_anexo_obrigatorio CHECK (
        tipo_demanda = 'duvida_parecer'
        OR COALESCE(LENGTH(TRIM(anexo_nome)), 0) > 0
    ),
    CONSTRAINT chk_pendencia_aguardando_solicitante CHECK (
        status <> 'aguardando_solicitante'
        OR COALESCE(LENGTH(TRIM(pendencia_descricao)), 0) >= 10
    )
);

-- 4. Log append-only de ajustes manuais de prioridade
CREATE TABLE public.historico_prioridade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ordem BIGINT GENERATED ALWAYS AS IDENTITY,
    demanda_id UUID NOT NULL REFERENCES public.demandas (id) ON DELETE RESTRICT,
    acao TEXT NOT NULL DEFAULT 'ajuste_manual' CHECK (acao IN ('ajuste_manual', 'reverter_automatico')),
    score_anterior INTEGER CHECK (score_anterior IS NULL OR score_anterior BETWEEN 0 AND 100),
    score_novo INTEGER CHECK (score_novo IS NULL OR score_novo BETWEEN 0 AND 100),
    alterado_por TEXT NOT NULL CHECK (LENGTH(TRIM(alterado_por)) >= 2),
    justificativa TEXT NOT NULL CHECK (LENGTH(TRIM(justificativa)) >= 10),
    criado_em TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT chk_acao_score CHECK (
        (acao = 'ajuste_manual' AND score_novo IS NOT NULL)
        OR (acao = 'reverter_automatico' AND score_novo IS NULL)
    )
);

CREATE INDEX idx_demandas_status_prazo ON public.demandas (status, data_limite);
CREATE INDEX idx_historico_demanda_data ON public.historico_prioridade (demanda_id, criado_em DESC, ordem DESC);

-- 4.1. Log append-only de histórico de status (populado automaticamente via trigger)
CREATE TABLE public.historico_status (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ordem BIGINT GENERATED ALWAYS AS IDENTITY,
    demanda_id UUID NOT NULL REFERENCES public.demandas (id) ON DELETE RESTRICT,
    status_anterior TEXT CHECK (
        status_anterior IS NULL
        OR status_anterior IN ('aguardando_triagem', 'em_analise', 'aguardando_solicitante', 'concluida')
    ),
    status_novo TEXT NOT NULL CHECK (
        status_novo IN ('aguardando_triagem', 'em_analise', 'aguardando_solicitante', 'concluida')
    ),
    responsavel_juridico TEXT,
    observacao TEXT,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX idx_historico_status_demanda_data ON public.historico_status (demanda_id, criado_em DESC, ordem DESC);

-- 5. Triggers de integridade no servidor (completude, datas e auditoria imutável)
CREATE OR REPLACE FUNCTION public.fn_completude_servidor()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    t public.tipos_demanda%ROWTYPE;
    k TEXT;
BEGIN
    SELECT * INTO t FROM public.tipos_demanda WHERE codigo = NEW.tipo_demanda;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Tipo de demanda inválido: %', NEW.tipo_demanda USING ERRCODE = '23514';
    END IF;

    FOREACH k IN ARRAY t.campos_obrigatorios LOOP
        IF COALESCE(BTRIM(NEW.dados_especificos ->> k), '') = '' THEN
            RAISE EXCEPTION 'Campo obrigatório ausente: %', k USING ERRCODE = '23514';
        END IF;
    END LOOP;

    FOREACH k IN ARRAY t.checklist_itens LOOP
        IF ((NEW.checklist_confirmado -> k) = 'true'::jsonb) IS NOT TRUE THEN
            RAISE EXCEPTION 'Checklist não confirmado: %', k USING ERRCODE = '23514';
        END IF;
    END LOOP;

    IF NEW.status = 'aguardando_solicitante' THEN
        NEW.pendencia_descricao := NULLIF(BTRIM(NEW.pendencia_descricao), '');
    ELSE
        NEW.pendencia_descricao := NULL;
    END IF;

    NEW.checklist_completo := TRUE;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_demandas_completude
    BEFORE INSERT OR UPDATE ON public.demandas
    FOR EACH ROW EXECUTE FUNCTION public.fn_completude_servidor();

CREATE OR REPLACE FUNCTION public.fn_demandas_atualizado_em()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.atualizado_em := NOW();
    IF NEW.status = 'concluida' AND OLD.status <> 'concluida' THEN
        NEW.concluido_em := COALESCE(NEW.concluido_em, NOW());
    ELSIF NEW.status <> 'concluida' AND OLD.status = 'concluida' THEN
        NEW.concluido_em := NULL;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_demandas_atualizado_em
    BEFORE UPDATE ON public.demandas
    FOR EACH ROW EXECUTE FUNCTION public.fn_demandas_atualizado_em();

CREATE OR REPLACE FUNCTION public.fn_historico_imutavel()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Registros de % são imutáveis para auditoria.', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER trg_historico_imutavel
    BEFORE UPDATE OR DELETE ON public.historico_prioridade
    FOR EACH ROW EXECUTE FUNCTION public.fn_historico_imutavel();

CREATE TRIGGER trg_historico_status_imutavel
    BEFORE UPDATE OR DELETE ON public.historico_status
    FOR EACH ROW EXECUTE FUNCTION public.fn_historico_imutavel();

CREATE OR REPLACE FUNCTION public.fn_registrar_historico_status()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_obs TEXT;
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO public.historico_status (
            demanda_id, status_anterior, status_novo, responsavel_juridico, observacao, criado_em
        ) VALUES (
            NEW.id,
            NULL,
            NEW.status,
            NEW.responsavel_juridico,
            CASE
                WHEN NEW.status = 'aguardando_solicitante' THEN NEW.pendencia_descricao
                ELSE 'Demanda registrada e validada no portal.'
            END,
            NEW.criado_em
        );
    ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.status IS DISTINCT FROM OLD.status
            OR NEW.responsavel_juridico IS DISTINCT FROM OLD.responsavel_juridico
            OR NEW.pendencia_descricao IS DISTINCT FROM OLD.pendencia_descricao THEN
            IF NEW.status = 'aguardando_solicitante' THEN
                v_obs := NEW.pendencia_descricao;
            ELSIF NEW.status = 'concluida' AND OLD.status <> 'concluida' THEN
                v_obs := 'Demanda marcada como concluída pelo Jurídico.';
            ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
                v_obs := NULL;
            ELSE
                v_obs := 'Responsável jurídico atualizado.';
            END IF;

            INSERT INTO public.historico_status (
                demanda_id, status_anterior, status_novo, responsavel_juridico, observacao, criado_em
            ) VALUES (
                NEW.id,
                OLD.status,
                NEW.status,
                NEW.responsavel_juridico,
                v_obs,
                clock_timestamp()
            );
        END IF;
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_demandas_historico_status
    AFTER INSERT OR UPDATE ON public.demandas
    FOR EACH ROW EXECUTE FUNCTION public.fn_registrar_historico_status();

CREATE OR REPLACE FUNCTION public.fn_historico_prioridade_preparar()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    v_demanda RECORD;
BEGIN
    SELECT status, score_efetivo, tem_override_manual
      INTO v_demanda
      FROM public.vw_fila_juridico
     WHERE id = NEW.demanda_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Demanda não encontrada: %', NEW.demanda_id USING ERRCODE = '23503';
    END IF;

    IF v_demanda.status = 'concluida' THEN
        RAISE EXCEPTION 'Não é permitido ajustar prioridade de demanda concluída.' USING ERRCODE = '23514';
    END IF;

    IF NEW.acao = 'reverter_automatico' AND NOT v_demanda.tem_override_manual THEN
        RAISE EXCEPTION 'Esta demanda já está usando a priorização automática.' USING ERRCODE = '23514';
    END IF;

    -- Deriva score_anterior no servidor para impedir falsificação pelo cliente
    NEW.score_anterior := v_demanda.score_efetivo;
    NEW.alterado_por := BTRIM(NEW.alterado_por);
    NEW.justificativa := BTRIM(NEW.justificativa);
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_historico_prioridade_preparar
    BEFORE INSERT ON public.historico_prioridade
    FOR EACH ROW EXECUTE FUNCTION public.fn_historico_prioridade_preparar();

-- 6. Funções IMMUTABLE da regra de pontuação (testáveis em supabase/02_tests.sql)
CREATE OR REPLACE FUNCTION public.fn_pontos_prazo(dias_ate_prazo INTEGER)
RETURNS INTEGER LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE
        WHEN dias_ate_prazo IS NULL THEN 0
        WHEN dias_ate_prazo < 0 THEN 40
        WHEN dias_ate_prazo = 0 THEN 35
        WHEN dias_ate_prazo BETWEEN 1 AND 2 THEN 28
        WHEN dias_ate_prazo BETWEEN 3 AND 7 THEN 20
        WHEN dias_ate_prazo BETWEEN 8 AND 15 THEN 10
        ELSE 4
    END;
$$;

CREATE OR REPLACE FUNCTION public.fn_pontos_valor(valor NUMERIC)
RETURNS INTEGER LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE
        WHEN valor IS NULL OR valor <= 0 THEN 0
        WHEN valor >= 1000000.00 THEN 30
        WHEN valor >=  250000.00 THEN 22
        WHEN valor >=   50000.00 THEN 15
        WHEN valor >=   10000.00 THEN 10
        ELSE 5
    END;
$$;

CREATE OR REPLACE FUNCTION public.fn_pontos_fila(dias_na_fila INTEGER)
RETURNS INTEGER LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE
        WHEN dias_na_fila IS NULL OR dias_na_fila <= 0 THEN 0
        WHEN dias_na_fila >= 10 THEN 10
        WHEN dias_na_fila >= 5 THEN 7
        WHEN dias_na_fila >= 2 THEN 4
        ELSE 2
    END;
$$;

-- 7. VIEW da fila ordenada (Score 0..100 + trava de compliance regulatória)
CREATE OR REPLACE VIEW public.vw_fila_juridico
WITH (security_invoker = true) AS
WITH base AS (
    SELECT
        d.*,
        t.nome_exibicao AS tipo_demanda_nome,
        t.nivel_risco,
        t.peso_risco,
        TO_CHAR(d.data_limite, 'DD/MM/YYYY') AS data_limite_br,
        (d.data_limite - (NOW() AT TIME ZONE 'America/Sao_Paulo')::DATE) AS dias_ate_prazo,
        GREATEST(
            0,
            (COALESCE(d.concluido_em, NOW()) AT TIME ZONE 'America/Sao_Paulo')::DATE
            - (d.criado_em AT TIME ZONE 'America/Sao_Paulo')::DATE
        ) AS dias_na_fila,
        (d.status <> 'concluida') AS na_fila
    FROM public.demandas d
    JOIN public.tipos_demanda t ON t.codigo = d.tipo_demanda
),
pontuacao AS (
    SELECT
        b.*,
        -- Faixa temporal pura (status concluída fica separado em na_fila)
        CASE
            WHEN b.dias_ate_prazo < 0 THEN 'VENCIDO'
            WHEN b.dias_ate_prazo = 0 THEN 'VENCE HOJE'
            WHEN b.dias_ate_prazo BETWEEN 1 AND 7 THEN 'ESTA SEMANA'
            ELSE 'NO PRAZO'
        END AS faixa_prazo,
        (b.nivel_risco = 'Alto' AND b.dias_ate_prazo < 0 AND b.na_fila) AS trava_compliance,
        public.fn_pontos_prazo(b.dias_ate_prazo) AS pontos_prazo,
        public.fn_pontos_valor(b.valor_financeiro) AS pontos_valor,
        CASE
            WHEN b.valor_financeiro IS NULL OR b.valor_financeiro <= 0 THEN NULL
            WHEN b.valor_financeiro >= 1000000.00 THEN 'Valor >= R$ 1M'
            WHEN b.valor_financeiro >= 250000.00 THEN 'Valor R$ 250k–1M'
            WHEN b.valor_financeiro >= 50000.00 THEN 'Valor R$ 50k–250k'
            WHEN b.valor_financeiro >= 10000.00 THEN 'Valor R$ 10k–50k'
            ELSE 'Valor até R$ 10k'
        END AS label_faixa_valor,
        b.peso_risco AS pontos_risco,
        public.fn_pontos_fila(b.dias_na_fila) AS pontos_fila
    FROM base b
),
consolidado AS (
    SELECT
        p.*,
        LEAST(100, p.pontos_prazo + p.pontos_valor + p.pontos_risco + p.pontos_fila) AS score_automatico,
        COALESCE(ov.acao = 'ajuste_manual' AND ov.score_novo IS NOT NULL, FALSE) AS tem_override_manual,
        ov.score_novo AS override_score,
        ov.alterado_por AS override_por,
        ov.justificativa AS override_justificativa,
        ov.criado_em AS override_em,
        COALESCE(hist.total_ajustes, 0) AS total_ajustes_prioridade
    FROM pontuacao p
    LEFT JOIN LATERAL (
        SELECT h.acao, h.score_novo, h.alterado_por, h.justificativa, h.criado_em
        FROM public.historico_prioridade h
        WHERE h.demanda_id = p.id
        ORDER BY h.criado_em DESC, h.ordem DESC
        LIMIT 1
    ) ov ON TRUE
    LEFT JOIN LATERAL (
        SELECT COUNT(*)::INTEGER AS total_ajustes
        FROM public.historico_prioridade h
        WHERE h.demanda_id = p.id
    ) hist ON TRUE
),
explicado AS (
    SELECT
        c.*,
        CASE WHEN c.tem_override_manual THEN c.override_score ELSE c.score_automatico END AS score_efetivo,
        (
            CASE
                WHEN c.dias_ate_prazo < 0 THEN 'Vencida há ' || ABS(c.dias_ate_prazo) || 'd (' || c.data_limite_br || ', +' || c.pontos_prazo || ')'
                WHEN c.dias_ate_prazo = 0 THEN 'Vence hoje (' || c.data_limite_br || ', +' || c.pontos_prazo || ')'
                ELSE 'Prazo ' || c.data_limite_br || ' em ' || c.dias_ate_prazo || 'd (+' || c.pontos_prazo || ')'
            END
            || COALESCE(' · ' || c.label_faixa_valor || ' (+' || c.pontos_valor || ')', '')
            || ' · Risco ' || c.nivel_risco || ' (+' || c.pontos_risco || ')'
            || CASE WHEN c.pontos_fila > 0 THEN ' · ' || c.dias_na_fila || 'd na fila (+' || c.pontos_fila || ')' ELSE '' END
        ) AS explicacao_automatica
    FROM consolidado c
)
SELECT
    e.id, e.protocolo, e.tipo_demanda, e.tipo_demanda_nome, e.nivel_risco,
    e.titulo, e.descricao, e.solicitante_nome, e.solicitante_email,
    e.area_solicitante, e.empresa_grupo,
    e.data_limite, e.data_limite_br, e.dias_ate_prazo, e.dias_na_fila,
    e.faixa_prazo, e.na_fila, e.trava_compliance,
    e.valor_financeiro, e.status, e.responsavel_juridico, e.pendencia_descricao,
    e.anexo_nome, e.anexo_path, e.dados_especificos, e.checklist_confirmado,
    e.criado_em, e.atualizado_em, e.concluido_em,
    e.pontos_prazo, e.pontos_valor, e.pontos_risco, e.pontos_fila,
    e.score_automatico, e.score_efetivo,
    CASE
        WHEN e.score_efetivo >= 70 THEN 'CRITICA'
        WHEN e.score_efetivo >= 50 THEN 'ALTA'
        WHEN e.score_efetivo >= 30 THEN 'MEDIA'
        ELSE 'BAIXA'
    END AS nivel_prioridade,
    e.tem_override_manual, e.override_por, e.override_justificativa, e.override_em,
    e.total_ajustes_prioridade, e.explicacao_automatica,
    CASE
        WHEN e.trava_compliance THEN 'TRAVA REGULATÓRIA (prazo vencido) · ' || e.explicacao_automatica
        WHEN e.tem_override_manual THEN 'Ajuste manual por ' || e.override_por || ': ' || e.override_justificativa
        ELSE e.explicacao_automatica
    END AS motivo_prioridade
FROM explicado e
ORDER BY
    e.na_fila DESC,
    e.trava_compliance DESC,
    e.score_efetivo DESC,
    e.data_limite ASC,
    e.criado_em ASC;

-- 8. RLS e permissões mínimas para MVP sem SSO (DELETE bloqueado em demandas)
ALTER TABLE public.tipos_demanda ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demandas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historico_prioridade ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historico_status ENABLE ROW LEVEL SECURITY;

CREATE POLICY "mvp_tipos_select" ON public.tipos_demanda FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "mvp_demandas_select" ON public.demandas FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "mvp_demandas_insert" ON public.demandas FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "mvp_demandas_update" ON public.demandas FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "mvp_historico_select" ON public.historico_prioridade FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "mvp_historico_insert" ON public.historico_prioridade FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "mvp_historico_status_select" ON public.historico_status FOR SELECT TO anon, authenticated USING (true);

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.tipos_demanda, public.vw_fila_juridico, public.historico_status TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.demandas TO anon, authenticated;
GRANT SELECT, INSERT ON public.historico_prioridade TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 9. Storage Bucket PRIVADO para documentos sensíveis (acesso apenas via Signed URL)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'anexos-demandas',
    'anexos-demandas',
    false,
    10485760,
    ARRAY[
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'image/png',
        'image/jpeg'
    ]
)
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "mvp_storage_anexos_select" ON storage.objects;
DROP POLICY IF EXISTS "mvp_storage_anexos_insert" ON storage.objects;

CREATE POLICY "mvp_storage_anexos_select"
    ON storage.objects FOR SELECT TO anon, authenticated
    USING (bucket_id = 'anexos-demandas');

CREATE POLICY "mvp_storage_anexos_insert"
    ON storage.objects FOR INSERT TO anon, authenticated
    WITH CHECK (bucket_id = 'anexos-demandas');

-- 9.1. Publicação Realtime para atualização ao vivo da fila e acompanhamento
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        ALTER PUBLICATION supabase_realtime
            ADD TABLE public.demandas, public.historico_prioridade, public.historico_status;
    END IF;
END $$;

-- 10. Seed: 7 demandas realistas da Alocc cobrindo todas as faixas de preço e prazos
DO $$
DECLARE
    v_hoje DATE := (NOW() AT TIME ZONE 'America/Sao_Paulo')::DATE;
    v_monteiro_id UUID;
    v_bloomberg_id UUID;
    v_vasconcelos_id UUID;
BEGIN
    -- 1) VENCIDO (-2d) | Regulatório (trava_compliance = TRUE -> 1º da fila)
    INSERT INTO public.demandas (
        tipo_demanda, titulo, descricao, solicitante_nome, solicitante_email,
        area_solicitante, empresa_grupo, data_limite, valor_financeiro,
        status, anexo_nome, dados_especificos, checklist_confirmado, criado_em
    ) VALUES (
        'regulatorio_compliance',
        'Resposta a Ofício CVM/SIN — Atualização Cadastral e PLD/FTP',
        'Esclarecimentos formais à CVM sobre revisão cadastral de investidores profissionais e monitoramento PLD/FTP trimestral.',
        'Marina Albuquerque', 'marina.albuquerque@alocc.com.br', 'Compliance', 'Alocc Gestão Patrimonial',
        v_hoje - 2, NULL, 'aguardando_triagem', 'Oficio_CVM_SIN_412_2026.pdf',
        '{"orgao_regulador":"CVM (SIN)","numero_oficio_ou_referencia":"Ofício 412/2026","impacto_regulatorio":"Risco de multa cominatória diária"}'::jsonb,
        '{"oficio_integral_anexado":true,"compliance_ciente":true,"prazo_confirmado_orgao":true}'::jsonb,
        NOW() - INTERVAL '6 days'
    );

    -- 2) VENCE HOJE (0d -> 35) | Faixa >= R$ 1M (R$ 1,5M -> 30) | Cliente (15) | 3d fila (4) => 84
    INSERT INTO public.demandas (
        tipo_demanda, titulo, descricao, solicitante_nome, solicitante_email,
        area_solicitante, empresa_grupo, data_limite, valor_financeiro,
        status, anexo_nome, dados_especificos, checklist_confirmado, criado_em
    ) VALUES (
        'contrato_cliente',
        'Contrato de Gestão Patrimonial — Família Monteiro',
        'Estruturação de contrato de gestão discricionária e consolidação patrimonial com assinatura prevista para hoje.',
        'Lucas Andrade', 'lucas.andrade@alocc.com.br', 'Comercial', 'Alocc Gestão Patrimonial',
        v_hoje, 1500000.00, 'aguardando_triagem', 'Minuta_Mandato_Familia_Monteiro.pdf',
        '{"nome_cliente":"Grupo Familiar Monteiro","tipo_servico":"Gestão Patrimonial Multi Family Office","condicoes_comerciais":"0,45% a.a. + performance","assessor_responsavel":"Lucas Andrade (CFP)"}'::jsonb,
        '{"condicoes_comerciais_aprovadas":true,"kyc_suitability_validado":true,"documento_versao_final":true}'::jsonb,
        NOW() - INTERVAL '3 days'
    )
    RETURNING id INTO v_monteiro_id;

    UPDATE public.demandas
       SET status = 'em_analise',
           responsavel_juridico = 'Dr. Rafael Mendes'
     WHERE id = v_monteiro_id;

    -- 3) ESTA SEMANA (+2d -> 28) | Faixa 250k–1M (R$ 420k -> 22) | Fornecedor (10) | 5d fila (7) => auto 67, override 92
    INSERT INTO public.demandas (
        tipo_demanda, titulo, descricao, solicitante_nome, solicitante_email,
        area_solicitante, empresa_grupo, data_limite, valor_financeiro,
        status, anexo_nome, dados_especificos, checklist_confirmado, criado_em
    ) VALUES (
        'contrato_fornecedor',
        'Renovação Anual Bloomberg Terminal & Market Data Feed',
        'Revisão da cláusula de renovação automática e reajuste cambial das licenças usadas pela mesa de alocação.',
        'Fernanda Costa', 'fernanda.costa@alocc.com.br', 'Operações', 'Alocc TNA Investimentos',
        v_hoje + 2, 420000.00, 'aguardando_triagem', 'Bloomberg_Renewal_2026.pdf',
        '{"razao_social":"Bloomberg L.P. Brasil","cnpj":"04.889.123/0001-45","objeto_contrato":"Terminais Bloomberg e market data","vigencia":"24 meses"}'::jsonb,
        '{"gestor_area_aprovou":true,"verificou_contrato_anterior":true,"minuta_versao_final":true}'::jsonb,
        NOW() - INTERVAL '5 days'
    )
    RETURNING id INTO v_bloomberg_id;

    UPDATE public.demandas
       SET status = 'em_analise',
           responsavel_juridico = 'Dra. Camila Torres'
     WHERE id = v_bloomberg_id;

    INSERT INTO public.historico_prioridade (demanda_id, acao, score_novo, alterado_por, justificativa, criado_em)
    VALUES (
        v_bloomberg_id, 'ajuste_manual', 92, 'Dra. Camila Torres (Head Jurídico)',
        'Janela de opt-out vence em 48h com multa automática de 20% caso a notificação formal não seja protocolada hoje.',
        NOW() - INTERVAL '6 hours'
    );

    -- 4) ESTA SEMANA (+5d -> 20) | Faixa 50k–250k (R$ 85k -> 15) | Fornecedor (10) | 2d fila (4) => 49
    INSERT INTO public.demandas (
        tipo_demanda, titulo, descricao, solicitante_nome, solicitante_email,
        area_solicitante, empresa_grupo, data_limite, valor_financeiro,
        status, anexo_nome, dados_especificos, checklist_confirmado, criado_em
    ) VALUES (
        'contrato_fornecedor',
        'NDA e Contrato de Pentest Anual — Portal do Cliente',
        'Validação de cláusulas de sigilo, LGPD e responsabilidade civil antes da janela de testes de intrusão.',
        'César Nogueira', 'cesar.nogueira@alocc.com.br', 'Tecnologia', 'Grupo Alocc TNA',
        v_hoje + 5, 85000.00, 'aguardando_triagem', 'Minuta_NDA_Pentest_Vanguard.pdf',
        '{"razao_social":"Vanguard Cyber Defense S.A.","cnpj":"32.451.908/0001-19","objeto_contrato":"NDA e Pentest Black/Gray Box","vigencia":"12 meses"}'::jsonb,
        '{"gestor_area_aprovou":true,"verificou_contrato_anterior":true,"minuta_versao_final":true}'::jsonb,
        NOW() - INTERVAL '2 days'
    );

    -- 5) NO PRAZO (+12d -> 10) | Faixa 10k–50k (R$ 32k -> 10) | Cliente (15) | 1d fila (2) => 37
    INSERT INTO public.demandas (
        tipo_demanda, titulo, descricao, solicitante_nome, solicitante_email,
        area_solicitante, empresa_grupo, data_limite, valor_financeiro,
        status, anexo_nome, dados_especificos, checklist_confirmado, criado_em
    ) VALUES (
        'contrato_cliente',
        'Aditivo de Governança Familiar — Família Vasconcelos',
        'Inclusão de nova conta offshore na consolidação patrimonial e ajuste de alçadas entre herdeiros.',
        'Beatriz Rezende', 'beatriz.rezende@alocc.com.br', 'Comercial', 'Alocc Planejamento Patrimonial',
        v_hoje + 12, 32000.00, 'aguardando_triagem', 'Aditivo_Governanca_Vasconcelos.pdf',
        '{"nome_cliente":"Família Vasconcelos","tipo_servico":"Planejamento Sucessório & Offshore","condicoes_comerciais":"Fee adicional de R$ 32.000,00","assessor_responsavel":"Beatriz Rezende (CFP)"}'::jsonb,
        '{"condicoes_comerciais_aprovadas":true,"kyc_suitability_validado":true,"documento_versao_final":true}'::jsonb,
        NOW() - INTERVAL '1 day'
    )
    RETURNING id INTO v_vasconcelos_id;

    UPDATE public.demandas
       SET status = 'em_analise',
           responsavel_juridico = 'Dr. Rafael Mendes'
     WHERE id = v_vasconcelos_id;

    UPDATE public.demandas
       SET status = 'aguardando_solicitante',
           pendencia_descricao = 'Falta anexar o comprovante de residência atualizado no exterior e a procuração consularizada do herdeiro residente em Portugal para concluir o aditivo.'
     WHERE id = v_vasconcelos_id;

    -- 6) NO PRAZO (+18d -> 4) | Faixa 0–10k (R$ 7,5k -> 5) | Dúvida (5) | 8d fila (7) => 21
    INSERT INTO public.demandas (
        tipo_demanda, titulo, descricao, solicitante_nome, solicitante_email,
        area_solicitante, empresa_grupo, data_limite, valor_financeiro,
        status, dados_especificos, checklist_confirmado, criado_em
    ) VALUES (
        'duvida_parecer',
        'Parecer sobre IOF e Taxa Cartorial em Remessa Pontual',
        'Consulta financeira sobre retenção tributária e custos cartoriais em remessa administrativa para estrutura de Trust.',
        'Henrique Paiva', 'henrique.paiva@alocc.com.br', 'Financeiro', 'Alocc Gestão Patrimonial',
        v_hoje + 18, 7500.00, 'aguardando_triagem',
        '{"tema_juridico":"Tributação Internacional / Lei 14.754","pergunta_objetiva":"Há retenção de IOF/IRRF na remessa administrativa de US$ 1.300?","contexto_decisao":"Parametrização do fechamento cambial do mês."}'::jsonb,
        '{"gestor_ciente_duvida":true,"contexto_completo_informado":true,"sem_prazo_judicial_oculto":true}'::jsonb,
        NOW() - INTERVAL '8 days'
    );

    -- 7) CONCLUÍDA (-1d) | Sem valor (0) | Dúvida (5) | 10d fila (10)
    INSERT INTO public.demandas (
        tipo_demanda, titulo, descricao, solicitante_nome, solicitante_email,
        area_solicitante, empresa_grupo, data_limite, valor_financeiro,
        status, responsavel_juridico, dados_especificos, checklist_confirmado, criado_em, concluido_em
    ) VALUES (
        'duvida_parecer',
        'Validação de Aditivo de Trabalho Híbrido e Sigilo',
        'Revisão do modelo padrão de aditivo para novos estagiários e analistas de TI com cláusula de sigilo bancário.',
        'Juliana Martins', 'juliana.martins@alocc.com.br', 'RH', 'Grupo Alocc TNA',
        v_hoje - 1, NULL, 'concluida', 'Dra. Camila Torres',
        '{"tema_juridico":"Trabalhista & LGPD","pergunta_objetiva":"A cláusula de sigilo patrimonial está aderente às normas da CVM?","contexto_decisao":"Onboarding da nova turma de tecnologia."}'::jsonb,
        '{"gestor_ciente_duvida":true,"contexto_completo_informado":true,"sem_prazo_judicial_oculto":true}'::jsonb,
        NOW() - INTERVAL '11 days', NOW() - INTERVAL '1 day'
    );
END $$;

-- 11. Atualiza cache de schema do PostgREST após alterações de colunas/tabelas
NOTIFY pgrst, 'reload schema';
