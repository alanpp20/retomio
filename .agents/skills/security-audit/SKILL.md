---
name: security-audit
description: Projetar ou revisar segurança e privacidade em aplicações, autenticação, autorização, APIs, formulários, segredos, dependências, upload, banco de dados, LGPD, auditoria, backups e riscos de produção.
---


# Segurança proporcional ao risco

1. Mapear ativos, atores, dados sensíveis, fronteiras de confiança e ameaças. Priorizar impacto e probabilidade.
2. Autenticação: usar soluções consolidadas, sessão segura, expiração e revogação, MFA quando adequado. Não criar criptografia própria. Usar proteção de senhas via biblioteca adequada e nunca texto puro.
3. Autorização server-side para cada recurso/ação (inclusive IDOR/BOLA); negar por padrão, menor privilégio, isolamento entre usuários e tenants. Não confiar em visibilidade da UI.
4. Validar e limitar entradas no servidor, consultas parametrizadas, escaping contextual, proteção XSS/CSRF conforme arquitetura, CORS restritivo, cookies Secure/HttpOnly/SameSite quando aplicável, headers e HTTPS.
5. Segredos apenas em armazenamento/variáveis apropriadas; excluir do Git, logs e cliente. Se vazados, orientar revogação e rotação, não apenas remover do commit. Inspecionar arquivos e diff sem imprimir valores secretos.
6. Upload: limitar tamanho/tipo, confirmar formato, nomes seguros e armazenamento isolado; evitar execução. Aplicar rate limits, timeouts e proteção contra abuso proporcional ao endpoint.
7. Revisar dependências e origem, lockfile, alertas e versões vulneráveis. Não executar scripts externos não inspecionados.
8. Privacidade: minimizar coleta, finalidade, retenção, controle de acesso, remoção/exportação e consentimento quando necessário; avaliar base legal LGPD com especialista para requisitos legais formais. Não incluir dados pessoais em telemetria desnecessária.
9. Documentar erros seguros, logs com redaction, monitoramento, backups e recuperação testada. Não realizar testes invasivos em serviços reais sem autorização específica.

## Entrega
Classificar achados críticos/altos/médios/baixos pelo contexto; indicar evidência, impacto, recomendação, estado e reteste. Bloquear lançamento com riscos graves conhecidos; não prometer segurança absoluta. Registrar itens fora do escopo.
