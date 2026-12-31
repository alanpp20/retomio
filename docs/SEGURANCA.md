# Segurança e LGPD — Retomio

| Risco | Controle |
|---|---|
| BOLA e acesso entre empresas | actor derivado de session; tenantId em toda mutação; FKs compostas; verificação de responsáveis; papéis OWNER/STAFF/ADMIN; testes negativos específicos. |
| Roubo de sessão | token aleatório de 256 bits, SHA-256 no DB, HttpOnly/SameSite, Secure sob HTTPS, expiração e encerramento. Alterar/redefinir senha revoga sessões; reset preserva TOTP. |
| 2FA | OTPAuth TOTP 6 dígitos/30s, janela ±1, etapa aceita atomicamente uma vez, segredo AES-256-GCM com chave exclusiva, 10 códigos aleatórios de recuperação armazenados em hash, uso único, confirmação por senha. Sem chave configurada, enrollment indisponível; se já configurado, login falha fechado caso falte chave. |
| Reset/verificação | token aleatório, hash em DB, expiração (reset 30 min, verificação 24h), consumo transacional único, envio Resend quando opt-in, token em fragmento de URL; resposta genérica e rate-limit. Verificação não bloqueia contas existentes. |
| CSRF/entrada maliciosa | origem igual APP_URL, JSON estrito, corpos limitados, Zod, parametrização Prisma, CSP, anti-frame, no-store para respostas privadas. CSP ainda permite inline necessário ao Next; avaliar nonce. |
| Mensagens | aprovação/consentimento local, sem automação externa; WhatsApp manual não envia por si só, usuário decide. API template preparada, não ligada à fila. |
| IA externa | desligada por padrão, gestor e plano elegível, confirmação por chamada, agregados sem nomes/contatos/notas, store:false, timeout e limite de uso, saída identificada e revisável. |
| Cobrança | SDK Stripe oficial; credenciais em env, checkout por plano/intervalo, moeda/centavos/tipos verificados, lock por tenant, webhook assinado e dedup, live explícito. Sandbox ainda precisa homologação. |
| LGPD | exportação JSON com registros/anexos, exclusão confirmada e cascata, consentimento, logs, dados fictícios isolados. Não é certificação jurídica. |
| Disponibilidade | limite de corpo/importação/regras, contadores DB, logs sem credenciais, backups/monitoramento operacionais a configurar. |

## Retenção e restore
- Sessões expiradas, tokens de auth vencidos, contadores e demos com mais de 24 horas podem ser removidos via npm run db:cleanup; agende em executor autorizado com DB correto. Demos têm 2h de sessão. Não execute cleanup na produção antes de homologar política.
- Registros comerciais e auditoria persistem enquanto necessários. Defina com responsável pela operação prazo por categoria (leads, contratos, logs, consentimentos), processo de eliminação e exceções legais. Não expurgamos dados antigos automaticamente.
- Configure backup PostgreSQL criptografado, acesso separado e retenção definida pelo controlador. Teste restauração em banco isolado, compare contagens/dados, documente RPO/RTO. Não execute migrate reset, down -v ou restauração sobre base ativa sem autorização. Migrações aditivas permitem rollback de código.
- Defina controlador/operadores, canal de titular, base legal, subprocessadores, tratamento de incidentes e revisão jurídica. Dados excluídos podem continuar em backups retidos conforme política e obrigações. Evite documentar telefones ou dados de clientes em logs, screenshots ou tickets.
- Antes de produção: validar HTTPS e proxy confiável, limites WAF/abuso, monitoramento e gestão de chaves; homologar Resend, TOTP e Stripe sandbox; revisar notice, retenção, assinatura eletrônica e contratos de fornecedores. Testes automatizados não equivalem a pentest/auditoria jurídica.
