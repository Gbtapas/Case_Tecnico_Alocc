# Central de Demandas do Jurídico — Alocc Gestão Patrimonial

Protótipo funcional desenvolvido para o case técnico da **Alocc Gestão Patrimonial (Grupo Alocc TNA)** com o objetivo de eliminar três dores operacionais do atendimento jurídico interno:

1. **Demandas incompletas** enviadas por e-mail/WhatsApp/Teams → bloqueio de envio incompleto na entrada + validação no servidor.
2. **Falta de critério objetivo ("tudo é urgente")** → score transparente de `0–100` calculado no PostgreSQL + trava regulatória automática + ajuste manual auditável.
3. **Falta de visibilidade de status** → consulta de pedidos com linha do tempo automática, responsável e indicação clara de pendências quando devolvido ao solicitante.

---

## 1. Visão de Produto: Triagem de Pronto-Socorro

Ninguém entra na frente porque gritou mais alto; entra na frente quem tem maior gravidade e menor janela de intervenção.

```text
    QUEM PEDE                    O SISTEMA                     QUEM ATENDE
 +----------------+      +-------------------------+      +-------------------+
 | Escolhe o tipo |      | PORTAO 1 · COMPLETUDE   |      | FILA ORDENADA     |
 | Preenche       |----->| Só entra completo       |----->| Trava regulatória |
 | Anexa + check  |      | (trigger no PostgreSQL) |      | + Score (0–100)   |
 +----------------+      +-------------------------+      +-------------------+
         ^                           |                              |
         |                           v                              v
 +----------------+      +-------------------------+      +-------------------+
 | "Meus Pedidos" |<-----| STATUS + TIMELINE       |<-----| Assume, conclui   |
 | Protocolo /    |      | (historico_status +     |      | ou devolve dizendo|
 | E-mail         |      |  historico_prioridade)  |      | O QUE FALTA       |
 +----------------+      +-------------------------+      +-------------------+
```

### Regra de Priorização (`vw_fila_juridico`)

A ordenação da fila segue:
`na_fila DESC` → **`trava_compliance DESC`** → `score_efetivo DESC` → `data_limite ASC` → `criado_em ASC`.

| Fator | Peso Máx. | Regra (fuso `America/Sao_Paulo`) |
| :--- | :---: | :--- |
| **Prazo oficial** | **40 pts** | Vencido (`40`), Vence hoje (`35`), 1–2 dias (`28`), 3–7 dias (`20`), 8–15 dias (`10`), >15 dias (`4`) |
| **Valor financeiro** | **30 pts** | `>= R$ 1M` (`30`), `R$ 250k–1M` (`22`), `R$ 50k–250k` (`15`), `R$ 10k–50k` (`10`), `até R$ 10k` (`5`), sem valor (`0`) |
| **Risco do tipo** | **20 pts** | Regulatório/Compliance (`20`), Contrato Cliente (`15`), Contrato Fornecedor (`10`), Dúvida/Parecer (`5`) |
| **Tempo na fila** | **10 pts** | `>= 10d` (`10`), `>= 5d` (`7`), `>= 2d` (`4`), `>= 1d` (`2`) |
| **Trava Regulatória** | **Topo** | Demanda de risco `Alto` com prazo vencido e ainda aberta sobe automaticamente para o topo |

---

## 2. Arquitetura: Thin Client + Smart Database

- **Front-end (Vercel):** React 19 + TypeScript estrito + Tailwind CSS v4 + Vite.
  - Componentes separados por perfil (`solicitante/` e `juridico/`) e regras puras testadas fora da UI em `src/utils/`.
  - Sincronização ao vivo via **Supabase Realtime** (`demandas`, `historico_prioridade`, `historico_status`).
- **Camada de Dados e Regras (Supabase PostgreSQL + Storage):**
  - `tipos_demanda`: catálogo com pesos de risco, `campos_obrigatorios` e `checklist_itens`.
  - `demandas`: regras de integridade, valores em `NUMERIC(15,2)`, `pendencia_descricao` obrigatória em `aguardando_solicitante`, e trigger `fn_completude_servidor()` derivando `checklist_completo = TRUE` no servidor.
  - `historico_prioridade`: tabela *append-only* (trigger bloqueia `UPDATE`/`DELETE`) com `score_anterior` derivado no servidor pelo trigger `fn_historico_prioridade_preparar()`.
  - `historico_status`: tabela *append-only* alimentada exclusivamente pelo trigger `SECURITY DEFINER` `fn_registrar_historico_status()`.
  - `vw_fila_juridico`: `VIEW` (`WITH (security_invoker = true)`) que consolida score, explicação textual e último override ativo.
  - **Storage privado (`anexos-demandas`):** `public = false`, limite de 10 MB, whitelist de MIME types (PDF, DOC, DOCX, PNG, JPG), path UUID sanitizado e leitura exclusiva por **Signed URL** temporária.

### Quando extrair um Backend dedicado (Node.js) e Autenticação Real

Para um MVP de 3 dias, o padrão **Thin Client + Smart Database** evita duplicar validação e acelera a entrega sem abrir mão de integridade no servidor. Os 5 gatilhos que justificariam introduzir um serviço Node.js seriam:

1. Efeitos colaterais externos (envio de e-mail, alertas no Microsoft Teams / WhatsApp).
2. Transações distribuídas ou orquestração de anexos entre múltiplos serviços.
3. Novos canais de ingestão (webhooks de e-mail ou formulários externos com idempotência).
4. Rate limiting avançado / proteção contra abuso além do RLS.
5. Integrações corporativas (SharePoint, ERP, DocuSign/Clicksign, OCR de minutas).

Para **autenticação corporativa**, o caminho natural no próprio ecossistema Supabase é **Supabase Auth + Microsoft Entra ID**, fazendo as policies de RLS lerem `auth.jwt()` (sem necessidade de servidor próprio para login/SSO).

---

## 3. Segurança, Imutabilidade e Premissas de MVP

- **Imutável ≠ Autêntico (decisão transparente de MVP):** Sem login/SSO, `alterado_por` nos ajustes manuais é **declarado** na tela (exibido explicitamente como *"declarado — sem login no MVP"*). Em contrapartida, o log é **imutável** no PostgreSQL e `score_anterior` é sempre **derivado no servidor**, impedindo adulteração de "de quanto para quanto".
- **Sem confiança no cliente:** o cliente nunca envia `checklist_completo`; o banco valida `campos_obrigatorios` e `checklist_confirmado` antes do `INSERT`/`UPDATE`.
- **Proteção contra exclusão e escrita indevida:** `anon` não possui `DELETE` em nenhuma tabela e não possui `INSERT` direto em `historico_status`.
- **Testes como `ROLE anon`:** o arquivo [supabase/02_tests.sql](supabase/02_tests.sql) executa `SET LOCAL ROLE anon` para validar de fato RLS, `GRANT`s, triggers, bloqueio de bypass e derivação de `score_anterior` (52 asserções automatizadas).

### Premissas e Non-Goals do MVP
- Seletor `Modo Solicitante` | `Modo Jurídico` substitui SSO corporativo nesta versão de demonstração.
- Sem notificações ativas por Teams/e-mail nem assinatura digital externa no MVP.
- **Métricas instrumentadas a partir da Semana 1 em produção:**
  - % de demandas devolvidas por falta de informação (`aguardando_solicitante`);
  - tempo até a primeira ação do Jurídico (`aguardando_triagem` → `em_analise`);
  - idade média dos itens abertos na fila;
  - **overrides manuais por semana** (termômetro de calibração da regra de score).

---

## 4. Como Executar Localmente e Publicar

### Passo 1 — Banco de Dados (Supabase)
1. No **SQL Editor** do seu projeto Supabase, execute integralmente [supabase/01_schema_view_seed.sql](supabase/01_schema_view_seed.sql) (cria tabelas, funções, triggers, `VIEW`, RLS, bucket privado e seed com 7 demandas).
2. Em seguida, execute [supabase/02_tests.sql](supabase/02_tests.sql) e confirme a mensagem:
   `TODOS OS 52 TESTES DE FRONTEIRA, RLS (anon), INTEGRIDADE E AUDITORIA PASSARAM!`

### Passo 2 — Variáveis de Ambiente e Front-end
1. Copie `.env.example` para `.env.local` e preencha apenas as variáveis públicas do cliente:
   ```env
   VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-chave-publishable-ou-anon
   ```
   *(A senha do banco / `service_role` nunca deve ir para o front-end nem para o Git.)*
2. Instale e rode os testes, servidor local e build de produção:
   ```bash
   npm install
   npm run test
   npm run dev
   npm run build
   ```

### Passo 3 — Deploy na Vercel
1. Conecte o repositório na **Vercel** definindo **Root Directory** como `alocc-juridico-fila` (caso o repositório contenha a pasta raiz).
2. Configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` nas Environment Variables do projeto.
3. Framework preset: **Vite** (`npm run build`, saída em `dist`).
