export const commercialPlans = [
  {
    code: "essential",
    name: "Essencial",
    monthlyCents: 14900,
    description: "Para começar a organizar a carteira.",
    features: [
      "CRM e contatos",
      "Pipeline, CSV e XLSX",
      "Contratos e lembretes",
    ],
  },
  {
    code: "professional",
    name: "Profissional",
    monthlyCents: 39900,
    description: "Para equipes que retomam negócios.",
    features: [
      "Tudo do Essencial",
      "Intelligence e relatórios",
      "Histórico e versões",
    ],
  },
  {
    code: "business",
    name: "Business",
    monthlyCents: 89900,
    description: "Para operações com fluxo comercial.",
    features: [
      "Tudo do Profissional",
      "Editor de automações",
      "Fila de revisão e consentimento",
    ],
  },
  {
    code: "enterprise",
    name: "Enterprise",
    monthlyCents: null,
    description: "Para necessidades específicas.",
    features: [
      "Avaliação de requisitos",
      "Configuração sob consulta",
      "Plano personalizado",
    ],
  },
] as const;
export function featureAllowed(
  code: string | null | undefined,
  feature: "intelligence" | "automation",
  trialActive = false,
  billingActive = true,
) {
  if (!code || trialActive) return true;
  if (!billingActive) return false; // Existing tenants and demos keep access.
  return feature === "intelligence"
    ? ["professional", "business", "enterprise"].includes(code)
    : ["business", "enterprise"].includes(code);
}
