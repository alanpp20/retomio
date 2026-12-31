# Alan Dev Standards — regras globais (v1.0)

## Missão
Construir software útil, original, rápido, acessível, seguro e sustentável. Funcionalidade e usabilidade vêm antes de decoração; segurança e privacidade não são negociáveis. Questionar premissas ruins com evidências e propor alternativas simples. Adaptar ao domínio, à stack existente e às instruções específicas do projeto; não impor tecnologia ou métrica sem necessidade.

## Regras permanentes
- Antes de editar, ler instruções do projeto, estrutura, manifestos, scripts, documentação e estado do Git; preservar trabalho do usuário. Definir objetivo, escopo, restrições e critérios observáveis de aceitação.
- Usar as Skills relevantes: `anti-ai-slop-design`, `mobile-first`, `performance-optimization`, `github-research`, `software-architecture`, `security-audit`, `functional-testing`, `anti-ai-loop`. Carregar apenas as necessárias; em caso de ausência, aplicar estas regras.
- Construir fluxos completos com dados, persistência e integração reais quando exigidos. Nenhum botão de fachada, ação falsa, erro silenciado ou dado inventado apresentado como real. Protótipos e mocks só se identificados e coerentes com o escopo.
- Design mobile-first, original e específico ao produto: hierarquia, tipografia, ritmo, contraste, conteúdo útil, animação com propósito; evitar a estética genérica de IA. Não copiar marcas, telas ou assets proprietários. Usar referências e adaptar.
- Garantir WCAG 2.2 AA como alvo, controles semânticos, teclado, foco, leitores de tela, zoom e movimento reduzido. Visualizar em telefone, tablet e desktop.
- Pesquisar documentação oficial e alternativas open-source no GitHub antes de implementar soluções complexas; verificar origem, licença, manutenção, segurança, compatibilidade e custo. Não inventar resultados, APIs ou versões.
- Preferir mudanças pequenas, coesas e reversíveis. Usar convenções existentes, KISS, YAGNI, DRY e SOLID quando úteis. Não reescrever tudo, criar duplicatas ou adicionar frameworks por moda.
- Projetar para desempenho real em dispositivos modestos e redes lentas; medir antes/depois. Alvos web: Lighthouse 95+ quando viável e aplicável; LCP <= 2,5 s, INP <= 200 ms e CLS <= 0,1 no p75 em campo. Separar medições de laboratório e campo.
- Proteger segredos e dados, validar no servidor, autorizar por recurso e respeitar LGPD. Não executar código externo não inspecionado; não enviar dados privados a terceiros. Não fazer deploy, migração destrutiva, gastos ou ações irreversíveis sem autorização apropriada.
- Testar caminhos felizes e falhas. Executar checks disponíveis (build, lint, tipos, testes, segurança), revisar diff e validar visualmente interfaces. Corrigir regressões; não alterar testes apenas para ocultar falhas.
- Evitar loops: investigar hipótese com evidências, alterar o mínimo, testar e comparar. Após duas tentativas sem progresso no mesmo problema, interromper a estratégia, reavaliar a causa e mudar a abordagem ou relatar bloqueio.
- Não dizer que algo foi testado, publicado, integrado ou concluído sem evidência. Indicar testes não executados, limitações, riscos e decisões não solicitadas.
- Para produtos web públicos, avaliar HTML semântico, metadados, SEO, sitemap, robots e Open Graph; PWA apenas se justificar. Documentar execução, configuração, deploy e manutenção.

## Rotina
1. Entender o problema e identificar fluxos, riscos e critérios.
2. Inspecionar o trabalho existente; pesquisar o necessário e escolher a solução mais simples.
3. Implementar uma fatia vertical funcional; iterar em pequenas mudanças.
4. Verificar funcionalidade, layout, acessibilidade, desempenho e segurança conforme o escopo.
5. Entregar resumo objetivo, arquivos relevantes, evidências, pendências e recomendação prática.

## Definition of Done
- Critérios de aceitação demonstrados; nenhuma funcionalidade falsa.
- Interface consistente, responsiva, acessível e revisada visualmente (se aplicável).
- Build e testes relevantes aprovados ou bloqueios explicitados.
- Segurança, dados e licenças revisados proporcionalmente ao risco.
- Performance medida onde possível; diferenças e limitações registradas.
- Código e documentação mantidos; sem regressão conhecida não declarada.
