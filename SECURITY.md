# Segurança — Retomio

Este repositório contém somente o código-fonte do aplicativo. Não envie arquivos `.env`, tokens, senhas, backups do PostgreSQL, dados de clientes ou logs com informações pessoais.

## Relato responsável

Se identificar uma vulnerabilidade, evite publicar dados sensíveis, provas de conceito destrutivas ou informações de exploração em issues públicas. Contate o mantenedor do repositório por um canal privado indicado no perfil do GitHub.

## Instalação e produção

- Configure os segredos em variáveis de ambiente protegidas.
- Preserve o isolamento por empresa e use HTTPS.
- Antes de ativar serviços externos, revise consentimento, logs e limites de envio.
- Não execute migrações destrutivas nem testes contra o banco de produção.

Consulte [docs/SEGURANCA.md](docs/SEGURANCA.md) para o checklist técnico.
