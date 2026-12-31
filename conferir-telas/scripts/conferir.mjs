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
import { checkShadow, inspectPage, PrintNotChecked, PERSONAL, PersonalVisible, takePrint } from "./print.mjs";

let args;
const OPTIONS = {
  config: { type: "string", default: ".conferir-telas.json" },
  url: { type: "string" },
  so: { type: "string" },
  prints: { type: "boolean", default: false },
  out: { type: "string" }
};
const here = dirname(fileURLToPath(import.meta.url));
const LOCAL = ["localhost", "127.0.0.1", "[::1]"];
const viewports = { computador: { width: 1440, height: 900 }, celular: { width: 390, height: 844 } };

class NotChecked extends Error {}

// Senha em uso, apagada de tudo que o script imprime.
const secrets = [];
const decode = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};
// A saída vai só para este processo, nunca para o terminal.
const READ_LOGIN = [
  "$ErrorActionPreference = 'Stop'",
  "if (-not (Test-Path -LiteralPath $env:CONFERIR_ARQUIVO)) { exit 3 }",
  "$saved = Import-Clixml -LiteralPath $env:CONFERIR_ARQUIVO",
  "[Console]::OutputEncoding = [Text.Encoding]::UTF8",
  "@{ user = $saved.UserName; password = $saved.GetNetworkCredential().Password } | ConvertTo-Json -Compress"
].join("; ");

const forms = (secret) => [
  secret,
  encodeURIComponent(secret),
  new URLSearchParams([["", secret]]).toString().slice(1),
  JSON.stringify(secret).slice(1, -1)
];
const clean = (text) =>
  secrets
    .flatMap(forms)
    .reduce((out, form) => out.replaceAll(form, "•••"), String(text))
    .replace(/\?[^\s"')]+/g, "?…")
    .replace(PERSONAL[0], "[e-mail]")
    .replace(PERSONAL[1], "[número]")
    .replace(PERSONAL[2], "[número]")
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
  if (LOCAL.includes(base.hostname) && process.env.CONFERIR_USER) {
    return { user: process.env.CONFERIR_USER, password: process.env.CONFERIR_PASSWORD ?? "" };
  }
  const script = join(here, "salvar-login.ps1");
  if (process.platform !== "win32") throw new NotChecked("o login salvo só existe no Windows");
  const port = base.port || (base.protocol === "https:" ? "443" : "80");
  const file = join(process.env.LOCALAPPDATA ?? "", "conferir-telas", `${base.hostname.replace(/^\[|\]$/g, "").replace(/[^\p{L}\p{N}.-]/gu, "_")}-${port}.xml`);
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

async function runStep(page, step, timeout, settle) {
  const [kind, value] = Object.entries(step)[0] ?? [];
  if (kind === "see") {
    await page.locator(value).first().waitFor({ state: "visible", timeout }).catch(() => {
      throw new Error(`não apareceu: ${value}`);
    });
  } else if (kind === "absent") {
    // Espera as consultas: um erro costuma aparecer só depois da resposta.
    await settle();
    if (await page.locator(value).filter({ visible: true }).count()) throw new Error(`não deveria aparecer: ${value}`);
  } else if (kind === "min") {
    const [selector, expected] = value;
    const rows = page.locator(selector).filter({ visible: true });
    await rows.nth(expected - 1).waitFor({ state: "visible", timeout }).catch(async () => {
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

const fileName = (name) => name.replace(/[^\p{L}\p{N}]+/gu, "-");

// Nada roda com a configuração pela metade: um campo errado viraria um falso "passou".
function validate(config) {
  const bad = (why) => {
    throw new NotChecked(`configuração inválida: ${why}`);
  };
  const text = (value) => typeof value === "string" && value.trim() !== "";
  const object = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
  const only = (value, fields, where) => {
    if (!object(value)) bad(`${where} precisa ser um objeto`);
    const extra = Object.keys(value).filter((key) => !fields.includes(key));
    if (extra.length) bad(`${where}: campo desconhecido ${extra.join(", ")}`);
  };
  only(config, ["baseUrl", "login", "dismiss", "blockGet", "allowPost", "allowWrite", "allowWebSocket", "allowWorkers", "ignore", "mask", "stepTimeout", "screens"], "raiz");
  if (config.login !== undefined) {
    const fields = ["path", "user", "password", "submit", "request", "ok"];
    only(config.login, fields, "login");
    for (const field of fields) if (!text(config.login[field])) bad(`login.${field} é obrigatório`);
  }
  const list = (field) => {
    const value = config[field] === undefined ? [] : config[field];
    if (!Array.isArray(value) || !value.every(text)) bad(`${field} precisa ser uma lista de textos`);
    return value;
  };
  const regex = (pattern, field) => {
    try {
      new RegExp(pattern);
    } catch {
      bad(`${field}: regex inválida ${pattern}`);
    }
  };
  for (const field of ["blockGet", "allowPost", "allowWrite", "ignore"]) for (const pattern of list(field)) regex(pattern, field);
  if (config.login) regex(config.login.request, "login.request");
  list("dismiss");
  list("mask");
  for (const field of ["allowWebSocket", "allowWorkers"]) {
    if (config[field] !== undefined && typeof config[field] !== "boolean") bad(`${field} é true ou false`);
  }
  if (config.stepTimeout !== undefined && !(Number.isFinite(config.stepTimeout) && config.stepTimeout > 0)) bad("stepTimeout é um número de milissegundos");
  if (!Array.isArray(config.screens)) bad("screens precisa ser uma lista");
  const names = new Set();
  for (const screen of config.screens) {
    only(screen, ["name", "path", "steps", "only", "landsOn"], "tela");
    if (!text(screen.name)) bad("toda tela precisa de name");
    const where = `tela ${screen.name}`;
    // Dois nomes que viram o mesmo arquivo apagariam um print com o outro.
    const file = fileName(screen.name).toLowerCase();
    if (names.has(file)) bad(`${where}: outra tela já usa o mesmo nome de arquivo`);
    names.add(file);
    if (!text(screen.path) || !screen.path.startsWith("/") || screen.path.startsWith("//")) bad(`${where}: path precisa começar com /`);
    if (screen.only !== undefined && (!text(screen.only) || !Object.hasOwn(viewports, screen.only))) bad(`${where}: only é "computador" ou "celular"`);
    if (screen.landsOn !== undefined && !text(screen.landsOn)) bad(`${where}: landsOn precisa ser um texto`);
    if (screen.steps !== undefined && !Array.isArray(screen.steps)) bad(`${where}: steps precisa ser uma lista`);
    for (const step of screen.steps ?? []) {
      const [kind, ...more] = Object.keys(object(step) ? step : {});
      if (more.length || !["see", "absent", "min", "click"].includes(kind)) {
        bad(`${where}: passo desconhecido ${JSON.stringify(step)} (use um de see, absent, min ou click)`);
      }
      const value = step[kind];
      const ok = kind === "min" ? Array.isArray(value) && value.length === 2 && text(value[0]) && Number.isInteger(value[1]) && value[1] > 0 : text(value);
      if (!ok) bad(`${where}: valor inválido em ${kind}`);
    }
  }
}

async function main() {
  args = parseArgs({ options: OPTIONS }).values;
  let config;
  try {
    config = JSON.parse(readFileSync(args.config, "utf8"));
  } catch (error) {
    throw new NotChecked(`não li ${args.config}: ${error.message}`);
  }
  validate(config);
  let base;
  try {
    base = new URL(args.url ?? config.baseUrl);
  } catch {
    throw new NotChecked("configuração inválida: baseUrl ou --url não é um endereço");
  }
  if (base.username || base.password) throw new NotChecked("o endereço não pode levar usuário e senha");
  if (base.protocol !== "https:" && !(base.protocol === "http:" && LOCAL.includes(base.hostname))) {
    throw new NotChecked("use um endereço https (http só neste computador)");
  }
  // Nome de pasta e de arquivo: o ":" do IPv6 não existe no Windows.
  const hostName = base.hostname.replace(/^\[|\]$/g, "").replace(/[^\p{L}\p{N}.-]/gu, "_");
  const { login, mask = [], stepTimeout = 15_000 } = config;
  const matches = (list = [], text) => list.some((pattern) => new RegExp(pattern).test(text));
  const screens = config.screens.filter((screen) => args.so === undefined || screen.name === args.so);
  if (login && new URL(login.path, base).origin !== base.origin) {
    throw new NotChecked("a página de login precisa ficar no mesmo endereço do baseUrl");
  }
  if (screens.some((screen) => new URL(screen.path, base).origin !== base.origin)) {
    throw new NotChecked("o path de toda tela precisa ficar no mesmo endereço do baseUrl");
  }
  if (!screens.length) throw new NotChecked("nenhuma tela para conferir");

  const credential = login ? readCredential(base) : null;
  secrets.push(...[credential?.password, credential?.user].filter(Boolean));
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
  try {
    // Service worker escaparia da trava abaixo.
    const context = await browser.newContext({ serviceWorkers: "block", viewport: viewports.computador });
    // loggingIn cobre a tela de login inteira; loginOpen, o único envio da senha.
    let loggingIn = false;
    let loginOpen = false;
    let loginRequest;
    let blocked = [];
    let problems = [];
    const isRead = (method) => ["GET", "HEAD", "OPTIONS"].includes(method);
    // O servidor costuma ignorar caixa e percent-encoding: o blockGet também.
    const heldRead = (url) => (config.blockGet ?? []).some((pattern) => [url, decode(url)].some((form) => new RegExp(pattern, "i").test(form)));
    // Formulário enviado por GET leva a senha no endereço.
    const leaks = (url) => Boolean(credential?.password) && decode(url.replaceAll("+", " ")).includes(credential.password);
    // Sem origem explícita na regex, a senha só vai para o próprio app.
    const isLogin = (method, url) =>
      loginOpen && method === "POST" && matches([login.request], url) && (new URL(url).origin === base.origin || login.request.startsWith("^http"));
    const allowed = (method, url) => {
      if (leaks(url)) return false;
      if (isRead(method)) return !heldRead(url);
      return matches(config.allowWrite, url) || (method === "POST" && matches(config.allowPost, url)) || isLogin(method, url);
    };
    const block = (route, method, url) => {
      blocked.push(`${method} ${new URL(url).pathname}`);
      return route.abort("blockedbyclient");
    };
    // O Playwright não devolve à trava o pedido que segue um redirecionamento: cada salto é seguido aqui.
    const guard = async (route) => {
      const request = route.request();
      let url = request.url();
      let method = request.method();
      // Durante o login, a página não troca de endereço.
      const leaves = loggingIn && request.isNavigationRequest() && request.frame() === page.mainFrame() && new URL(url).origin !== base.origin;
      if ((leaves && !isLogin(method, url)) || !allowed(method, url)) return block(route, method, url);
      if (isLogin(method, url)) {
        loginRequest = request;
        loginOpen = false;
      }
      // Leitura só pode escapar por redirecionamento se existir blockGet.
      if (isRead(method) && !config.blockGet?.length) return route.continue();
      // Fluxo sem fim não dá para buscar aqui.
      if (request.resourceType() === "eventsource") return block(route, method, url);
      const headers = { ...request.headers() };
      const wrote = !isRead(method);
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
        if (wrote) {
          delete headers["content-type"];
          delete headers["content-length"];
        }
        if (request.isNavigationRequest()) {
          const target = JSON.stringify(url).replaceAll("<", "\\u003c");
          return route.fulfill({ contentType: "text/html", body: `<script>location.replace(${target})</script>` });
        }
        response = wrote
          ? await context.request.fetch(url, { method, headers, maxRedirects: 0 })
          : await route.fetch({ url, method, headers, maxRedirects: 0 });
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
    // Caminhos que saem sem passar pela trava.
    await context.addInitScript(() => {
      // Envio agendado para depois não é interceptado.
      Object.defineProperty(window, "fetchLater", { value: undefined });
      // Sem keepalive e sem sendBeacon, o que a página manda ao sair morre com ela; antes disso a trava vê.
      const send = window.fetch;
      window.fetch = (input, init) => send(input, { ...init, keepalive: false });
      Navigator.prototype.sendBeacon = function (url, body) {
        window.fetch(url, { method: "POST", body, mode: "no-cors" }).catch(() => {});
        return true;
      };
      // Uma janela nova em branco não recebe nada disto: a página não pode ficar com a referência.
      const open = window.open.bind(window);
      window.open = (url, target, features) =>
        ["_self", "_top", "_parent"].includes(target) ? open(url, target, features) : open(url, "_blank", [features, "noopener"].filter(Boolean).join(","));
    });
    // O routeWebSocket não alcança estes dois.
    if (!config.allowWebSocket) {
      await context.addInitScript(() => {
        for (const name of ["WebSocketStream", "WebTransport"]) Object.defineProperty(window, name, { value: undefined });
      });
    }
    // Sem connectToServer, a página conversa com um socket de mentira.
    if (!config.allowWebSocket) {
      // Conexão barrada também conta: a tela pode ficar esperando um dado que só viria por ela.
      await context.routeWebSocket(/.*/, (socket) => {
        blocked.push(`WEBSOCKET ${new URL(socket.url()).pathname}`);
        socket.onMessage(() => {});
      });
    }

    context.on("page", (tab) => {
      // Recusar o "sair da página?" impediria de abrir a próxima tela.
      tab.on("dialog", (dialog) => (dialog.type() === "beforeunload" ? dialog.accept() : dialog.dismiss()).catch(() => {}));
      tab.on("pageerror", (error) => problems.push(`erro de JavaScript: ${clean(error.message)}`));
    });
    const page = await context.newPage();
    for (const selector of config.dismiss ?? []) {
      const button = page.locator(selector).first();
      await page.addLocatorHandler(button, () => button.click());
    }
    // Vale para qualquer origem: a API que a tela usa costuma ficar em outro endereço.
    const where = (address) => {
      const url = new URL(address);
      return (url.origin === base.origin ? "" : url.origin) + clean(url.pathname);
    };
    // Pedidos em voo, de todas as abas.
    const pending = new Set();
    context.on("request", (request) => {
      if (!["eventsource", "ping", "websocket"].includes(request.resourceType())) pending.add(request);
    });
    context.on("requestfinished", (request) => pending.delete(request));
    // Espera meio segundo sem nada em voo. O que não termina no prazo vira problema.
    const settle = async () => {
      const deadline = Date.now() + stepTimeout;
      for (let quiet = 0; quiet < 5; quiet = pending.size ? 0 : quiet + 1) {
        if (Date.now() > deadline) {
          for (const request of pending) problems.push(`a rede não parou: ${request.method()} ${where(request.url())}`);
          return;
        }
        await page.waitForTimeout(100);
      }
    };
    // Cada pedido cancelado precisa ter recebido sua própria resposta.
    const answered = new Set();
    const aborted = new Set();
    context.on("response", (response) => {
      answered.add(response.request());
      if (response.status() >= 400) problems.push(`resposta ${response.status()} ${response.request().method()} ${where(response.url())}`);
    });
    context.on("requestfailed", (request) => {
      pending.delete(request);
      const why = request.failure()?.errorText ?? "";
      // Cancelamento é julgado no fim da tela; o que a trava barrou é contado à parte.
      if (/ERR_ABORTED/.test(why) && ["fetch", "xhr"].includes(request.resourceType())) aborted.add(request);
      if (!/ERR_ABORTED|ERR_BLOCKED_BY_CLIENT/.test(why)) problems.push(`sem resposta ${request.method()} ${where(request.url())} (${why})`);
    });
    const requestProblems = () => {
      const found = new Set(problems);
      for (const request of aborted) {
        if (!answered.has(request)) found.add(`pedido cancelado sem resposta: ${request.method()} ${where(request.url())}`);
      }
      return [...found];
    };
    const blockedProblems = () => [...new Set(blocked)].map((entry) => `bloqueado pela trava: ${clean(entry)}`);

    // Erro de sintaxe num seletor é configuração, não tela que falhou.
    const selectors = [
      ...mask,
      ...(config.dismiss ?? []),
      ...(login ? [login.user, login.password, login.submit, login.ok] : []),
      ...config.screens.flatMap((screen) => (screen.steps ?? []).map((step) => step.see ?? step.absent ?? step.click ?? step.min[0]))
    ];
    for (const selector of selectors) {
      await page.locator(selector).count().catch(() => {
        throw new NotChecked(`configuração inválida: seletor inválido ${selector}`);
      });
    }

    let failures = 0;
    if (login) {
      loggingIn = true;
      let entered;
      let accepted;
      try {
        await page.goto(new URL(login.path, base).href);
        if (new URL(page.url()).origin !== base.origin) throw new Error("o login redirecionou para outro endereço");
        await page.locator(login.user).fill(credential.user, { timeout: stepTimeout });
        await page.locator(login.password).fill(credential.password, { timeout: stepTimeout });
        // Se login.ok já está na tela de login, ele não prova que o login entrou.
        if (await page.locator(login.ok).count()) throw new NotChecked(`configuração inválida: login.ok (${login.ok}) já existe antes do envio do login`);
        const submission = context.waitForEvent("response", {
          predicate: (response) => response.request() === loginRequest && response.status() >= 200 && response.status() < 400,
          timeout: stepTimeout
        }).then(() => true, () => false);
        loginOpen = true;
        await page.locator(login.submit).first().click({ timeout: stepTimeout });
        [accepted, entered] = await Promise.all([
          submission,
          page.locator(login.ok).first().waitFor({ state: "visible", timeout: stepTimeout }).then(() => true, () => false)
        ]);
      } catch (error) {
        if (error instanceof NotChecked) throw error;
        // A mensagem do Playwright pode repetir o valor digitado: só a primeira linha.
        const reason = clean(error.message.split("\n")[0]);
        throw new NotChecked(`login não funcionou em ${base.host}: ${reason} ${[...new Set(problems)].join("; ")}`);
      }
      loggingIn = false;
      loginOpen = false;
      if (accepted && entered) await settle();
      const found = [...requestProblems(), ...blockedProblems()];
      if (!accepted) found.unshift("o POST autorizado de login não teve resposta de sucesso");
      else if (!entered) found.unshift("login.ok não apareceu depois do envio");
      if (found.length) failures++;
      console.log(`${found.length ? "FALHOU" : "passou"}  login em ${base.host}`);
      for (const problem of found) console.log(`    - ${problem}`);
      if (!accepted || !entered) return 1;
    }

    const out = join(resolve(args.out ?? join(tmpdir(), "conferir-telas")), hostName, new Date().toISOString().replace(/[:.]/g, "-"));
    let uncheckedPrints = 0;
    let checked = 0;
    for (const [device, viewport] of Object.entries(viewports)) {
      await page.setViewportSize(viewport);
      for (const screen of screens) {
        if (screen.only && screen.only !== device) continue;
        // Encerra o que a tela anterior ainda estava buscando.
        for (const tab of context.pages()) if (tab !== page) await tab.close();
        await page.goto("about:blank");
        pending.clear();
        answered.clear();
        aborted.clear();
        problems = [];
        // Falha de passo ou de destino: o ignore não alcança.
        const broken = [];
        blocked = [];
        const target = new URL(screen.path, base);
        checked++;
        const landing = () => {
          const url = new URL(page.url());
          const at = url.origin === base.origin ? url.pathname : url.origin + url.pathname;
          if (at !== target.pathname && at !== screen.landsOn) throw new Error(`foi parar em ${at}`);
        };
        try {
          // Sem a página não há o que conferir: app fora do ar não é tela que falhou.
          await page.goto(target.href, { timeout: 30_000 }).catch((error) => {
            throw new NotChecked(`não abri ${clean(target.pathname)} em ${base.host}: ${clean(error.message.split("\n")[0])}`);
          });
          await settle();
          // Uma SPA pode desviar um pouco depois de a rede parar.
          await page.waitForTimeout(1_500);
          landing();
          // O addLocatorHandler só dispara em clique: o que já está na tela é fechado aqui.
          for (const selector of config.dismiss ?? []) {
            const button = page.locator(selector).filter({ visible: true }).first();
            if (await button.count()) await button.click({ timeout: 2_000 }).catch(() => {});
          }
          for (const step of screen.steps ?? []) await runStep(page, step, stepTimeout, settle);
          await settle();
          landing();
          const text = await page.evaluate(inspectPage);
          if (text < 10) problems.push("tela vazia");
          const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          if (device === "celular" && extra > 1) problems.push(`tela ${extra}px mais larga que o celular`);
        } catch (error) {
          if (error instanceof NotChecked) throw error;
          broken.push(clean(error.message.split("\n")[0]));
        }
        // Tela que lê por POST passaria vazia: o bloqueio reprova. O ignore não o esconde.
        const found = [...broken, ...requestProblems().filter((problem) => !matches(config.ignore, problem)), ...blockedProblems()];
        let printStatus;
        let printProblem;
        try {
          if (found.length || args.prints) {
            mkdirSync(out, { recursive: true });
            const file = join(out, `${device}-${fileName(screen.name)}.png`);
            await takePrint(page, file, mask, secrets);
            printStatus = `print: ${file}`;
          } else {
            await checkShadow(page);
          }
        } catch (error) {
          if (error instanceof PersonalVisible) found.push(error.message);
          else printProblem = error instanceof PrintNotChecked ? error.message : clean(error.message.split("\n")[0]);
        }
        const failed = found.length > 0;
        if (failed) failures++;
        if (printProblem) uncheckedPrints++;
        let status = "passou";
        if (printProblem) status = "NÃO CONFERIDO";
        if (failed) status = "FALHOU";
        console.log(`${status}  ${device}  ${screen.name}${!failed && printProblem ? `: print: ${printProblem}` : ""}`);
        for (const problem of found) console.log(`    - ${problem}`);
        if (failed && printProblem) console.log(`    NÃO CONFERIDO: print: ${printProblem}`);
        if (printStatus) console.log(`    ${printStatus}`);
      }
    }
    if (!checked) throw new NotChecked("nenhuma tela foi executada");
    if (failures) console.log(`\n${failures} falha(s) em ${base.host}.`);
    if (uncheckedPrints) console.log(`\n${uncheckedPrints} print(s) sem conferir em ${base.host}.`);
    if (!failures && !uncheckedPrints) console.log(`\nTodas as telas passaram em ${base.host}.`);
    if (failures) return 1;
    if (uncheckedPrints) return 2;
    return 0;
  } finally {
    await browser.close();
  }
}

// O que escapar de um callback também é "não conferido", nunca "falhou".
for (const event of ["uncaughtException", "unhandledRejection"]) {
  process.on(event, (error) => {
    console.log(`NÃO CONFERIDO: ${clean(error?.message ?? error)}`);
    process.exit(2);
  });
}

try {
  process.exitCode = await main();
} catch (error) {
  console.log(`NÃO CONFERIDO: ${error instanceof NotChecked ? error.message : clean(error.message)}`);
  process.exitCode = 2;
}
