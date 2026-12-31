// Confere as telas de um webapp publicado, sem gravar nada.
// Uso: node conferir.mjs [--config .conferir-telas.json] [--url https://...] [--so "Nome"] [--prints] [--out pasta]
// Saída: 0 = passou, 1 = alguma tela falhou, 2 = não foi possível conferir.
import { execFileSync, execSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values: args } = parseArgs({
  options: {
    config: { type: "string", default: ".conferir-telas.json" },
    url: { type: "string" },
    so: { type: "string" },
    prints: { type: "boolean", default: false },
    out: { type: "string" }
  }
});
const here = dirname(fileURLToPath(import.meta.url));
const viewports = { computador: { width: 1440, height: 900 }, celular: { width: 390, height: 844 } };

class NotChecked extends Error {}

// Senha em uso, apagada de tudo que o script imprime.
const secrets = [];
// A saída vai só para este processo, nunca para o terminal.
const READ_LOGIN = [
  "$ErrorActionPreference = 'Stop'",
  "if (-not (Test-Path -LiteralPath $env:CONFERIR_ARQUIVO)) { exit 3 }",
  "$saved = Import-Clixml -LiteralPath $env:CONFERIR_ARQUIVO",
  "[Console]::OutputEncoding = [Text.Encoding]::UTF8",
  "@{ user = $saved.UserName; password = $saved.GetNetworkCredential().Password } | ConvertTo-Json -Compress"
].join("; ");

const clean = (text) =>
  secrets
    .reduce((out, secret) => out.replaceAll(secret, "•••").replaceAll(encodeURIComponent(secret), "•••"), String(text))
    .replace(/\?[^\s"')]+/g, "?…")
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[e-mail]")
    .replace(/\+?\d[\d\s().\/-]{8,}\d/g, "[número]")
    .replace(/\s+/g, " ")
    .slice(0, 220);

function loadPlaywright() {
  const roots = [resolve("package.json"), () => join(execSync("npm root -g", { encoding: "utf8" }).trim(), "x.js")];
  for (const root of roots) {
    try {
      return createRequire(typeof root === "function" ? root() : root)("playwright");
    } catch {
      // Tenta o próximo lugar.
    }
  }
  throw new NotChecked("Playwright não encontrado. Instale com: npm i -g playwright && npx playwright install chromium");
}

function readCredential(base) {
  if (["localhost", "127.0.0.1"].includes(base.hostname) && process.env.CONFERIR_USER) {
    return { user: process.env.CONFERIR_USER, password: process.env.CONFERIR_PASSWORD ?? "" };
  }
  const script = join(here, "salvar-login.ps1");
  if (process.platform !== "win32") throw new NotChecked("o login salvo só existe no Windows");
  const port = base.port || (base.protocol === "https:" ? "443" : "80");
  const file = join(process.env.LOCALAPPDATA ?? "", "conferir-telas", `${base.hostname}-${port}.xml`);
  try {
    const json = execFileSync("pwsh", ["-NoProfile", "-Command", READ_LOGIN], {
      encoding: "utf8",
      env: { ...process.env, CONFERIR_ARQUIVO: file },
      stdio: ["ignore", "pipe", "ignore"]
    });
    return JSON.parse(json);
  } catch (error) {
    if (error.status !== 3) throw new NotChecked(`não consegui ler o login salvo para ${base.host} (pwsh ausente, ou arquivo de outro usuário do Windows)`);
    throw new NotChecked(`sem login salvo para ${base.host}. A pessoa roda uma vez, no terminal dela:\n  pwsh -File "${script}" -Url ${base.origin}`);
  }
}

async function runStep(page, step, timeout) {
  const [kind, value] = Object.entries(step)[0] ?? [];
  if (kind === "see") {
    await page.locator(value).first().waitFor({ state: "visible", timeout }).catch(() => {
      throw new Error(`não apareceu: ${value}`);
    });
  } else if (kind === "absent") {
    // Espera as consultas: um erro costuma aparecer só depois da resposta.
    await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
    if (await page.locator(value).filter({ visible: true }).count()) throw new Error(`não deveria aparecer: ${value}`);
  } else if (kind === "min") {
    const [selector, expected] = value;
    const rows = page.locator(selector);
    await rows.nth(expected - 1).waitFor({ state: "attached", timeout }).catch(async () => {
      throw new Error(`esperava pelo menos ${expected} de ${selector}, achei ${await rows.count()}`);
    });
  } else if (kind === "click") {
    await page.locator(value).first().click({ timeout }).catch(() => {
      throw new Error(`não consegui clicar: ${value}`);
    });
  } else {
    throw new Error(`passo desconhecido: ${kind} (use see, absent, min ou click)`);
  }
}

// Cobre dados pessoais antes do print. Nomes só saem com "mask" na configuração.
async function takePrint(page, file, mask) {
  await page.evaluate(() => {
    const hide = (text) =>
      text.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "•••").replace(/\+?\d[\d\s().\/-]{8,}\d/g, "•••");
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (hide(node.data) !== node.data) node.data = hide(node.data);
    }
    for (const field of document.querySelectorAll("input,textarea")) {
      if (!["checkbox", "radio", "button", "submit"].includes(field.type) && field.value) field.value = "•••";
    }
  });
  await page.screenshot({ path: file, mask: mask.map((selector) => page.locator(selector)) });
}

async function main() {
  let config;
  try {
    config = JSON.parse(readFileSync(args.config, "utf8"));
  } catch (error) {
    throw new NotChecked(`não li ${args.config}: ${error.message}`);
  }
  const base = new URL(args.url ?? config.baseUrl);
  const { login, mask = [], stepTimeout = 15_000 } = config;
  const matches = (list = [], text) => list.some((pattern) => new RegExp(pattern).test(text));
  const screens = (config.screens ?? []).filter((screen) => !args.so || screen.name === args.so);
  if (login && new URL(login.path, base).origin !== base.origin) {
    throw new NotChecked("a página de login precisa ficar no mesmo endereço do baseUrl");
  }
  if (login && (typeof login.request !== "string" || !login.request)) {
    throw new NotChecked("com login, login.request é obrigatório: a regex do endereço que recebe a senha");
  }
  if (!screens.length) throw new NotChecked("nenhuma tela para conferir");

  const credential = login ? readCredential(base) : null;
  if (credential?.password) secrets.push(credential.password);
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
  try {
    // Service worker escaparia da trava abaixo.
    const context = await browser.newContext({ serviceWorkers: "block", viewport: viewports.computador });
    let loggingIn = false;
    let blocked = [];
    let problems = [];
    const isRead = (method) => ["GET", "HEAD", "OPTIONS"].includes(method);
    const allowed = (method, url) =>
      isRead(method)
        ? !matches(config.blockGet, url)
        : matches(config.allowPost, url) || (loggingIn && matches([login.request], url));
    const block = (route, method, url) => {
      blocked.push(`${method} ${new URL(url).pathname}`);
      return route.abort("blockedbyclient");
    };
    // O Playwright não devolve à trava o pedido que segue um redirecionamento: cada salto é seguido aqui.
    const guard = async (route) => {
      const request = route.request();
      let url = request.url();
      let method = request.method();
      if (!allowed(method, url)) return block(route, method, url);
      // Leitura só pode escapar por redirecionamento se existir blockGet.
      if (isRead(method) && !config.blockGet?.length) return route.continue();
      // Fluxo sem fim não dá para buscar aqui.
      if (request.resourceType() === "eventsource") return block(route, method, url);
      const headers = { ...request.headers() };
      let response = await route.fetch({ maxRedirects: 0 });
      for (let hop = 0; hop < 10; hop++) {
        const status = response.status();
        const location = status >= 300 && status < 400 && response.headers().location;
        if (!location) return route.fulfill({ response });
        const next = new URL(location, url);
        // 307 e 308 repetem o envio em outro endereço: nunca seguidos.
        if (!isRead(method)) {
          if (status === 307 || status === 308) return block(route, method, next.href);
          method = "GET";
        }
        if (!allowed(method, next.href)) return block(route, method, next.href);
        if (next.origin !== new URL(url).origin) delete headers.authorization;
        url = next.href;
        if (request.isNavigationRequest()) {
          const target = JSON.stringify(url).replaceAll("<", "\\u003c");
          return route.fulfill({ contentType: "text/html", body: `<script>location.replace(${target})</script>` });
        }
        response = await route.fetch({ url, method, headers, maxRedirects: 0 });
      }
      return route.abort();
    };
    await context.route("**/*", (route) => guard(route).catch(() => route.abort().catch(() => {})));
    // A trava não enxerga o que sai de dentro de um worker.
    if (!config.allowWorkers) {
      await context.addInitScript(() => {
        for (const name of ["Worker", "SharedWorker"]) Object.defineProperty(window, name, { value: undefined });
      });
    }
    // Sem connectToServer, a página conversa com um socket de mentira.
    if (!config.allowWebSocket) await context.routeWebSocket(/.*/, () => {});

    const page = await context.newPage();
    for (const selector of config.dismiss ?? []) {
      const button = page.locator(selector).first();
      await page.addLocatorHandler(button, () => button.click());
    }
    page.on("dialog", (dialog) => dialog.dismiss().catch(() => {}));
    page.on("pageerror", (error) => problems.push(`erro de JavaScript: ${clean(error.message)}`));
    page.on("response", (response) => {
      const url = new URL(response.url());
      if (response.status() >= 400 && url.origin === base.origin) {
        problems.push(`resposta ${response.status()} ${response.request().method()} ${clean(url.pathname)}`);
      }
    });

    if (login) {
      loggingIn = true;
      try {
        await page.goto(new URL(login.path, base).href);
        if (new URL(page.url()).origin !== base.origin) throw new Error("o login redirecionou para outro endereço");
        await page.locator(login.user).fill(credential.user, { timeout: stepTimeout });
        await page.locator(login.password).fill(credential.password, { timeout: stepTimeout });
        await page.locator(login.submit).first().click({ timeout: stepTimeout });
        await page.locator(login.ok).first().waitFor({ state: "visible", timeout: stepTimeout });
      } catch (error) {
        // A mensagem do Playwright pode repetir o valor digitado: só a primeira linha.
        const reason = clean(error.message.split("\n")[0]);
        throw new NotChecked(`login não funcionou em ${base.host}: ${reason} ${[...new Set(problems)].join("; ")}`);
      }
      loggingIn = false;
    }

    const out = join(resolve(args.out ?? join(tmpdir(), "conferir-telas")), base.hostname, new Date().toISOString().replace(/[:.]/g, "-"));
    let failures = 0;
    for (const [device, viewport] of Object.entries(viewports)) {
      await page.setViewportSize(viewport);
      for (const screen of screens) {
        if (screen.only && screen.only !== device) continue;
        // Encerra o que a tela anterior ainda estava buscando.
        await page.goto("about:blank");
        problems = [];
        blocked = [];
        const target = new URL(screen.path, base);
        try {
          await page.goto(target.href, { timeout: 30_000 });
          const landed = new URL(page.url()).pathname;
          if (landed !== target.pathname && landed !== screen.landsOn) throw new Error(`foi parar em ${landed}`);
          for (const step of screen.steps ?? []) await runStep(page, step, stepTimeout);
          await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
          const text = await page.evaluate(() => document.body.innerText.trim().length);
          if (text < 10) problems.push("tela vazia");
          const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          if (device === "celular" && extra > 1) problems.push(`tela ${extra}px mais larga que o celular`);
        } catch (error) {
          problems.push(clean(error.message.split("\n")[0]));
        }
        const found = [...new Set(problems)].filter((problem) => !matches(config.ignore, problem));
        const failed = found.length > 0;
        if (failed) failures++;
        console.log(`${failed ? "FALHOU" : "passou"}  ${device}  ${screen.name}`);
        for (const problem of found) console.log(`    - ${problem}`);
        if (blocked.length) console.log(`    (bloqueado pela trava: ${[...new Set(blocked)].map(clean).join(", ")})`);
        if (failed || args.prints) {
          mkdirSync(out, { recursive: true });
          const file = join(out, `${device}-${screen.name.replace(/[^\p{L}\p{N}]+/gu, "-")}.png`);
          await takePrint(page, file, mask).then(
            () => console.log(`    print: ${file}`),
            () => console.log("    print não saiu")
          );
        }
      }
    }
    console.log(failures ? `\n${failures} falha(s) em ${base.host}.` : `\nTodas as telas passaram em ${base.host}.`);
    return failures ? 1 : 0;
  } finally {
    await browser.close();
  }
}

try {
  process.exitCode = await main();
} catch (error) {
  console.log(`NÃO CONFERIDO: ${error instanceof NotChecked ? error.message : clean(error.message)}`);
  process.exitCode = 2;
}
