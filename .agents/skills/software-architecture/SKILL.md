---
name: software-architecture
description: Planejar ou implementar arquitetura de software e funcionalidades reais, modularidade, APIs, banco de dados, qualidade do código, integração, manutenção, documentação, SEO e deploy com foco em simplicidade e evolução incremental.
---


# Arquitetura funcional e sustentável

1. Inspecionar arquitetura, código, dependências, testes, contratos, convenções e restrições existentes. Confirmar quais comportamentos precisam existir e como serão aceitos.
2. Escolher stack existente ou a menor arquitetura adequada. Evitar microserviços, abstrações, padrões ou tecnologias sem necessidade. Aplicar KISS, DRY, YAGNI e SOLID com pragmatismo.
3. Modelar entidades, fluxos, contrato de API, permissões e casos de erro. Separar apresentação, regras de negócio e acesso a dados conforme complexidade; tipar limites (TypeScript strict quando compatível).
4. Implementar em fatias verticais: UI -> validação -> API -> persistência -> retorno/feedback. Não entregar botões sem ação, placeholders ou dados falsos como produção. Definir estados carregando, vazio, erro, sucesso; suportar reenvio/retry seguro.
5. Preservar contratos e compatibilidade; projetar migração e rollback ao mudar schema, testar dados existentes. Nunca executar migração destrutiva sem autorização.
6. Gerenciar versões e lockfiles, tratar configuração por ambiente, criar .env.example sem segredos. Documentar como instalar, executar, testar e configurar. Em web pública, avaliar SEO semântico, metadados, sitemap, robots e Open Graph.
7. Revisar escalabilidade proporcional à demanda: paginação, limites, erros, observabilidade, retries e disponibilidade. PWA, filas, cache ou CDN só quando justificáveis.
8. Antes de publicar, validar build de produção, ambiente, CI/CD e estratégia de rollback. Não publicar sem escopo/autorização.

## Entrega
Informar mudanças de arquitetura, decisões relevantes e consequências. Listar fluxos implementados, comandos executados, dependências novas, migrações, limitações e tarefas pendentes. Não confundir protótipo com produção.
