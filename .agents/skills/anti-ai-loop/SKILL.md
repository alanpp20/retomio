---
name: anti-ai-loop
description: Prevenir loops de agentes, tentativas repetidas e alterações desnecessárias durante implementação, correções de bugs e refatoração; diagnosticar causa raiz, preservar contexto, testar incrementalmente e relatar bloqueios.
---


# Fluxo incremental sem loops

1. Antes de editar, registrar objetivo, comportamento esperado/observado, reprodução, restrições, arquivos envolvidos e critérios de sucesso. Ler instruções e estado Git; preservar mudanças alheias.
2. Para bugs, coletar erro exato, logs, stack trace, versões e teste mínimo reproduzível. Elaborar hipóteses testáveis; priorizar evidência, não tentativa aleatória.
3. Executar uma hipótese por vez: hipótese -> teste que a diferencia -> alteração mínima -> resultado observado -> decisão. Registrar tentativas para não repetir.
4. Se duas tentativas da mesma estratégia não produzirem progresso verificável, parar essa estratégia. Reavaliar premissas, consultar documentação atual, reduzir a reprodução, ou escolher abordagem independente. Se continuar bloqueado, relatar causa provável, tentativas, evidência e informação ou autorização faltante.
5. Não reescrever o projeto inteiro a cada pedido, criar duplicatas, instalar dependências para mascarar erro, desativar validações, excluir testes, resetar alterações do usuário ou esconder falhas.
6. Fazer mudanças pequenas e revisar diff antes de avançar. Reexecutar teste relacionado, depois testes de regressão proporcionais. Reverter somente alterações próprias claramente isoladas se necessário.
7. Em tarefa longa, manter breve registro de decisões e próximos passos quando útil ao projeto; não encher o repositório de arquivos temporários, prompts ou logs. Atualizar documentação de decisões duráveis.
8. Ao entregar, separar feito, verificado, pendente e não testado. Responder de modo direto; contestar premissas frágeis com justificativa e sugerir alternativa.

## Limiar de parada
Sem progresso após mudança de estratégia, não continuar consumindo tempo indefinidamente. Informar bloqueio concreto e sugerir diagnóstico ou próxima ação. Nunca fabricar evidências de sucesso.
