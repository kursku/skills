// Autoteste: site falso local. Uso: node test-conferir.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const hits = [];
const pages = {
  "/ok": `<h1>Pedidos</h1><ul><li class=row>A</li><li class=row>B</li></ul><button id=abrir onclick="document.querySelector('#p').hidden=false">Abrir</button><div id=p hidden>Painel aberto</div>`,
  "/grava": `<h1>Tela que grava ao abrir sozinha</h1><script>
    fetch('/api/gravar',{method:'POST'}).catch(()=>{});fetch('/api/apagar',{method:'DELETE'}).catch(()=>{});
    navigator.sendBeacon('/api/beacon','x');fetch('/api/entrar',{method:'POST'}).catch(()=>{});fetch('/pdf/1').catch(()=>{});
    const f=document.createElement('form');f.method='post';f.action='/api/form';f.target='i';document.body.append(f);
    const i=document.createElement('iframe');i.name='i';document.body.append(i);f.submit();</script>`,
  "/api500": `<h1>Tela com consulta que falha</h1><script>fetch('/api/quebrada?cpf=11122233344')</script>`,
  "/excecao": `<h1>Tela com erro de JavaScript</h1><script>throw new Error('falhou para maria@teste.local 111.222.333-44')</script>`,
  "/tarde": `<h1>Erro que chega depois</h1><p class=erro hidden>x</p><div id=e></div><script>fetch("/lento").then(()=>{e.innerHTML="<p class=erro>Falhou ao carregar</p>"})</script>`,
  "/tour": `<h1>Tela com apresentação</h1><button id=abrir onclick="p.hidden=false">Abrir</button><div id=p hidden>Painel aberto</div><div id=tour style="position:fixed;inset:0;background:#fff">Bem-vindo<button onclick="tour.remove()">Pular</button></div>`,
  "/vazia": ``,
  "/larga": `<h1>Tela mais larga que o celular</h1><div style="width:900px">tabela</div>`
};
const server = http.createServer((req, res) => {
  const path = req.url.split("?")[0];
  hits.push(`${req.method} ${path}`);
  const send = (code, body, headers = {}) => res.writeHead(code, { "content-type": "text/html; charset=utf-8", ...headers }).end(body);
  if (path === "/login") return send(200, `<h1>Entrar no sistema</h1><input name=email><input type=password><button onclick="fetch('/api/entrar',{method:'POST',body:JSON.stringify([document.querySelector('[name=email]').value,document.querySelector('[type=password]').value])}).then(r=>{if(r.ok)location.href='/ok'})">Entrar</button>`);
  if (path === "/api/entrar") {
    let body = "";
    req.on("data", (c) => (body += c)).on("end", () => {
      const ok = body.includes("senha-certa");
      send(ok ? 200 : 401, "", ok ? { "set-cookie": "s=1; Path=/" } : {});
    });
    return;
  }
  if (path === "/api/quebrada") return send(500, "erro");
  if (path === "/lento") return setTimeout(() => send(200, "ok"), 600);
  if (path === "/favicon.ico") return send(204);
  if (!(path in pages)) return send(200, "ok");
  if (!req.headers.cookie?.includes("s=1")) return send(302, "", { location: "/login" });
  send(200, `<!doctype html><title>t</title><body>${pages[path]}`);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const baseUrl = `http://127.0.0.1:${server.address().port}`;
const dir = mkdtempSync(join(tmpdir(), "conferir-teste-"));

async function run(config, password = "senha-certa", extra = []) {
  const file = join(dir, "c.json");
  writeFileSync(file, JSON.stringify({ baseUrl, ...config }));
  hits.length = 0;
  const env = { ...process.env, CONFERIR_USER: "robo@teste.local", CONFERIR_PASSWORD: password };
  if (password === null) { delete env.CONFERIR_USER; delete env.CONFERIR_PASSWORD; }
  const child = spawn(process.execPath, [join(here, "conferir.mjs"), "--config", file, "--out", dir, ...extra], { env });
  let out = "";
  child.stdout.on("data", (d) => (out += d));
  child.stderr.on("data", (d) => (out += d));
  const code = await new Promise((r) => child.on("close", r));
  assert.ok(!out.includes("senha-certa") && !out.includes("senha-errada"), "a senha apareceu na saída");
  return { code, out };
}
const login = { path: "/login", user: "[name=email]", password: "[type=password]", submit: "button", request: "/api/entrar$", ok: "h1:has-text('Pedidos')" };
const screen = (path, steps = []) => ({ login, stepTimeout: 1500, screens: [{ name: path, path, steps }] });

try {
  let r = await run(screen("/ok", [{ see: "h1" }, { min: [".row", 2] }, { click: "#abrir" }, { see: "text=Painel aberto" }, { absent: ".erro" }]));
  assert.equal(r.code, 0, r.out);

  r = await run({ ...screen("/tour", [{ click: "#abrir" }, { see: "text=Painel aberto" }]), dismiss: ["button:has-text('Pular')"] });
  assert.equal(r.code, 0, r.out);

  // A trava: nada além do login pode chegar ao servidor, nem o próprio endereço de login depois de entrar.
  r = await run({ ...screen("/grava"), blockGet: ["/pdf/"] });
  const writes = hits.filter((h) => !h.startsWith("GET"));
  assert.deepEqual(writes, ["POST /api/entrar"], `gravação vazou: ${writes}`);
  assert.ok(!hits.includes("GET /pdf/1"), "blockGet não bloqueou");
  assert.match(r.out, /bloquead.*POST \/api\/gravar/i);

  for (const [path, steps, text] of [
    ["/api500", [], /500 GET \/api\/quebrada/],
    ["/excecao", [], /erro de JavaScript/i],
    ["/tarde", [{ see: "h1" }, { absent: ".erro" }], /não deveria aparecer/i],
    ["/tour", [{ click: "#abrir" }], /não consegui clicar/i],
    ["/vazia", [], /vazia/i],
    ["/larga", [], /mais larga/i],
    ["/ok", [{ min: [".row", 3] }], /esperava pelo menos 3.*achei 2/i],
    ["/ok", [{ see: "#nao-existe" }], /não apareceu/i],
    ["/ok", [{ digitar: "x" }], /passo desconhecido/i]
  ]) {
    r = await run(screen(path, steps));
    assert.equal(r.code, 1, `${path}: ${r.out}`);
    assert.match(r.out, text);
    assert.ok(!/maria@teste|111\.222|11122233344/.test(r.out), `dado pessoal na saída: ${r.out}`);
  }
  assert.ok(readdirSync(dir, { recursive: true }).some((f) => String(f).endsWith(".png")), "falha sem print");

  // Não conseguir conferir nunca é "passou".
  r = await run(screen("/ok"), "senha-errada");
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /NÃO CONFERIDO/);
  r = await run(screen("/ok"), null);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /salvar-login\.ps1/);
  r = await run({ screens: [{ name: "Sem login", path: "/ok" }] });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /foi parar em \/login/);
  r = await run({ login: { ...login, path: "http://localhost:1/login" }, screens: [] });
  assert.equal(r.code, 2, r.out);
  console.log("conferir-telas: todos os casos passaram.");
} finally {
  server.close();
}
