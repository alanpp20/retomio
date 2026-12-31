import Link from "next/link";
import { Brand } from "@/components/brand";
export default function Page() {
  return (
    <main id="conteudo" className="site-width privacy">
      <Link href="/">
        <Brand />
      </Link>
      <h1>Privacidade e tratamento de dados</h1>
      <p>
        O Retomio registra dados comerciais informados pelos usuários: empresas,
        contatos, propostas e contratos. Os dados são utilizados para operar o
        CRM. O gestor é responsável pela base legal e pela atualização dos dados
        de terceiros.
      </p>
      <h2>Controle dos dados</h2>
      <p>
        O gestor pode exportar a base da empresa em JSON, remover registros
        individualmente e solicitar a exclusão integral pelo painel
        Configurações. Os usuários podem alterar sua senha e encerrar a sessão.
        Ações relevantes são registradas para auditoria. Sessões e tokens
        expirados são removidos por procedimento de limpeza; o operador deve
        definir a política de retenção comercial e os backups. Dados de
        demonstração são fictícios e devem ser removidos periodicamente pelo
        operador.
      </p>
      <h2>Compartilhamento</h2>
      <p>
        O WhatsApp é aberto somente mediante ação do usuário. Nenhuma mensagem é
        enviada automaticamente. Quando configurado, o Stripe processa
        pagamentos em seu ambiente; o CRM não coleta dados de cartão. Quando
        configurado, o Resend processa mensagens de verificação e recuperação de
        conta. A análise opcional por IA externa recebe apenas indicadores
        agregados, com confirmação explícita do gestor. Nenhum dado de contato
        ou nota comercial é enviado para essa análise.
      </p>
      <h2>Solicitações comerciais</h2>
      <p>
        Os dados do formulário de demonstração são registrados para retorno
        comercial e podem ser removidos pelo administrador. Para outras
        solicitações, entre em contato com o responsável pela operação da sua
        empresa ou do serviço.
      </p>
      <p>
        Este aviso inicial deve ser adequado à operação e aos fornecedores
        efetivos antes de publicar o SaaS.
      </p>
      <Link href="/" className="btn btn-primary">
        Voltar
      </Link>
    </main>
  );
}
