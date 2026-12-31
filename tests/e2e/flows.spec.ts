import { test as base, expect, chromium } from "@playwright/test";
// This environment's single-process Chromium cannot reliably reuse browser contexts.
// Launch a separate process per test only when the software renderer is explicitly requested.
const test =
  process.env.CHROMIUM_SOFTWARE_RENDERER === "1"
    ? base.extend({
        page: async ({ baseURL }, providePage) => {
          const browser = await chromium.launch({
            executablePath: process.env.CHROMIUM_PATH,
            headless: true,
            args: [
              "--no-sandbox",
              "--no-zygote",
              "--single-process",
              "--in-process-gpu",
              "--use-gl=angle",
              "--use-angle=swiftshader",
              "--enable-unsafe-swiftshader",
            ],
          });
          try {
            const context = await browser.newContext({
              baseURL,
              viewport: { width: 1280, height: 720 },
            });
            await providePage(await context.newPage());
          } finally {
            await browser.close();
          }
        },
      })
    : base;

import AxeBuilder from "@axe-core/playwright";
test("landing → demonstração → Kanban → responsividade", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Sua empresa já conquistou/ }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/landing-desktop.png",
    fullPage: true,
  });
  const landingScan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(landingScan.violations.map((v) => v.id)).toEqual([]);
  console.log(
    "Landing navigation timing",
    await page.evaluate(() => {
      const n = performance.getEntriesByType(
        "navigation",
      )[0] as PerformanceNavigationTiming;
      return {
        domContentLoadedMs: n.domContentLoadedEventEnd,
        loadMs: n.loadEventEnd,
        transferBytes: performance
          .getEntriesByType("resource")
          .reduce(
            (s, r) => s + (r as PerformanceResourceTiming).transferSize,
            0,
          ),
      };
    }),
  );
  await page.getByRole("button", { name: "Explorar demonstração" }).click();
  await expect(
    page.getByRole("heading", { name: "Olá, Marina." }),
  ).toBeVisible();
  await expect(
    page.getByText("Dados fictícios", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/dashboard-desktop.png",
    fullPage: true,
  });
  const dashScan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(dashScan.violations.map((v) => v.id)).toEqual([]);
  await page.getByRole("button", { name: "Negociações", exact: true }).click();
  const select = page.getByLabel("Etapa de Manutenção de ar-condicionado", {
    exact: true,
  });
  await select.selectOption("WON");
  await expect(select).toHaveValue("WON");
  await page.reload();
  await page.getByRole("button", { name: "Negociações", exact: true }).click();
  await expect(
    page.getByLabel("Etapa de Manutenção de ar-condicionado", { exact: true }),
  ).toHaveValue("WON");
  await page.getByRole("button", { name: "Visão geral", exact: true }).click();
  for (const width of [320, 360, 390, 768, 1024, 1440, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator("body")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBeTruthy();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "test-results/dashboard-mobile.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Abrir menu" }).click();
  await page.getByRole("button", { name: "Contratos e renovações" }).click();
  await expect(
    page.getByRole("heading", { name: "Contratos", exact: true }),
  ).toBeVisible();
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    scan.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => n.target),
    })),
  ).toEqual([]);
});
test("cadastro, criação CRM, persistência, autenticação e logout", async ({
  page,
}) => {
  const unique = Date.now();
  await page.goto("/cadastro");
  await page.getByLabel("Nome da empresa").fill("Empresa Teste " + unique);
  await page.getByLabel("Seu nome").fill("Testador");
  await page.getByLabel("E-mail").fill(unique + "@test.invalid");
  await page.getByLabel("Senha", { exact: true }).fill("Senha-Teste-123456");
  await page.getByRole("button", { name: "Criar empresa" }).click();
  await expect(
    page.getByRole("heading", { name: "Olá, Testador." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clientes e contatos" }).click();
  await page.getByRole("button", { name: "Novo cliente" }).first().click();
  await page.getByLabel("Nome da empresa").fill("Cliente Real Teste");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(
    page.getByText("Cliente Real Teste", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Negociações", exact: true }).click();
  await page
    .getByRole("button", { name: "Nova proposta", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Cliente", exact: true })
    .selectOption({ label: "Cliente Real Teste" });
  await page.getByLabel("Título da proposta").fill("PMOC Teste");
  await page.getByLabel("Valor (R$)").fill("1000");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "PMOC Teste", exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Negociações", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "PMOC Teste", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sair", exact: true }).first().click();
  await expect(
    page.getByRole("heading", { name: /Sua empresa já conquistou/ }),
  ).toBeVisible();
  await page.goto("/app");
  await expect(
    page.getByRole("heading", { name: "Bem-vindo de volta" }),
  ).toBeVisible();
});
test("CSRF e sessão ausente bloqueiam API; solicitação de demonstração aparece no admin", async ({
  page,
  request,
}) => {
  const csrf = await request.post("/api/commands", {
    data: { action: "demo.start" },
    headers: { origin: "https://example.invalid" },
  });
  expect(csrf.status()).toBe(403);
  const unauthorized = await request.post("/api/commands", {
    data: { action: "workspace" },
    headers: { origin: "http://localhost:3000" },
  });
  expect(unauthorized.status()).toBe(401);
  await page.goto("/");
  await page
    .getByRole("button", { name: "Solicitar demo", exact: true })
    .click();
  await page.getByLabel("Seu nome").fill("Lead Teste");
  await page.getByLabel("Empresa", { exact: true }).fill("Empresa Lead");
  await page.getByLabel("E-mail").fill("lead@test.invalid");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Enviar solicitação" }).click();
  await expect(
    page.getByRole("heading", { name: "Solicitação registrada" }),
  ).toBeVisible();
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill("admin@test.invalid");
  await page.getByLabel("Senha").fill("Admin-Test-123456");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Empresas", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Solicitações de demo" }).click();
  await expect(page.getByRole("row", { name: /Empresa Lead/ })).toBeVisible();
});

test("Retomio: calculadora, tema escuro, busca, automação e PDF", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Propostas paradas").fill("10");
  await page.getByLabel("Ticket médio (R$)").fill("1000");
  await expect(page.getByText("R$ 10.000,00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Explorar demonstração" }).click();
  await expect(
    page.getByRole("heading", { name: "Olá, Marina." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ativar tema escuro" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.screenshot({
    path: "test-results/dashboard-dark.png",
    fullPage: true,
  });
  const darkScan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    darkScan.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
  ).toEqual([]);
  await page.getByRole("button", { name: "Ativar tema claro" }).click();
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Digite para buscar…").fill("Edifício Atlântico");
  await expect(
    page.getByRole("button", { name: /Edifício Atlântico/ }).first(),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Automações", exact: true }).click();
  await page.getByRole("button", { name: "Criar regra" }).click();
  await page.getByLabel("Nome da automação").fill("Revisão de propostas");
  await page.getByLabel("Número de dias").fill("3");
  await page
    .getByLabel("Somente dias úteis, entre 8h e 18h (Brasília)")
    .uncheck();
  await page
    .getByLabel("Exigir contato com consentimento registrado")
    .uncheck();
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(
    page.getByText("Revisão de propostas", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Avaliar regras" }).click();
  const approve = page
    .getByRole("button", { name: "Aprovar", exact: true })
    .first();
  await expect(approve).toBeVisible();
  await approve.click();
  await expect(
    page.getByRole("button", { name: "Concluir", exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Negociações", exact: true }).click();
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", {
      name: "PDF de Manutenção de ar-condicionado",
      exact: true,
    })
    .click();
  const file = await downloadPromise;
  expect(file.suggestedFilename()).toMatch(/\.pdf$/);
  expect(await file.failure()).toBeNull();
  await page
    .getByRole("button", { name: "Clientes e contatos", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Importar planilha", exact: true })
    .click();
  await page
    .getByLabel("Arquivo CSV ou XLSX")
    .setInputFiles("tests/fixtures/clientes.xlsx");
  await page.getByRole("button", { name: "Importar", exact: true }).click();
  await expect(
    page.getByText("Cliente XLSX Teste", { exact: true }),
  ).toBeVisible();
});
