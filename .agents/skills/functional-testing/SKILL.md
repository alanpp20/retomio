---
name: functional-testing
description: Testar, depurar e validar funcionalidades, regressões, fluxos end-to-end, API, banco, UI, acessibilidade e estados de erro; aplicar Definition of Done e evitar declarar sucesso sem evidências.
---


# Testes funcionais e Definition of Done

1. Traduzir requisitos em critérios verificáveis (dado/quando/então). Priorizar fluxos críticos e riscos; mapear o caminho completo, não somente a interface.
2. Inspecionar testes, fixtures, ambiente e scripts existentes. Preferir ferramentas da stack. Não alterar expectativas corretas para esconder regressões.
3. Criar testes unitários de regras de negócio, integração de contratos/persistência e E2E dos principais fluxos. Cobrir caminho feliz, entrada inválida, erro de rede, retry, sessão expirada, permissão negada, vazio e limites.
4. Manter dados de teste marcados e isolados; não operar contas, pagamentos, e-mails ou banco de produção sem autorização. Usar mocks identificados, sem tratar mock como integração real.
5. Para UI, usar Playwright ou equivalente com seletores semânticos; aguardar eventos determinísticos, não sleeps arbitrários. Conferir todos botões, navegação, persistência após recarregar e feedback. Testar responsividade, teclado e visual com screenshots quando disponível.
6. Executar lint, typecheck, build e suíte relevante; verificar erros do navegador e logs. Reproduzir bug antes da correção e testar a regressão depois. Se falhar, registrar comando/erro e acionar anti-ai-loop.
7. Conferir diff, ausência de placeholders, acessibilidade, performance e segurança conforme o alcance. Verificar documentação e configuração.

## Entrega
Listar comandos, escopo, resultados reais (passou/falhou/não executado), evidências, riscos e pendências. Não declarar completo se critérios essenciais faltarem; explicar bloqueios de ambiente e o próximo teste.
