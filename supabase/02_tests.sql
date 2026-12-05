-- =============================================================================
-- Testes Automatizados de Fronteira e Integridade no PostgreSQL
-- Execute no Supabase SQL Editor após 01_schema_view_seed.sql
-- =============================================================================

DO $$
DECLARE
    r RECORD;
    v_falhou BOOLEAN;
    v_bucket_public BOOLEAN;
    v_primeiro RECORD;
    v_concluida_id UUID;
    v_aberta_sem_override_id UUID;
    v_total_fila INTEGER;
    v_teste_id UUID;
    v_score_auto INTEGER;
    v_score_ant INTEGER;
    v_score_efetivo INTEGER;
    v_tem_override BOOLEAN;
    v_pendencia TEXT;
    v_qtd_status INTEGER;
BEGIN
    -- 1. Fronteiras de Valor Financeiro (12 casos)
    FOR r IN SELECT * FROM (VALUES
        (NULL::NUMERIC, 0),
        (0::NUMERIC, 0),
        (-10::NUMERIC, 0),
        (0.01::NUMERIC, 5),
        (9999.99::NUMERIC, 5),
        (10000.00::NUMERIC, 10),
        (49999.99::NUMERIC, 10),
        (50000.00::NUMERIC, 15),
        (249999.99::NUMERIC, 15),
        (250000.00::NUMERIC, 22),
        (999999.99::NUMERIC, 22),
        (1000000.00::NUMERIC, 30)
    ) AS t(valor, esperado)
    LOOP
        ASSERT public.fn_pontos_valor(r.valor) = r.esperado,
            FORMAT('fn_pontos_valor(%s): esperado %s, obtido %s', r.valor, r.esperado, public.fn_pontos_valor(r.valor));
    END LOOP;

    -- 2. Fronteiras de Prazo em dias (10 casos)
    FOR r IN SELECT * FROM (VALUES
        (-5, 40), (-1, 40), (0, 35), (1, 28), (2, 28),
        (3, 20), (7, 20), (8, 10), (15, 10), (16, 4)
    ) AS t(dias, esperado)
    LOOP
        ASSERT public.fn_pontos_prazo(r.dias) = r.esperado,
            FORMAT('fn_pontos_prazo(%s): esperado %s, obtido %s', r.dias, r.esperado, public.fn_pontos_prazo(r.dias));
    END LOOP;

    -- 3. Fronteiras de Tempo Parado na Fila (10 casos)
    FOR r IN SELECT * FROM (VALUES
        (NULL::INTEGER, 0), (-1, 0), (0, 0), (1, 2), (2, 4),
        (4, 4), (5, 7), (9, 7), (10, 10), (30, 10)
    ) AS t(dias, esperado)
    LOOP
        ASSERT public.fn_pontos_fila(r.dias) = r.esperado,
            FORMAT('fn_pontos_fila(%s): esperado %s, obtido %s', r.dias, r.esperado, public.fn_pontos_fila(r.dias));
    END LOOP;

    -- 4. Segurança P0: bucket de anexos deve ser PRIVADO
    SELECT public INTO v_bucket_public
      FROM storage.buckets
     WHERE id = 'anexos-demandas';
    ASSERT v_bucket_public IS FALSE, 'ERRO: Bucket anexos-demandas deve ser privado (public = false)!';

    -- 5. Regra de negócio P1: prazo regulatório vencido (trava_compliance) lidera a fila
    SELECT protocolo, trava_compliance, score_efetivo
      INTO v_primeiro
      FROM public.vw_fila_juridico
     LIMIT 1;
    ASSERT v_primeiro.trava_compliance IS TRUE,
        FORMAT('ERRO: Primeiro item da fila deveria ter trava_compliance = TRUE (veio %s)', v_primeiro.protocolo);

    SELECT id INTO v_concluida_id
      FROM public.demandas
     WHERE status = 'concluida'
     LIMIT 1;
    ASSERT v_concluida_id IS NOT NULL, 'ERRO: Seed deve conter ao menos 1 demanda concluida.';

    SELECT id INTO v_aberta_sem_override_id
      FROM public.vw_fila_juridico
     WHERE status <> 'concluida' AND NOT tem_override_manual
     LIMIT 1;
    ASSERT v_aberta_sem_override_id IS NOT NULL, 'ERRO: Seed deve conter demanda aberta sem override.';

    -- =========================================================================
    -- 6. Testes REAIS de RLS, GRANTs e Triggers rodando como ROLE anon
    -- =========================================================================
    SET LOCAL ROLE anon;

    SELECT COUNT(*) INTO v_total_fila FROM public.vw_fila_juridico;
    ASSERT v_total_fila >= 7,
        FORMAT('ERRO: anon deveria enxergar >= 7 demandas na VIEW (viu %s)', v_total_fila);

    -- 6.1. Bypass: checklist_completo = TRUE sem campo obrigatório deve FALHAR como anon
    v_falhou := FALSE;
    BEGIN
        INSERT INTO public.demandas (
            tipo_demanda, titulo, descricao, solicitante_nome, solicitante_email,
            area_solicitante, data_limite, dados_especificos, checklist_confirmado, checklist_completo
        ) VALUES (
            'duvida_parecer', 'Teste bypass campo', 'Tentativa de envio sem contexto obrigatorio',
            'Teste', 'teste@alocc.com.br', 'Tecnologia', CURRENT_DATE + 5,
            '{"tema_juridico":"LGPD","pergunta_objetiva":"Pode?"}'::jsonb,
            '{"gestor_ciente_duvida":true,"contexto_completo_informado":true,"sem_prazo_judicial_oculto":true}'::jsonb,
            TRUE
        );
    EXCEPTION WHEN check_violation THEN
        v_falhou := TRUE;
    END;
    ASSERT v_falhou, 'ERRO: Banco aceitou demanda com campo obrigatório ausente via anon!';

    -- 6.2. Bypass: checklist_completo = TRUE sem item marcado deve FALHAR como anon
    v_falhou := FALSE;
    BEGIN
        INSERT INTO public.demandas (
            tipo_demanda, titulo, descricao, solicitante_nome, solicitante_email,
            area_solicitante, data_limite, dados_especificos, checklist_confirmado, checklist_completo
        ) VALUES (
            'duvida_parecer', 'Teste bypass checklist', 'Tentativa de envio com checklist incompleto',
            'Teste', 'teste@alocc.com.br', 'Tecnologia', CURRENT_DATE + 5,
            '{"tema_juridico":"LGPD","pergunta_objetiva":"Pode?","contexto_decisao":"Teste"}'::jsonb,
            '{"gestor_ciente_duvida":true}'::jsonb,
            TRUE
        );
    EXCEPTION WHEN check_violation THEN
        v_falhou := TRUE;
    END;
    ASSERT v_falhou, 'ERRO: Banco aceitou demanda com checklist incompleto via anon!';

    -- 6.3. RLS/GRANT: DELETE em demandas deve FALHAR como anon
    v_falhou := FALSE;
    BEGIN
        DELETE FROM public.demandas WHERE id = v_concluida_id;
    EXCEPTION WHEN insufficient_privilege THEN
        v_falhou := TRUE;
    END;
    ASSERT v_falhou, 'ERRO: anon conseguiu executar DELETE em demandas!';

    -- 6.4. Imutabilidade + GRANT: DELETE em historico_prioridade deve FALHAR como anon
    v_falhou := FALSE;
    BEGIN
        DELETE FROM public.historico_prioridade;
    EXCEPTION WHEN OTHERS THEN
        v_falhou := TRUE;
    END;
    ASSERT v_falhou, 'ERRO: DELETE em historico_prioridade deveria ter sido bloqueado via anon!';

    -- 6.5. GRANT: INSERT direto em historico_status deve FALHAR como anon (só via trigger SECURITY DEFINER)
    v_falhou := FALSE;
    BEGIN
        INSERT INTO public.historico_status (demanda_id, status_anterior, status_novo)
        VALUES (v_aberta_sem_override_id, 'aguardando_triagem', 'em_analise');
    EXCEPTION WHEN insufficient_privilege THEN
        v_falhou := TRUE;
    END;
    ASSERT v_falhou, 'ERRO: anon não deveria ter INSERT direto em historico_status!';

    -- 6.6. Imutabilidade + GRANT: DELETE em historico_status deve FALHAR como anon
    v_falhou := FALSE;
    BEGIN
        DELETE FROM public.historico_status;
    EXCEPTION WHEN OTHERS THEN
        v_falhou := TRUE;
    END;
    ASSERT v_falhou, 'ERRO: DELETE em historico_status deveria ter sido bloqueado via anon!';

    -- 6.7. Regra: override em demanda concluída deve FALHAR como anon
    v_falhou := FALSE;
    BEGIN
        INSERT INTO public.historico_prioridade (demanda_id, acao, score_novo, alterado_por, justificativa)
        VALUES (v_concluida_id, 'ajuste_manual', 90, 'Teste Auditor', 'Tentativa indevida em demanda já concluída.');
    EXCEPTION WHEN check_violation THEN
        v_falhou := TRUE;
    END;
    ASSERT v_falhou, 'ERRO: Banco permitiu override em demanda concluída!';

    -- 6.8. Regra: reverter para automático sem override ativo deve FALHAR como anon
    v_falhou := FALSE;
    BEGIN
        INSERT INTO public.historico_prioridade (demanda_id, acao, score_novo, alterado_por, justificativa)
        VALUES (v_aberta_sem_override_id, 'reverter_automatico', NULL, 'Teste Auditor', 'Tentativa de reverter demanda que já é automática.');
    EXCEPTION WHEN check_violation THEN
        v_falhou := TRUE;
    END;
    ASSERT v_falhou, 'ERRO: Banco permitiu reverter demanda sem override ativo!';

    -- 6.9. Ciclo completo como anon (subtransação revertida ao final para manter o seed limpo)
    BEGIN
        INSERT INTO public.demandas (
            tipo_demanda, titulo, descricao, solicitante_nome, solicitante_email,
            area_solicitante, data_limite, dados_especificos, checklist_confirmado
        ) VALUES (
            'duvida_parecer', 'Teste ciclo completo anon', 'Validação de histórico automático, pendência e override.',
            'Teste Anon', 'anon@alocc.com.br', 'Tecnologia', CURRENT_DATE + 5,
            '{"tema_juridico":"LGPD","pergunta_objetiva":"Podemos gravar logs?","contexto_decisao":"Teste automatizado de integridade."}'::jsonb,
            '{"gestor_ciente_duvida":true,"contexto_completo_informado":true,"sem_prazo_judicial_oculto":true}'::jsonb
        )
        RETURNING id INTO v_teste_id;

        SELECT COUNT(*) INTO v_qtd_status
          FROM public.historico_status
         WHERE demanda_id = v_teste_id;
        ASSERT v_qtd_status = 1,
            FORMAT('ERRO: Deveria existir 1 evento inicial em historico_status (veio %s)', v_qtd_status);

        -- Status aguardando_solicitante sem pendencia_descricao deve FALHAR
        v_falhou := FALSE;
        BEGIN
            UPDATE public.demandas
               SET status = 'aguardando_solicitante',
                   pendencia_descricao = NULL
             WHERE id = v_teste_id;
        EXCEPTION WHEN check_violation THEN
            v_falhou := TRUE;
        END;
        ASSERT v_falhou, 'ERRO: Banco aceitou aguardando_solicitante sem pendencia_descricao!';

        -- Status aguardando_solicitante com pendencia_descricao válida deve PASSAR e gerar histórico
        UPDATE public.demandas
           SET status = 'aguardando_solicitante',
               responsavel_juridico = 'Dra. Camila Torres',
               pendencia_descricao = 'Favor anexar o parecer anterior da auditoria externa.'
         WHERE id = v_teste_id;

        SELECT COUNT(*) INTO v_qtd_status
          FROM public.historico_status
         WHERE demanda_id = v_teste_id;
        ASSERT v_qtd_status = 2,
            FORMAT('ERRO: Deveriam existir 2 eventos em historico_status (veio %s)', v_qtd_status);

        -- Sair de aguardando_solicitante limpa pendencia_descricao automaticamente
        UPDATE public.demandas
           SET status = 'em_analise'
         WHERE id = v_teste_id;

        SELECT pendencia_descricao INTO v_pendencia
          FROM public.demandas
         WHERE id = v_teste_id;
        ASSERT v_pendencia IS NULL, 'ERRO: pendencia_descricao deveria ser limpa ao sair de aguardando_solicitante!';

        SELECT COUNT(*) INTO v_qtd_status
          FROM public.historico_status
         WHERE demanda_id = v_teste_id;
        ASSERT v_qtd_status = 3,
            FORMAT('ERRO: Deveriam existir 3 eventos em historico_status (veio %s)', v_qtd_status);

        -- Override enviando score_anterior forjado (99): servidor deve sobrescrever com score_automatico real
        SELECT score_automatico INTO v_score_auto
          FROM public.vw_fila_juridico
         WHERE id = v_teste_id;

        INSERT INTO public.historico_prioridade (
            demanda_id, acao, score_anterior, score_novo, alterado_por, justificativa
        ) VALUES (
            v_teste_id, 'ajuste_manual', 99, 88, 'Dra. Camila Torres',
            'Priorização temporária para validar derivação de score_anterior no servidor.'
        )
        RETURNING score_anterior INTO v_score_ant;

        ASSERT v_score_ant = v_score_auto,
            FORMAT('ERRO: Servidor deveria derivar score_anterior=%s, mas gravou %s', v_score_auto, v_score_ant);

        SELECT score_efetivo, tem_override_manual
          INTO v_score_efetivo, v_tem_override
          FROM public.vw_fila_juridico
         WHERE id = v_teste_id;
        ASSERT v_score_efetivo = 88 AND v_tem_override IS TRUE,
            'ERRO: VIEW não refletiu o override manual (score 88)!';

        -- Reverter para automático deve gravar score_anterior = 88 e desligar override
        INSERT INTO public.historico_prioridade (
            demanda_id, acao, score_novo, alterado_por, justificativa
        ) VALUES (
            v_teste_id, 'reverter_automatico', NULL, 'Dra. Camila Torres',
            'Retorno ao cálculo objetivo automático após validação.'
        )
        RETURNING score_anterior INTO v_score_ant;

        ASSERT v_score_ant = 88,
            FORMAT('ERRO: Reversão deveria registrar score_anterior=88, gravou %s', v_score_ant);

        SELECT score_efetivo, tem_override_manual
          INTO v_score_efetivo, v_tem_override
          FROM public.vw_fila_juridico
         WHERE id = v_teste_id;
        ASSERT v_score_efetivo = v_score_auto AND v_tem_override IS FALSE,
            'ERRO: VIEW não reverteu para o score automático!';

        RAISE EXCEPTION 'ROLLBACK_TESTE_OK' USING ERRCODE = 'P0001';
    EXCEPTION
        WHEN SQLSTATE 'P0001' THEN
            NULL;
    END;

    RESET ROLE;

    RAISE NOTICE 'TODOS OS 52 TESTES DE FRONTEIRA, RLS (anon), INTEGRIDADE E AUDITORIA PASSARAM!';
END $$;
