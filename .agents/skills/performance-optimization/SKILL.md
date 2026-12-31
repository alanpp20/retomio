---
name: performance-optimization
description: Medir e otimizar performance de sites, apps e APIs, Core Web Vitals, Lighthouse, tempo de carregamento, bundle JavaScript, imagens, cache, rede, renderização, banco de dados e dispositivos modestos.
---


# Performance baseada em evidências

## Processo
1. Definir o fluxo crítico, dispositivo/rede representativos e orçamento de performance. Registrar baseline, ambiente, data e comandos. Se não houver métricas, instrumentar antes de otimizar.
2. Localizar gargalos via profiler, network waterfall, bundle analyzer, consultas ou logs; escolher o maior impacto verificável.
3. Reduzir trabalho: eliminar requisições duplicadas, bibliotecas pesadas, scripts de terceiros, renderizações redundantes; dividir código por rota quando ajudar. Não otimizar prematuramente.
4. Imagens: dimensionar, usar srcset/sizes, formatos eficientes WebP/AVIF quando compatíveis, largura/altura explícitas. Lazy-load abaixo da dobra, nunca o elemento crítico LCP sem justificativa.
5. Fontes e CSS: reduzir variantes e bloqueios, usar fallback estável; preload apenas recursos críticos. Usar cache com invalidação; não compartilhar respostas privadas indevidamente.
6. APIs/banco: paginar, filtrar no servidor, examinar planos de execução, adicionar índices justificados, evitar N+1, limitar cargas, controlar timeouts e retries. Não alterar esquema sem plano de migração.
7. Repetir medição no mesmo perfil; validar regressões e custo. Documentar o delta, não inventar números.

## Alvos web
- Core Web Vitals, p75 de usuários reais: LCP <= 2,5 s, INP <= 200 ms, CLS <= 0,1.
- Lighthouse: 95+ como meta aplicável, não garantia. Separar performance, acessibilidade, boas práticas e SEO. Testar build de produção. Laboratório não prova INP de campo; TBT é apenas indicador auxiliar.
- Definir orçamento de JS transferido, imagens, requests e latência proporcional à aplicação. Em caso de conflito, preservar funcionalidade, acessibilidade e segurança.

## Entrega
Tabela antes/depois com unidade, ambiente, método e gargalos; informar métricas não medidas, tradeoffs e próxima otimização.
