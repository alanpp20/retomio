---
name: mobile-first
description: Implementar ou auditar interfaces mobile-first, responsividade, acessibilidade WCAG 2.2 AA, navegação por toque e teclado, layouts para celulares, tablets e desktop e experiência PWA quando pertinente.
---


# Mobile-first e acessibilidade

1. Começar com conteúdo e tarefas em viewport estreito, priorizando leitura e ação. Progredir com min-width, grid/flex fluidos, container queries quando úteis; não comprimir o desktop.
2. Definir breakpoints pelo conteúdo. Testar 320, 360, 390, 768, 1024 e 1440 px, orientação, zoom 200% e textos longos; evitar scroll horizontal não intencional.
3. Adotar HTML semântico: landmarks, headings coerentes, labels, links para navegação e botões para ações. Garantir ordem de foco, foco visível, Escape em modais, retorno de foco e anúncio de status apropriado.
4. Usar alvos touch confortáveis (preferência 44–48 CSS px; observar WCAG 2.2 AA 24 px e exceções), espaçamento suficiente, contraste textual 4,5:1 normal / 3:1 grande, contraste de controles conforme WCAG. Não depender apenas de cor ou hover.
5. Cuidar de safe areas, teclado virtual, inputs com tipo/autocomplete adequado, zoom, texto adaptável, imagens responsivas e respeito a prefers-reduced-motion. Não prender scroll nem impedir zoom.
6. Adaptar navegação, tabelas e ações ao tamanho: menu acessível, filtros claros, scroll de tabela identificado quando indispensável; evitar ocultar funções essenciais.
7. Incluir PWA/offline apenas se útil; definir atualização, cache, sincronização e feedback offline. Não prometer offline completo sem testes.

## Validação
- Inspecionar página em viewport real ou emulação; navegar por teclado; testar toque, foco, zoom, leitor de tela quando disponível e contraste.
- Usar axe ou ferramenta equivalente como complemento, não substituto da revisão manual.
- Relatar tamanhos testados, violações pendentes e limitações; declarar conformidade somente após avaliação adequada.
