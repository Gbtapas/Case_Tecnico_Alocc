# Spec: Fila de Demandas do Jurídico — Alocc Gestão Patrimonial (MVP)

> **Status:** Concluído — MVP funcional (Etapas 1 a 6)  
> **Escopo atual:** Banco PostgreSQL endurecido (`historico_status`, `pendencia_descricao`, `score_anterior` no servidor, testes `ROLE anon`) + Modo Solicitante (`Nova Demanda` + `Meus Pedidos` com timeline) + Fila do Jurídico (`override` auditável, reversão, pendência e Signed URL)  
> **Objetivo da entrega:** Protótipo funcional acessível em produção (Vercel + Supabase) com foco em clareza de negócio, integridade de dados e transparência de priorização.

---

## 1. Problema, Usuários e Non-Goals

### Problema e Usuários
Na **Alocc Gestão Patrimonial (Grupo Alocc TNA)**, o time Jurídico atende todas as empresas do grupo e áreas internas (Comercial, Operações, Financeiro, RH, Compliance, Diretoria e Tecnologia), mas atualmente recebe solicitações de forma dispersa via e-mail, WhatsApp e Teams. Isso gera três dores operacionais diretas: (1) demandas chegam incompletas e exigem retrabalho para começar; (2) não há critério objetivo de priorização ("tudo vira urgente"); e (3) falta visibilidade sobre o andamento, obrigando os solicitantes a interromperem o Jurídico para perguntar em que pé está o pedido. A solução atende dois perfis: **Quem Pede (Solicitante)**, que precisa saber exatamente o que enviar e acompanhar o status do seu pedido, e **Quem Atende (Time Jurídico)**, que precisa de uma fila ordenada por prazo, impacto financeiro e risco, com justificativa transparente e ajuste manual auditável.

### Non-Goals (Fora do escopo do MVP — Próximos Passos)
- **Autenticação/SSO corporativo (Microsoft Entra ID / Google SSO):** substituído por um seletor simples no topo (`Modo Solicitante` | `Modo Jurídico`) para demonstração imediata sem barreira de login.
- **Notificações automáticas por E-mail / Microsoft Teams / WhatsApp:** mapeadas como evolução pós-MVP via Edge Functions / Webhooks.
- **Dashboard analítico histórico de SLA e BI:** fora do MVP; a fila já expõe dias parados e faixas de prazo em tempo real.
- **Workflow multi-etapas com assinatura digital externa (DocuSign/Clicksign):** fora do MVP; a confirmação de aprovação prévia do gestor é garantida pelo checklist obrigatório antes do envio.

---

## 2. Critérios de Aceite

### Lado 1 — Quem Pede (Solicitante)
- [x] Ao escolher um dos **4 tipos de demanda** (`Demanda Regulatória / Compliance`, `Contrato com Cliente`, `Revisão de Contrato com Fornecedor`, `Dúvida / Parecer Jurídico`), o formulário exibe dinamicamente os campos obrigatórios e o checklist prévio correspondentes.
- [x] O solicitante **não possui campo livre de "urgência"** — evitando o efeito "tudo é urgente".
- [x] Para os tipos que exigem documento (`Regulatório`, `Contrato Cliente`, `Contrato Fornecedor`), o solicitante realiza **upload real do arquivo** (PDF, DOC, DOCX, PNG ou JPG até 10 MB) para o bucket privado `anexos-demandas` no Supabase Storage (com path sanitizado via UUID e leitura via **Signed URL temporária**).
- [x] O botão de envio permanece bloqueado enquanto houver campo obrigatório vazio, valor financeiro inválido (obrigatório > 0 para contratos), anexo pendente ou item do checklist não confirmado; no banco, o trigger `fn_completude_servidor()` valida `campos_obrigatorios` e `checklist_itens` de `tipos_demanda` e deriva `checklist_completo = TRUE` no servidor.
- [x] Após envio válido, o sistema exibe o protocolo legível `JUR-YYYY-NNNN` e a demanda aparece na aba **Meus Pedidos** com status atualizado (`Aguardando Triagem`, `Em Análise`, `Aguardando Solicitante`, `Concluída`), caixa de destaque de pendência (`pendencia_descricao`) e linha do tempo cronológica (`historico_status`).

### Lado 2 — Quem Atende (Time Jurídico)
- [x] A fila consulta a `VIEW` `public.vw_fila_juridico`, ordenada por `na_fila DESC`, **`trava_compliance DESC`** (prazo regulatório de alto risco vencido sempre no topo), `score_efetivo DESC`, `data_limite ASC`, `criado_em ASC`.
- [x] Sem abrir cada item, o Jurídico vê a **etiqueta de prazo + data exata + dias** (`VENCIDO · 01/12/2026 (há 2d)`, `VENCE HOJE · 03/12/2026`, `ESTA SEMANA · 05/12/2026 (em 2d)`, `NO PRAZO · 15/12/2026 (em 12d)`), o score (`0–100`), o motivo da prioridade calculado no PostgreSQL e o link para abrir/baixar o documento anexado quando houver.
- [x] O Jurídico consegue realizar **ajuste manual de prioridade** (`0–100`) ou **reverter para o cálculo automático**, informando obrigatoriamente `alterado_por` (>= 2 chars) e `justificativa` (>= 10 chars), com bloqueio em demandas concluídas e `score_anterior` derivado no servidor.
- [x] Todo ajuste manual fica visível diretamente na fila (`Auto X → +Δ`) e registrado em histórico cronológico imutável (`historico_prioridade`).
- [x] O Jurídico consegue atualizar o `status`, o `responsavel_juridico` e (quando devolvido) a `pendencia_descricao`, refletindo imediatamente para o Solicitante.

### Regra de Score (0–100) e Qualidade
- [x] **Prazo (máx 40 pts)** no fuso `America/Sao_Paulo`: Vencido (`40`), Hoje (`35`), 1–2 dias (`28`), 3–7 dias (`20`), 8–15 dias (`10`), >15 dias (`4`).
- [x] **Valor Financeiro em 5 faixas (máx 30 pts)** em `NUMERIC(15,2)`: `>= R$ 1M` (`30`), `R$ 250k–1M` (`22`), `R$ 50k–250k` (`15`), `R$ 10k–50k` (`10`), `até R$ 10k` (`5`), sem valor (`0`).
- [x] **Risco do Tipo (máx 20 pts):** Regulatório (`20`), Contrato Cliente (`15`), Contrato Fornecedor (`10`), Dúvida/Parecer (`5`).
- [x] **Tempo na Fila (máx 10 pts):** `>= 10d` (`10`), `>= 5d` (`7`), `>= 2d` (`4`), `>= 1d` (`2`).
- [x] O banco inicia populado com **7 demandas realistas da Alocc** cobrindo todas as 6 faixas de valor (`NULL`, `0–10k`, `10k–50k`, `50k–250k`, `250k–1M`, `1M+`), os 4 tipos, os 4 status (incluindo 1 devolução com `pendencia_descricao`), histórico de status e 1 override manual registrado.

---

## 3. Arquitetura, Fluxo de Dados e Roadmap em Etapas

```text
+-------------------------------------------------------------------+
|  Front-end (Vercel): React + TypeScript + Tailwind CSS            |
|  - Seletor de Visão: [Modo Solicitante] | [Modo Jurídico]         |
|  - Aba 1: Nova Demanda (campos dinâmicos + checklist + upload)    |
|  - Aba 2: Meus Pedidos / Status (consulta por protocolo/e-mail)   |
|  - Aba 3: Fila do Jurídico (prazo+data + score + anexo + override)|
+--------------------+------------------------------+---------------+
                     | HTTPS (PostgREST)            | HTTPS (Storage)
                     v                              v
+---------------------------------------+  +------------------------+
|  Supabase PostgreSQL                  |  | Supabase Storage       |
|  - tipos_demanda (pesos de risco)     |  | Bucket: anexos-demandas|
|  - demandas (NUMERIC(15,2), CHECKs)   |  | (PDF/DOC/DOCX/PNG/JPG, |
|  - historico_prioridade (append-only) |  |  máx 10 MB)            |
|  - historico_status (append-only)     |  +------------------------+
|  - VIEW vw_fila_juridico (score + BR) |
+---------------------------------------+
```

| Etapa | Entrega | Estado |
| :--- | :--- | :--- |
| **Etapa 1** | Spec + SQL enxuto (`tipos_demanda`, `demandas`, `historico_prioridade`, `vw_fila_juridico`, triggers, RLS, bucket `anexos-demandas` e seed com 7 demandas) | **Concluída** |
| **Etapa 2** | Setup React + Vite + TypeScript + Tailwind + cliente Supabase + formatadores/validadores | **Concluída** |
| **Etapa 3** | Tela "Quem Pede" com campos dinâmicos, upload real no Storage, checklist bloqueante, protocolo, Realtime e urgência visual | **Concluída** |
| **Etapa 4** | Tela "Fila do Jurídico" com filtros, busca, download via Signed URL e drawer de detalhes/status | **Concluída** |
| **Etapa 5** | Ajuste manual de prioridade (override + justificativa + reversão), `pendencia_descricao`, `score_anterior` no servidor e testes RLS `anon` | **Concluída** |
| **Etapa 6** | Aba **Meus Pedidos** com linha do tempo (`historico_status`), polimento do formulário e documentação (`README.md`) | **Concluída** |

---

## 4. Segurança (Trust Boundaries, Segredos e Casos de Abuso)

### Trust Boundaries
- Como o MVP não possui login/SSO e usa a `anon` key pública no navegador, entradas vindas do cliente são tratadas como não confiáveis.
- Decisão consciente de MVP: sem login/SSO real (risco aceito e documentado). Em contrapartida, a completude da demanda não depende de flag enviada pelo cliente: o trigger `fn_completude_servidor()` valida no PostgreSQL `campos_obrigatorios` e `checklist_itens` contra o catálogo `tipos_demanda` e deriva `checklist_completo = TRUE` no servidor.

### Controles Aplicados
- **Auditoria imutável:** trigger `trg_historico_imutavel` e `trg_historico_status_imutavel` bloqueiam `UPDATE` e `DELETE` em `historico_prioridade` e `historico_status`; `historico_status` não possui `GRANT INSERT` para `anon`, sendo populado apenas pelo trigger `SECURITY DEFINER` `fn_registrar_historico_status()`.
- **Proteção contra exclusão e adulteração:** `demandas` possui RLS permitindo `SELECT`, `INSERT` e `UPDATE`, sem policy de `DELETE`; `fn_historico_prioridade_preparar()` deriva `score_anterior` no servidor e bloqueia ajustes em demandas concluídas.
- **VIEW segura e testável:** `vw_fila_juridico` declarada com `WITH (security_invoker = true)`, usando funções `IMMUTABLE` cobertas por **52 asserções** em `supabase/02_tests.sql` (incluindo bloco executado como `SET LOCAL ROLE anon`).
- **Upload restrito em bucket privado:** bucket `anexos-demandas` configurado com `public = false`, limite de **10 MB**, **whitelist de MIME types** (PDF, DOC, DOCX, PNG, JPEG) e acesso apenas por **Signed URL temporária** com path UUID.
- **Segredos:** apenas `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no front-end (`.env.local` no `.gitignore`); `service_role` nunca exposta.
