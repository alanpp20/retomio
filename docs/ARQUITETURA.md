# Arquitetura — Retomio 2.0

## Continuidade do SaaS
Monólito modular Next.js (App Router, Node runtime) + TypeScript strict + Tailwind 4/CSS tokens + PostgreSQL/Prisma. Session cookie opaco permanece com o mesmo nome interno para preservar sessões. Não há renomeação de tabelas/colunas de origem. As migrações novas acrescentam colunas opcionais/defaults e tabelas com FKs; os quatro planos são inseridos separadamente dos existentes. Há espelho das migrações para Netlify Database. Sem reset ou migração na produção nesta entrega.

- src/app: landing estática, rotas de auth e recuperação, app autenticado dinâmico, metadata/robots/sitemap/manifest. API única POST /api/commands, Zod + CSRF + sessão e tenant. Webhook Stripe separado.
- src/components: interface, design system, painel, inteligência, CRM, regras, segurança; Geist local e Lucide.
- src/lib: domínio, inteligência, provedores, auth, validação e persistência. Tenant derivado da sessão. Automação revisa dados reais e gera fila interna.
- prisma e netlify/database/migrations: evolução aditiva. scripts e tests: validação de dados legados, DB descartável, testes HTTP, E2E, cleanup.
- public/brand: logo fonte enviada, vetorização por contornos (aproximação fiel), versões contrastantes/mono, favicon, formatos PWA, OG. Nenhum gráfico ou logotipo de terceiro.

## Modelo de dados
Tenant → User, Client, Contact, Proposal, Contract, Template, Audit, Appointment, AutomationRule/Run, ProposalRevision, Attachment, ProposalModel. FKs compostas tenantId + id nas relações comerciais; atribuição de responsável validada no servidor. AuthToken → User (hash de token, expiração), TOTP criptografado AES-256-GCM, hashes de recuperação. Sessions e RateLimit permanecem. Plan inclui code/annualCents e Stripe anual.

## Definições verificáveis — src/lib/intelligence.ts
Todos os valores em centavos; cálculo de dias no fuso America/Sao_Paulo.
- **Potencial:** soma de propostas atualmente abertas, criadas no período selecionado.
- **Fechada:** soma das propostas WON fechadas no período. Não equivale a faturamento contábil.
- **Recuperada:** propostas WON no período que tiveram uma retomada registrada após estagnação (7 dias sem contato em etapas enviadas/em negociação ou retorno vencido); data de recuperação registrada no fechamento. Sem imputação histórica. Reaberturas/mudanças refletem a etapa atual.
- **MRR:** soma dos valores mensais explicitamente declarados nos contratos ACTIVE vigentes hoje, não divide valor total por duração. O painel mostra quantos contratos têm mensalidade informada.
- **Sem resposta:** propostas abertas no período com retorno vencido ou etapa não NEW sem contato por 7 dias.
- **A renovar:** contratos ACTIVE vencidos ou dentro do prazo individual de lembrete. MRR e vencimentos refletem hoje e não são limitados por criação no período.
- **Conversão:** ganhos / (ganhos + perdidos) fechados no período; sem denominador, exibe indisponível.
- **Ticket:** soma dos ganhos / número de ganhos no período; média arredondada em centavos.
- **Tempo de fechamento:** média de dias corridos entre criação e encerramento dos ganhos do período.
- **Prioridade:** 10 base + min(30, dias sem contato ×3) + etapa (25 negociação ou 15 enviada) + 25 retorno vencido + impacto financeiro (0/5/10). Limitada a 100. Não é probabilidade.
- **Clientes inativos:** 60 dias sem atividade registrada (criação do cliente, último contato em propostas ou criação de contratos).
- **Objeções:** palavras-chave explícitas em notas (preço, orçamento, prazo etc.). Não é inferência garantida.
- **Relatório semanal:** texto determinístico sobre os últimos 7 dias, sem enviar dados externamente. OpenAI opcional usa SOMENTE o texto agregado, gestor confirma cada chamada.

## Automações e limites
Gatilhos, dias, valor mínimo, horário comercial (08–18h Brasília, seg-sex), consentimento e ação REVIEW/TASK. DedupKey combina regra, alvo, evento/data, com restrição única; resolução é transacional. Cancelamento da regra cancela tarefas abertas. Fila não envia nada. Função Netlify opt-in; rotaciona empresas pelo último scan e limita 20 por execução/tempo. Limites do piloto: 25 regras, até 1.000 propostas/contratos/clientes por avaliação, até 5.000 contatos com consentimento, 1.000 candidatos por rodada. Antes de escala, paginar, mover execução para worker durável e registrar erros por ação/retentativa; nenhum disparo automático deve ser ativado antes de integração real de cada tenant.

## Pesquisa técnica e licenças
Documentação e metadados de npm upstream foram consultados, sem copiar interfaces/código proprietário.
| Solução | Upstream | Licença declarada |
|---|---|---|
| Next.js | https://github.com/vercel/next.js | MIT |
| Prisma | https://github.com/prisma/prisma | Apache-2.0 |
| Tailwind | https://github.com/tailwindlabs/tailwindcss | MIT |
| Lucide | https://github.com/lucide-icons/lucide | ISC |
| Geist | https://github.com/vercel/geist-font | OFL-1.1 |
| Papa Parse | https://github.com/mholt/PapaParse | MIT |
| read-excel-file | https://gitlab.com/catamphetamine/read-excel-file | MIT |
| pdf-lib | https://github.com/Hopding/pdf-lib | MIT |
| OTPAuth | https://github.com/hectorm/otpauth | MIT |
| Stripe SDK | https://github.com/stripe/stripe-node | MIT |
| Playwright | https://github.com/microsoft/playwright | Apache-2.0 |
| Lighthouse | https://github.com/GoogleChrome/lighthouse | Apache-2.0 |

Docs: https://nextjs.org/docs/app/guides/progressive-web-apps ; https://nextjs.org/docs/app/guides/data-security ; https://docs.netlify.com/build/functions/scheduled-functions/ ; https://docs.stripe.com/billing/subscriptions/build-subscriptions ; https://docs.stripe.com/webhooks ; https://resend.com/docs/dashboard/api-keys/permissions ; https://developers.openai.com/api/docs/quickstart ; https://developers.facebook.com/documentation/business-messaging/whatsapp/reference/whatsapp-business-phone-number/message-api ; https://www.mercadopago.com.br/developers/pt/docs/subscriptions/overview .

## Limites técnicos e escolhas
O frontend calcula métricas dos registros reais recebidos; para grandes carteiras, migrar para agregações e paginação server-side. Histórico visual carrega as últimas 100 auditorias do gestor, 300 versões e 150 execuções; exportação inclui todas versões/runs/audits e bytes dos anexos. Versões prévias à atualização não foram reconstruídas. Anexos limitados a 20 por empresa e 200 KB cada, tipos e assinatura binária básicos; para escala, armazenamento privado com varredura antimalware. Campos personalizados são texto estruturado por usuário, não designer de esquema. PDF é um layout formal reutilizável, não um editor completo. PWA é online-first/network-only, nunca cacheia dados privados, notificações locais dependem da permissão e não funcionam em background. Configuração de plano protege Intelligence/automação, não bloqueia CRM básico/exportação após a avaliação. Planos anuais começam sem desconto; preço público é referência, preços efetivos ficam no catálogo.
