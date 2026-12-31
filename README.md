# Retomio — Cada oportunidade merece uma segunda chance.

> **Projeto de portfólio / engenharia de software.** Este repositório documenta a construção de um CRM SaaS multiempresa. O objetivo da divulgação é compartilhar implementação, decisões arquiteturais e aprendizados técnicos — não oferecer serviços comerciais. Os exemplos e a demonstração usam dados sintéticos.

**Demonstração:** https://contratozero-rj.netlify.app/

**Stack:** Next.js (App Router), TypeScript, Tailwind CSS, PostgreSQL, Prisma, Netlify.

**Aviso sobre licença:** o projeto atualmente declara `UNLICENSED` em `package.json`; disponibilizar o código no GitHub não concede automaticamente permissão de reutilização ou redistribuição.

SaaS multiempresa para recuperar propostas comerciais e renovar contratos, criado como atualização do projeto anterior, mantendo Next.js App Router, TypeScript, Tailwind, PostgreSQL, Prisma e Netlify. Dados reais pertencem à empresa autenticada. A demonstração é claramente identificada e cria uma empresa temporária isolada.

## Visão geral visual

O Retomio é um CRM SaaS multiempresa para organizar oportunidades comerciais, acompanhar negociações e contratos e priorizar retomadas. As imagens abaixo são **capturas do projeto armazenadas neste repositório**; não representam necessariamente o estado atual da implantação pública.

![Prévia da página inicial do Retomio](docs/screenshots/landing-desktop.png)

### Telas da aplicação

| Painel no desktop | Painel em tema escuro |
|---|---|
| ![Painel do CRM em desktop](docs/screenshots/dashboard-desktop.png) | ![Painel do CRM em tema escuro](docs/screenshots/dashboard-dark.png) |

**Experiência mobile**

<img src="docs/screenshots/dashboard-mobile.png" alt="Painel Retomio em dispositivo móvel" width="340" />

### Principais recursos

- **Clientes e contatos:** histórico, etiquetas, consentimentos e importação CSV/XLSX.
- **Negociações:** funil Kanban, versões de propostas, modelos reutilizáveis e exportação em PDF.
- **Contratos e renovações:** acompanhamento de prazos e registro do histórico.
- **Intelligence:** priorização explicável, inatividade e rascunhos assistidos, com integração externa de IA opcional.
- **Automações supervisionadas:** regras para criar e acompanhar tarefas; sem disparo automático de mensagens.
- **Multiempresa e segurança:** isolamento de dados por organização, autenticação e controles de acesso.

> As capturas são ilustrativas. As integrações de cobrança e comunicação dependem de configuração e homologação; veja as limitações e instruções abaixo.

---

## 1. Executar no Windows

Pré-requisitos: Windows 10/11, Node.js 24 LTS, npm, Docker Desktop com WSL2 e PowerShell. Extraia este ZIP em uma pasta normal. Abra o PowerShell nessa pasta.

```powershell
Copy-Item .env.example .env
notepad .env
```

Preencha ADMIN_EMAIL e ADMIN_PASSWORD (mínimo 12 caracteres) para criar o primeiro administrador local. O exemplo DATABASE_URL corresponde ao compose.yaml existente. Para trocar a senha local, use POSTGRES_PASSWORD e a mesma senha (codificada para URL quando necessário) em DATABASE_URL. Nunca versione .env. Para uma instalação já existente, conserve seu arquivo de ambiente e volume do banco.

```powershell
npm ci
npm run db:generate
docker compose up -d --wait
npm run db:migrate
npm run db:seed
npm run dev -- --hostname 127.0.0.1
```

Abra http://localhost:3000. Clique em **Explorar demonstração** para testar com dados fictícios, **Experimentar gratuitamente** para cadastrar sua empresa ou **Entrar** com a conta administrativa configurada. O seed não redefine a senha existente.

Alternativa: execute `powershell -ExecutionPolicy Bypass -File Start-Windows.ps1` neste diretório. Para parar, Ctrl+C e `docker compose stop`. Nunca execute down -v ou migrate reset em uma base comercial. Para produção local: `npm run build` e `npm run start -- --hostname 127.0.0.1`.

## 2. Como utilizar

| Área | Fluxo |
|---|---|
| Landing | Calculadora interativa, comparação de planos, exemplos de segmentos e formulário real de solicitação de demo. |
| Painel | Filtros de período, responsável, segmento e cliente. Prioridades com contato e renovação. |
| CRM | Clientes, contatos, etiquetas, campos adicionais em texto, consentimento, histórico, anexos limitados a PDF/JPEG/PNG. |
| Negociações | Kanban por arraste ou seletor acessível; lista, modelos de proposta reutilizáveis, PDF e versões a partir desta atualização. |
| Contratos | Agenda e renovação preservando histórico; valor mensal declarado e prazo de lembrete. |
| Intelligence | Pontuação explicável, inatividade, objeções por palavras-chave, rascunho de follow-up, resumo semanal. IA externa opcional somente com consentimento e config. |
| Automações | Editor de regra por gatilho/condição/ação; avaliar regras, aprovar, concluir ou cancelar tarefa. Não dispara mensagens. |
| Segurança | Configurações: senha, verificação de e-mail, TOTP, códigos de recuperação, sessões, exportação e exclusão. |
| Cobrança | Catálogo, seleção sem cobrança, configuração de preços mensal/anual, Stripe Checkout/Portal quando configurados, histórico de faturas Stripe. |
| Mobile | Navegação inferior, busca Ctrl+K ou ícone, tabelas adaptadas, manifest e instalação PWA quando navegador permitir. |

### Importar clientes e propostas

CSV UTF-8 até 250 KB ou XLSX até 1 MB, primeira aba, até 500 registros, 15 colunas no XLSX; planilha convertida em CSV limitada a 250 KB. Baixe o modelo CSV na interface e use os mesmos cabeçalhos no Excel. Não há execução de fórmulas/macros pelo Retomio. Importe clientes antes de propostas. Duplicidades são tratadas por nome (cliente) ou cliente+título (proposta), sem distinguir maiúsculas; existe atualização de registros. Importação é transacional, não consulta outra empresa. Use nomes distinguíveis para homônimos.

```csv
nome,bairro,segmento,observacoes
Edifício Exemplo,Centro,Condomínio,Cliente piloto
```
```csv
cliente,titulo,valor,etapa,observacoes
Edifício Exemplo,PMOC anual,12000.00,Enviada,Retornar na próxima semana
```

## 3. Planos e cobrança

| Plano | Mensal | Anual inicial |
|---|---:|---:|
| Essencial | R$ 149 | R$ 1.788 |
| Profissional | R$ 399 | R$ 4.788 |
| Business | R$ 899 | R$ 10.788 |
| Enterprise | Sob consulta | Sob consulta |

Anual = 12 mensalidades, sem desconto presumido. Implantação dos novos planos começa em R$ 0; os planos existentes (inclusive implantação e valores já acordados) são preservados. Enterprise começa inativo e deve ser configurado pelo administrador. A landing mostra preços de referência; o catálogo/admin mantém preços efetivos editáveis. A avaliação de novos cadastros dura 14 dias e não exige cartão. Após a avaliação, o CRM básico e exportação continuam acessíveis; Intelligence e automações dependem de plano elegível e cobrança ativa. Planos legados preservam acesso. Selecionar plano não equivale a pagamento, e não altera assinatura vinculada. O upgrade/downgrade de assinatura vigente é tratado no portal do provedor ou pela administração, sem alteração automática local.

### Stripe (sandbox primeiro)
1. No Stripe, crie preços BRL recorrentes mensal e anual, e implantação única quando aplicável.
2. Cadastre os IDs price_... e centavos correspondentes no administrador. O backend verifica moeda, quantidade, intervalo e centavos antes de checkout.
3. Use STRIPE_SECRET_KEY=sk_test_..., STRIPE_WEBHOOK_SECRET=whsec_..., e APP_URL. Webhook POST /api/stripe/webhook para checkout.session.completed, customer.subscription.created/updated/deleted. Configure Customer Portal.
4. Gestor pode contratar mensal ou anual quando o preço respectivo estiver configurado, e abrir histórico de até 50 faturas reais. Webhook verificado, lock de cobrança e deduplicação evitam reentrega e sessões concorrentes. Não interprete redirecionamento como pagamento.
5. Homologue em sandbox (cancelamento, falha, eventos fora de ordem, alterações no portal e upgrade/downgrade). O webhook atual atualiza status, não converte automaticamente produto/preço de assinatura alterada em plano local: configure e reconcilie esse vínculo com a administração antes de habilitar trocas no portal. STRIPE_ENABLE_LIVE=false por padrão. Nenhum pagamento real foi tentado.

## 4. Integrações opcionais

| Integração | Configuração | Estado |
|---|---|---|
| E-mail transacional Resend | RETOMIO_EMAIL_ENABLED=true, RESEND_API_KEY de envio, RETOMIO_EMAIL_FROM verificado, APP_URL HTTPS | API real pronta; links de verificação e reset. Teste com domínio autorizado. Sem envio de follow-up automático. |
| TOTP | RETOMIO_TOTP_KEY: 32 bytes aleatórios em hexadecimal, gerar com node -e "console.log(require('crypto').randomBytes(32).toString('hex'))" | Fluxo completo de configuração manual em app autenticador, confirmação, login, revogação, 10 códigos de recuperação. Mantenha chave em cofre e backup. |
| IA OpenAI | RETOMIO_AI_ENABLED=true, OPENAI_API_KEY, RETOMIO_AI_MODEL compatível com Responses API | Gestor confirma envio de agregados da semana, sem nomes, notas ou contatos. Sem chamadas quando desligado. Não é previsão. |
| WhatsApp Business Cloud API | Adaptador oficial em src/lib/integrations.ts; WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_GRAPH_VERSION, RETOMIO_WHATSAPP_ENABLED | Adaptador de template testado com transporte injetado. Não conectado ao agendamento: antes disso, onboarding por empresa, templates aprovados, consentimento específico do destinatário, claim persistente de envio e webhooks de status/erros. WhatsApp manual continua disponível. |
| Mercado Pago | Interface PaymentProvider e documentação de assinaturas | Contrato de integração preparado, sem endpoint/autocobrança implementado; precisa selecionar conta, credenciais, webhook e conciliação sandbox. |
| Assinatura eletrônica | Interface SignatureProvider vinculada à revisão de proposta | Contrato de integração preparado; escolha provedor, credenciais, envelopes, webhook e trilha de assinatura. PDF atual NÃO é assinatura. |

Nenhum segredo é exposto no navegador. NÃO configure serviços reais antes de homologação. O teste usa somente dados sintéticos e transportes de teste, sem disparos.

## 5. Testes

```powershell
npm run lint
npm run typecheck
npx prisma validate
npm run build
npm audit
npx playwright install chromium
npm run db:test -- --http --e2e
```

O runner inicia PostgreSQL temporário em 55433, aplica as duas migrações anteriores, insere registros legados sintéticos, aplica as migrações aditivas, verifica preservação de dados, executa testes, e encerra o servidor. Força DB local, desativa Stripe e e-mail, e não usa base real. E2E usa build pronto. Consulte docs/VALIDACAO.md e docs/evidencias/ para resultados reais.

## 6. Publicar na mesma Netlify (sem recriar infraestrutura)

**Esta entrega não publicou nem alterou o site/banco de produção.** A publicação deve ocorrer no mesmo projeto e banco existentes, não num site novo por acidente.

1. Faça backup criptografado do PostgreSQL e verifique restauração em uma base separada. Registre o deploy atualmente ativo. Confira que as migrações anteriores foram aplicadas. Uma restauração pode perder dados novos; prefira rollback de código sem reverter colunas aditivas.
2. Preserve as variáveis existentes (NETLIFY_DB_URL gerenciada, APP_URL HTTPS com domínio atual, Stripe e outras). Não altere domínio, conta Netlify, assinatura ou conexão DB sem autorização. No deploy de preview use DB de branch isolada e APP_URL correspondente ao preview.
3. Importe/atualize o código-fonte no mesmo projeto (repo conectado ou fluxo de source upload Netlify), com `netlify.toml`: Node 24, npm ci, npm run db:generate && npm run build, publish .next, plugin @netlify/plugin-nextjs. Não faça upload como site estático.
4. Netlify Database aplica SQL da pasta netlify/database/migrations; não execute Prisma migrate deploy na mesma base gerenciada em paralelo. As novas migrações possuem cópias idênticas às do Prisma. Não modifique migrations já aplicadas.
5. Em preview, teste login existente com conta autorizada, leitura dos registros/planos, exportação e novo signup. Confira a function programada retomio-automation (Prisma runtime incluso), mas deixe RETOMIO_AUTOMATION_SCHEDULE_ENABLED=false até homologá-la. A função é agendada a cada hora em dias úteis; relógio de Brasília; regras internas sem mensagens. Valide logs e tempo de execução.
6. Após aprovação, promova deploy e faça smoke test sem disparar cobrança/mensagem. Ative e-mail, TOTP, IA externa e Stripe somente conforme configuração e autorização. Se falhar, reverta o deploy do código; não exclua dados/migrações.
7. Agende limpeza diária do banco (npm run db:cleanup em executor confiável), monitoramento de 5xx, disponibilidade, retenção, backups e teste de recuperação. Antes de vender, revise aviso de privacidade, canal de atendimento e fornecedores.

Para provisionar primeiro admin de uma instalação nova: ADMIN_BOOTSTRAP_EMAIL + ADMIN_BOOTSTRAP_PASSWORD_HASH (salt:hash scrypt de hashPassword em src/lib/auth.ts). A função só cria o primeiro admin; não usar para mudar usuário existente. Remova secrets de bootstrap após acesso. Não inclua .env, .next, node_modules ou arquivos de banco no repositório.

Outros provedores: Node.js + PostgreSQL privado, npm ci, db:generate, build, db:migrate (release única), start -- --hostname 0.0.0.0. HTTPS obrigatório; pool de conexões e backups.

## 7. Documentação

- docs/ARQUITETURA.md: arquitetura, métricas, proveniência e limites.
- docs/SEGURANCA.md: segurança, LGPD e checklist operacional.
- docs/VALIDACAO.md: resultados, melhorias e pendências.
- public/brand/: kit de marca, SVG, versões, ícones/OG.
- AGENTS.md e .agents/skills/: Alan Dev Standards preservados.
