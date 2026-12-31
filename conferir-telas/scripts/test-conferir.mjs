// Autoteste: site falso local. Uso: node test-conferir.mjs
import assert from "node:assert/strict";
import { execFileSync, execSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as print from "./print.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const hits = [];
const pages = {
  "/ok": `<h1>Pedidos</h1><ul><li class=row>A</li><li class=row>B</li></ul><button id=abrir onclick="document.querySelector('#p').hidden=false">Abrir</button><div id=p hidden>Painel aberto</div>`,
  "/grava": `<h1>Tela que grava ao abrir sozinha</h1><script>
    fetch('/api/gravar',{method:'POST'}).catch(()=>{});fetch('/api/apagar',{method:'DELETE'}).catch(()=>{});
    navigator.sendBeacon('/api/beacon','x');fetch('/api/entrar',{method:'POST'}).catch(()=>{});fetch('/pdf/1').catch(()=>{});
    </script>`,
  "/form-quadro": `<h1>Formulário em quadro</h1><script>
    const f=document.createElement('form');f.method='post';f.action='/api/form';f.target='i';document.body.append(f);
    const i=document.createElement('iframe');i.name='i';document.body.append(i);f.submit();</script>`,
  "/api500": `<h1>Tela com consulta que falha</h1><script>fetch('/api/quebrada?cpf=11122233344')</script>`,
  "/excecao": `<h1>Tela com erro de JavaScript</h1><script>throw new Error('falhou para maria@teste.local 111.222.333-44')</script>`,
  "/tarde": `<h1>Erro que chega depois</h1><p class=erro hidden>x</p><div id=e></div><script>fetch("/lento").then(()=>{e.innerHTML="<p class=erro>Falhou ao carregar</p>"})</script>`,
  "/tour": `<h1>Tela com apresentação</h1><button id=abrir onclick="p.hidden=false">Abrir</button><div id=p hidden>Painel aberto</div><div id=tour style="position:fixed;inset:0;background:#fff">Bem-vindo<button onclick="tour.remove()">Pular</button></div>`,
  "/vazia": ``,
  "/worker": `<h1>Tela com worker</h1><script>new Worker('/ws.js')</script>`,
  "/worker-blob": `<h1>Tela com worker de blob</h1><script>new Worker(URL.createObjectURL(new Blob(["fetch('"+location.origin+"/api/blob',{method:'POST'})"])))</script>`,
  "/worker-iframe": `<h1>Tela com worker via iframe</h1><script>const i=document.createElement('iframe');document.body.append(i);new i.contentWindow.Worker(location.origin+'/ws.js')</script>`,
  "/shared": `<h1>Tela com SharedWorker</h1><script>new SharedWorker('/sw.js')</script>`,
  "/post307": `<h1>Envio liberado que redireciona</h1><script>fetch('/r307',{method:'POST'})</script>`,
  "/get302": `<h1>Leitura que redireciona</h1><script>fetch('/r302');fetch('/r2x')</script>`,
  "/getok": `<h1>Redirecionamento permitido</h1><div id=o></div><script>fetch('/rok').then(r=>r.text()).then(t=>o.textContent=t)</script>`,
  "/nav-ok": ``,
  "/eco": `<h1>Erro que repete a senha</h1><script>throw new Error('recusada a senha senha-certa do robô')</script>`,
  "/pii-shadow": `<h1>Shadow</h1><div id=a></div><div id=b></div><iframe srcdoc="<p>quadro@teste.local</p>"></iframe><script>
    a.attachShadow({mode:'open'}).innerHTML='<p>(11) 98765-4321</p>'</script>`,
  "/pii-partido": `<h1>Partido</h1><p><span>(11) </span><span>9</span><!-- --><span>8765-4321</span></p><p>maria<!-- -->@<!-- -->teste.local</p>`,
  "/pii-tarde": `<h1>Tarde</h1>`,
  "/pii-acento": `<h1>Acento</h1><p>joão.silva@exemplo.com.br</p><p>123.456.789–09</p><p>José@açaí.com</p>`,
  "/eco-acento": `<h1>Erro com dado acentuado</h1><script>throw new Error('falhou joão.silva@exemplo.com 123.456.789–09')</script>`,
  "/spa": `<h1>Desvio atrasado da SPA</h1><script>setTimeout(()=>history.pushState(0,'','/login'),800)</script>`,
  "/clica-e-sai": `<h1>Clique que leva ao login</h1><button id=sair onclick="history.pushState(0,'','/login')">Sair</button>`,
  "/rpc": `<h1>Tela que lê por POST</h1><script>fetch('/api/rpc',{method:'POST'}).catch(()=>{})</script>`,
  "/wssend": `<h1>Tela que pede dado por WebSocket</h1><script>const s=new WebSocket('ws://'+location.host+'/sock');s.onopen=()=>s.send('assina')</script>`,
  "/pub-spa": `<h1>App</h1><input name=email><input type=password><button onclick="fetch('/api/entrar',{method:'POST',body:JSON.stringify(document.querySelector('[type=password]').value)}).then(r=>{if(r.ok)menu()})">Entrar</button><script>
    function menu(){document.body.insertAdjacentHTML('beforeend','<nav>Menu do painel</nav>')}if(document.cookie.includes('s=1'))menu()</script>`,
  "/metodos": `<h1>Vários métodos</h1><script>for(const method of ['DELETE','PUT','PATCH','POST'])fetch('/api/itens',{method}).catch(()=>{})</script>`,
  "/metrica": `<h1>Tela que manda métrica</h1><script>fetch('/api/metrica',{method:'POST'}).catch(()=>{});fetch('/api/metrica',{method:'PUT'}).catch(()=>{})</script>`,
  "/pub-dup": `<h1>Login que envia demais</h1><input name=email><input type=password><button onclick="entrar()">Entrar</button><script>
    const envia=(url,method)=>fetch(url,{method,body:JSON.stringify(document.querySelector('[type=password]').value)}).catch(()=>{});
    envia('/api/entrar','POST');
    async function entrar(){for(const m of ['DELETE','PUT'])await envia('/api/entrar',m);await envia(window.EXTERNA+'/api/entrar','POST');
    const r=await envia('/api/entrar','POST');await envia('/api/entrar','POST');document.body.insertAdjacentHTML('beforeend','<nav>Menu</nav>')}</script>`,
  "/pub-get": `<h1>Formulário sem method</h1><form action="/entrar-get"><input name=email><input type=password name=senha><button>Entrar</button></form>`,
  "/streams": `<h1>Outros tipos de socket</h1><script>
    if(window.WebSocketStream)new WebSocketStream('ws://'+location.host+'/sock').opened.then(c=>c.writable.getWriter().write('grava'));
    fetch('/tem-'+typeof WebTransport+'-'+typeof WebSocketStream)</script>`,
  "/pdf-variantes": `<h1>PDF escrito de outro jeito</h1><script>fetch('/PDF/1');fetch('/%70df/2')</script>`,
  "/pii-curto": `<h1>Curtos</h1><p>fixo 3456-7890 ok</p><p>cel 987654321 ok</p><p>antigo 34567890 ok</p><p>(11) 98765\u20114321</p>`,
  "/pii-atributos": `<h1>Atributos</h1><input type=button value="Ligar (11) 98765-4321"><input type=submit value="Enviar para maria@teste.local"><input placeholder="123.456.789-00">
    <select><option label="maria@teste.local">x</option></select><img src="/quebrada.png" alt="maria@teste.local">`,
  "/oculto": `<h1>Linhas escondidas</h1><ul hidden><li class=row>A</li></ul>`,
  "/erro-em-6s": `<h1>Erro que demora</h1><div id=e></div><button id=carregar onclick="fetch('/lento6').then(()=>{e.innerHTML='<p class=erro>Falhou ao carregar</p>'})">Carregar</button>`,
  "/pendurada": `<h1>Consulta sem resposta</h1><script>fetch('/pendurado')</script>`,
  "/popup500": `<h1>Abre outra aba</h1><a target=_blank href="/api/quebrada">abrir</a>`,
  "/popup-erro": `<h1>Abre outra aba</h1><a target=_blank href="/excecao">abrir</a>`,
  "/tour-ver": `<h1>Tela com apresentação</h1><div id=tour style="position:fixed;inset:0;background:#fff">Bem-vindo<button onclick="tour.remove();document.body.insertAdjacentHTML('beforeend','<p id=conteudo>Conteúdo</p>')">Pular</button></div>`,
  "/sujo": `<h1>Editor com alteração</h1><button id=editar>Editar</button><script>addEventListener('beforeunload',(e)=>{e.preventDefault();e.returnValue=''})</script>`,
  "/pub-303": `<h1>Login que redireciona</h1><input name=email><input type=password><button onclick="fetch('/api/entrar303',{method:'POST',body:document.querySelector('[type=password]').value}).catch(()=>{}).then(()=>document.body.insertAdjacentHTML('beforeend','<nav>Menu</nav>'))">Entrar</button>`,
  "/saida": `<h1>Envia ao sair</h1><script>addEventListener('pagehide',()=>{navigator.sendBeacon('/api/saida-beacon','x');fetch('/api/saida-keepalive',{method:'POST',keepalive:true,body:'x'});fetch('/api/saida-fetch',{method:'POST',body:'x'});fetch(new Request('/api/saida-request',{method:'POST',keepalive:true,body:'x'}))})</script>`,
  "/depois-do-tempo": `<h1>Envio agendado</h1><script>if(window.fetchLater)fetchLater('/api/later',{method:'POST',body:'x',activateAfter:100})</script>`,
  "/janela": `<h1>Envia por outra janela</h1><script>const p=window.open('about:blank');if(p)p.navigator.sendBeacon(location.origin+'/api/janela','x')</script>`,
  "/so-recebe": `<h1>Só recebe por WebSocket</h1><p id=s>carregando dados</p><script>new WebSocket('ws://'+location.host+'/sock').onmessage=(e)=>s.textContent=e.data</script>`,
  "/desiste": `<h1>App que desiste da consulta</h1><p>carregando dados</p><script>fetch('/pendurado',{signal:AbortSignal.timeout(300)}).catch(()=>{})</script>`,
  "/pii-recarrega": `<h1>Quadro que recarrega</h1><iframe src="/pii-quadro"></iframe>`,
  "/pii-quadro": `<p>ana@exemplo.com</p>`,
  "/larga": `<h1>Tela mais larga que o celular</h1><div style="width:900px">tabela</div>`
};
const server = http.createServer((req, res) => {
  const path = req.url.split("?")[0];
  if (!path.startsWith("/api/entrar")) req.on("data", (c) => c.includes("senha-certa") && hits.push(`VAZOU ${path}`));
  hits.push(`${req.method} ${path}`);
  const send = (code, body, headers = {}) => res.writeHead(code, { "content-type": "text/html; charset=utf-8", ...headers }).end(body);
  if (path === "/api/entrar303") {
    req.resume();
    hits.push(`POST ${path}`);
    return req.on("end", () => send(303, "", { location: `http://127.0.0.1:${api.address().port}/depois`, "set-cookie": "s=1; Path=/" }));
  }
  if (path === "/login") return send(200, `<h1>Entrar no sistema</h1><input name=email><input type=password><button onclick="fetch('/api/entrar',{method:'POST',body:JSON.stringify([document.querySelector('[name=email]').value,document.querySelector('[type=password]').value])}).then(r=>{if(r.ok)location.href='/ok'})">Entrar</button>`);
  if (path === "/api/entrar") {
    let body = "";
    req.on("data", (c) => (body += c)).on("end", () => {
      const ok = body.includes("senha-certa");
      send(ok ? 200 : 401, "", ok ? { "set-cookie": "s=1; Path=/" } : {});
    });
    return;
  }
  const script = (body) => res.writeHead(200, { "content-type": "text/javascript" }).end(body);
  if (path === "/sw.js") return script("fetch('/api/shared',{method:'POST'})");
  if (path === "/ws.js") return script("const s=new WebSocket('ws://'+location.host+'/sock');s.onopen=()=>s.send('grava')");
  if (path === "/r307") return send(307, "", { location: "/api/outra" });
  if (path === "/r302") return send(302, "", { location: "/pdf/1" });
  if (path === "/nav-ok") return send(302, "", { location: "/ok" });
  if (path === "/r2x") return send(302, "", { location: "/r302" });
  if (path === "/rok") return send(302, "", { location: "/dado" });
  if (path === "/lento6") return setTimeout(() => send(200, "ok"), 6_000);
  if (path === "/pendurado") return; // nunca responde
  if (req.url === "/dado?pedido=2") return;
  if (path === "/dado-duplicado" && req.headers["x-pendente"]) return;
  if (path === "/api/quebrada") return send(500, "erro");
  if (path === "/lento") return setTimeout(() => send(200, "ok"), 600);
  if (path === "/favicon.ico") return send(204);
  if (!(path in pages)) return send(200, "ok");
  if (path.startsWith("/pii") || path.startsWith("/pub")) return send(200, `<!doctype html><title>t</title><body>${pages[path]}`);
  if (!req.headers.cookie?.includes("s=1")) return send(302, "", { location: "/login" });
  send(200, `<!doctype html><title>t</title><body>${pages[path]}`);
});
// Qualquer quadro que chegar por WebSocket é uma escrita que passou.
server.on("upgrade", (req, socket) => {
  const accept = crypto.createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  socket.on("data", () => hits.push("WS frame"));
  socket.on("error", () => {});
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const baseUrl = `http://127.0.0.1:${server.address().port}`;
// API em outra origem, e uma porta onde ninguém atende.
const api = http.createServer((req, res) => {
  req.on("data", (c) => c.includes("senha-certa") && hits.push("VAZOU outra origem"));
  if (req.method !== "OPTIONS") hits.push(`EXT ${req.method} ${req.url.split("?")[0]}`);
  if (req.url === "/e500") return res.writeHead(500, { "access-control-allow-origin": "*" }).end("x");
  if (req.url === "/fechado") return res.writeHead(200, { "content-type": "text/html" })
    .end('<div><template shadowrootmode="closed">privado@teste.local</template></div>');
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", "access-control-allow-origin": "*" })
    .end('<h1>Outro endereço</h1><input name=email><input type=password><button>Entrar</button>');
});
await new Promise((r) => api.listen(0, "127.0.0.1", r));
const morto = http.createServer();
await new Promise((r) => morto.listen(0, "127.0.0.1", r));
const foraDoAr = `http://127.0.0.1:${morto.address().port}`;
await new Promise((r) => morto.close(r));
pages["/outra500"] = `<h1>API de outra origem com erro</h1><script>fetch('http://127.0.0.1:${api.address().port}/e500')</script>`;
pages["/apifora"] = `<h1>API de outra origem fora do ar</h1><script>fetch('${foraDoAr}/x').catch(()=>{})</script>`;
const dir = mkdtempSync(join(tmpdir(), "conferir-teste-"));

async function run(config, password = "senha-certa", extra = [], user = "robo@teste.local") {
  const file = join(dir, "c.json");
  writeFileSync(file, JSON.stringify({ baseUrl, ...config }));
  hits.length = 0;
  const env = { ...process.env, LOCALAPPDATA: dir, CONFERIR_USER: user, CONFERIR_PASSWORD: password };
  if (password === null) { delete env.CONFERIR_USER; delete env.CONFERIR_PASSWORD; }
  const child = spawn(process.execPath, [join(here, "conferir.mjs"), "--config", file, "--out", dir, ...extra], { env });
  let out = "";
  child.stdout.on("data", (d) => (out += d));
  child.stderr.on("data", (d) => (out += d));
  const relogio = setTimeout(() => child.kill(), 60_000);
  const code = await new Promise((r) => child.on("close", r));
  clearTimeout(relogio);
  assert.ok(!out.includes("senha-certa") && !out.includes("senha-errada"), "a senha apareceu na saída");
  return { code, out };
}
const login = { path: "/login", user: "[name=email]", password: "[type=password]", submit: "button", request: "/api/entrar$", ok: "h1:has-text('Pedidos')" };
const screen = (path, steps = []) => ({ login, stepTimeout: 1500, screens: [{ name: path, path, steps }] });

const falhas = [];
async function caso(nome, fn) {
  if (process.env.CASO && !new RegExp(`^(${process.env.CASO}) `).test(nome)) return;
  try {
    await fn();
    console.log(`verde ${nome}`);
  } catch (error) {
    if (error.code === "ENOENT" && error.path === "pwsh") {
      console.log(`pulado ${nome}: pwsh indisponível`);
      return;
    }
    falhas.push(nome);
    console.log(`VERMELHO ${nome}\n  ${error.message.split("\n").slice(0, 8).join("\n  ")}`);
  }
}
const escritas = () => hits.filter((h) => !h.startsWith("GET") && h !== "POST /api/entrar");

try {
  const ps1 = readFileSync(join(here, "salvar-login.ps1"), "utf8");
  await caso("URL do login aceita HTTPS ou HTTP local e rejeita credenciais", () => {
    // Execute só a validação de URL, entre a guarda de plataforma e o acesso ao disco.
    const validation = ps1.match(/^if \(\[Environment\]::OSVersion\.Platform[^\r\n]+\r?\n([\s\S]*?)^\$dir = /m);
    assert.ok(validation, "validação isolada de salvar-login.ps1");
    const addresses = [
      ["ftp://localhost", false],
      ["file://localhost", false],
      ["https://conta:exemplo@example.invalid", false],
      ["https://conta@example.invalid", false],
      ["https:foo", false],
      ["http://example.invalid", false],
      ["https://example.invalid", true],
      ["http://localhost", true],
      ["http://127.0.0.1", true],
      ["http://[::1]", true]
    ];
    const validate = `
      $ErrorActionPreference = 'Stop'
      function Test-Address([uri]$Url) {
        ${validation[1]}
      }
      foreach ($address in (ConvertFrom-Json $env:CONFERIR_TEST_URLS)) {
        try { Test-Address $address; 'accepted' } catch { 'rejected' }
      }
    `;
    const results = execFileSync("pwsh", ["-NoProfile", "-EncodedCommand", Buffer.from(validate, "utf16le").toString("base64")], {
      encoding: "utf8",
      env: { ...process.env, CONFERIR_TEST_URLS: JSON.stringify(addresses.map(([address]) => address)) }
    }).trim().split(/\r?\n/);
    assert.equal(results.length, addresses.length);
    for (const [index, [address, accepted]] of addresses.entries()) {
      assert.equal(results[index], accepted ? "accepted" : "rejected", address);
    }
  });

  await caso("0 base", async () => {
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

  // A navegação bloqueada deixa o quadro com a origem opaca da página de erro do navegador.
  r = await run(screen("/form-quadro"));
  assert.deepEqual(hits.filter((h) => !h.startsWith("GET")), ["POST /api/entrar"]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /bloqueado pela trava: POST \/api\/form/);
  assert.match(r.out, /NÃO CONFERIDO.*outra origem/);

  for (const [path, steps, text] of [
    ["/api500", [], /500 GET \/api\/quebrada/],
    ["/excecao", [], /erro de JavaScript/i],
    ["/tarde", [{ see: "h1" }, { absent: ".erro" }], /não deveria aparecer/i],
    ["/tour", [{ click: "#abrir" }], /não consegui clicar/i],
    ["/vazia", [], /vazia/i],
    ["/larga", [], /mais larga/i],
    ["/ok", [{ min: [".row", 3] }], /esperava pelo menos 3.*achei 2/i],
    ["/ok", [{ see: "#nao-existe" }], /não apareceu/i]
  ]) {
    r = await run(screen(path, steps));
    assert.equal(r.code, 1, `${path}: ${r.out}`);
    assert.match(r.out, text);
    assert.ok(!/maria@teste|111\.222|11122233344/.test(r.out), `dado pessoal na saída: ${r.out}`);
  }
  assert.ok(readdirSync(dir, { recursive: true }).some((f) => String(f).endsWith(".png")), "falha sem print");

  // Não conseguir conferir nunca é "passou".
  r = await run(screen("/ok"), "senha-errada");
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FALHOU +login/);
  r = await run({ screens: [{ name: "Sem login", path: "/ok" }] });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /foi parar em \/login/);
  r = await run({ login: { ...login, path: "http://localhost:1/login" }, screens: [] });
  assert.equal(r.code, 2, r.out);
  });

  await caso("R4 credencial ausente", async () => {
    const r = await run(screen("/ok"), null);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, process.platform === "win32" ? /salvar-login\.ps1/ : /o login salvo só existe no Windows/);
  });

  // Escrita que escapava da trava (achados 1-4).
  for (const [nome, path] of [["1 worker", "/worker"], ["1 worker de blob", "/worker-blob"], ["1 worker via iframe", "/worker-iframe"], ["2 SharedWorker", "/shared"]]) {
    await caso(nome, async () => {
      await run(screen(path, [{ see: "h1" }]));
      assert.deepEqual(escritas(), [], "gravação vazou");
    });
  }
  await caso("3 login sem request", async () => {
    const { request, ...semRequest } = login;
    const r = await run({ ...screen("/ok"), login: semRequest });
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /login\.request/);
    assert.deepEqual(hits, [], "não podia nem abrir o app");
  });
  await caso("4 POST liberado com 307", async () => {
    await run({ ...screen("/post307"), allowPost: ["/r307$"] });
    assert.deepEqual([...new Set(escritas())], ["POST /r307"]);
  });
  await caso("4 GET com 302 para blockGet", async () => {
    await run({ ...screen("/get302"), blockGet: ["/pdf/"] });
    assert.ok(!hits.includes("GET /pdf/1"), `blockGet furado: ${hits}`);
  });
  await caso("4 navegação com 302 para blockGet", async () => {
    await run({ ...screen("/r302"), blockGet: ["/pdf/"] });
    assert.ok(!hits.includes("GET /pdf/1"), `blockGet furado: ${hits}`);
  });
  await caso("4 redirecionamento permitido segue", async () => {
    const r = await run({ ...screen("/getok", [{ see: "text=ok" }]), blockGet: ["/pdf/"] });
    assert.equal(r.code, 0, r.out);
  });

  await caso("4 navegação permitida segue", async () => {
    const r = await run({ ...screen("/ok"), screens: [{ name: "n", path: "/nav-ok", landsOn: "/ok", steps: [{ see: "text=Pedidos" }] }], blockGet: ["/pdf/"] });
    assert.equal(r.code, 0, r.out);
  });

  // Credencial (achados 5-7).
  await caso("5 nenhum script imprime a senha salva", async () => {
    assert.doesNotMatch(ps1, /\$Ler|GetNetworkCredential|Import-Clixml/);
  });
  await caso("5 login salvo ainda é lido", async () => {
    if (process.platform !== "win32") return;
    // Credencial falsa, num LOCALAPPDATA falso.
    const file = join(dir, "conferir-telas", `127.0.0.1-${server.address().port}.xml`);
    mkdirSync(join(dir, "conferir-telas"), { recursive: true });
    execFileSync("pwsh", ["-NoProfile", "-Command", "[pscredential]::new('robo@teste.local', (ConvertTo-SecureString 'senha-certa' -AsPlainText -Force)) | Export-Clixml -LiteralPath $env:ARQ"], { env: { ...process.env, ARQ: file } });
    const r = await run(screen("/ok"), null);
    rmSync(file);
    assert.equal(r.code, 0, r.out);
  });
  await caso("6 senha em erro do app", async () => {
    const r = await run(screen("/eco"));
    assert.equal(r.code, 1, r.out);
  });
  await caso("7 só no Windows", async () => {
    const guard = ps1.indexOf("Win32NT");
    assert.ok(guard > 0 && guard < ps1.indexOf("Read-Host"), "não recusa outra plataforma antes de pedir a senha");
  });

  // Dado pessoal no print (achados 8-11): confere o que está na página no instante da captura.
  // Mesma ordem do conferir.mjs: o Playwright do projeto e, se faltar, o global.
  const loadPlaywright = () => {
    try {
      return createRequire(join(process.cwd(), "package.json"))("playwright");
    } catch {
      return createRequire(join(execSync("npm root -g", { encoding: "utf8" }).trim(), "x.js"))("playwright");
    }
  };
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
  const textoDaPagina = async (page) => {
    let all = "";
    for (const frame of page.frames()) {
      all += await frame.evaluate(() => {
        const read = (root) => [...root.childNodes].map((n) => (n.nodeType === 3 ? n.data : n.nodeName === "SCRIPT" ? "" : read(n))).join("") + (root.shadowRoot ? read(root.shadowRoot) : "");
        return read(document.body);
      });
    }
    return all;
  };
  async function naCaptura(path, antes, ler, aposMascara) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(baseUrl + path);
    if (aposMascara) {
      const frame = page.frames().at(-1);
      const evaluate = frame.evaluate.bind(frame);
      let covered = false;
      frame.evaluate = async (...args) => {
        if (args[1]?.patterns && covered) assert.fail("tentou cobrir o quadro de novo");
        const result = await evaluate(...args);
        if (args[1]?.patterns) {
          covered = true;
          await page.evaluate(aposMascara);
        }
        return result;
      };
    }
    const shot = page.screenshot.bind(page);
    let seen;
    page.screenshot = async (options) => {
      if (antes) await page.evaluate(antes);
      seen = ler ? await page.evaluate(ler) : await textoDaPagina(page);
      return shot(options);
    };
    try {
      await print.takePrint(page, join(dir, "p.png"), []);
      return seen;
    } finally {
      await context.close();
    }
  }
  const semDado = (seen) => assert.doesNotMatch(seen, /98765|@teste|@exemplo|@açaí|456\.789/);
  await caso("8 shadow DOM e iframe", async () => semDado(await naCaptura("/pii-shadow")));
  await caso("9 dado partido em vários nós", async () => semDado(await naCaptura("/pii-partido")));
  await caso("10 conteúdo que chega depois da máscara", async () =>
    semDado(await naCaptura("/pii-tarde", () => document.body.insertAdjacentHTML("beforeend", "<p>11 98765-4321</p>")))
  );
  await caso("11 acento e travessão", async () => semDado(await naCaptura("/pii-acento")));
  await caso("11 acento e travessão na saída", async () => {
    const r = await run(screen("/eco-acento"));
    assert.match(r.out, /falhou \[e-mail\] \[número\]/);
  });
  await caso("R5 telefone de 8 e 9 dígitos", async () => {
    assert.doesNotMatch(await naCaptura("/pii-curto"), /3456|98765|4321/);
  });
  await caso("R5 atributos", async () => {
    const visivel = () =>
      [...document.querySelectorAll("input,option,img")]
        .map((e) => [e.value, e.getAttribute("placeholder"), e.getAttribute("label"), e.getAttribute("alt")].join(" "))
        .join(" ");
    assert.doesNotMatch(await naCaptura("/pii-atributos", null, visivel), /98765|@teste|456\.789/);
  });
  await caso("R9 sem print se o quadro trocar no meio", async () => {
    await assert.rejects(
      naCaptura("/pii-recarrega", () => new Promise((done) => {
        const frame = document.querySelector("iframe");
        frame.onload = () => done();
        frame.contentWindow.location.reload();
      })),
      /mudou durante o print/
    );
  });
  await caso("H3 telefone gerado pelo marcador da lista", async () => {
    pages["/pii-marcador"] = `<h1>Contatos</h1><ul><li>Contato</li></ul><style>li::marker{content:"(11) 98765-4321 "}</style>`;
    semDado(await naCaptura("/pii-marcador", null, () => {
      const item = document.querySelector("li");
      return getComputedStyle(item).visibility === "visible" ? getComputedStyle(item, "::marker").content : "";
    }));
  });
  await caso("R4 pseudo-elementos de html e body", async () => {
    for (const selector of ["html::before", "body::after"]) {
      pages["/pii-raiz"] = `<h1>Tela</h1><style>${selector}{content:"raiz@teste.local"}</style>`;
      await assert.rejects(naCaptura("/pii-raiz"), print.PrintNotChecked);
    }
  });
  await caso("R4 shadow root aberto criado durante o print", async () => {
    pages["/pii-shadow-tarde"] = `<h1>Tela</h1><div id=a></div>`;
    semDado(await naCaptura("/pii-shadow-tarde", async () => {
      const open = document.querySelector("#a").attachShadow({ mode: "open" });
      await new Promise((done) => requestAnimationFrame(done));
      open.innerHTML = "<p>aberto@teste.local</p>";
    }));
  });
  const comPrint = (path, name) => run({ screens: [{ name, path, only: "computador" }] }, "senha-certa", ["--prints"]);
  const semArquivo = (name) => assert.ok(!readdirSync(dir, { recursive: true }).some((file) => file.endsWith(`computador-${name}.png`)));
  await caso("R5print body com conteúdo !important reprova sem expor o valor", async () => {
    pages["/pii-important"] = `<h1>Dados de contato</h1><style>body#app::before { content: "ana@example.com" !important }</style>
      <script>document.body.id="app"</script>`;
    const r = await comPrint("/pii-important", "important");
    semArquivo("important");
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /NÃO CONFERIDO.*pseudo-elemento/);
    assert.doesNotMatch(r.out, /ana@|passou/);
  });
  await caso("R5print attr(data-email) definido depois da primeira varredura", async () => {
    pages["/pii-attr"] = `<h1>Contato</h1><span></span><style>span::after{content:attr(data-email)}</style>`;
    const definir = () => {
      document.querySelector("span").dataset.email = "ana@example.com";
    };
    await assert.rejects(naCaptura("/pii-attr", null, null, definir), print.PrintNotChecked);
    await assert.rejects(naCaptura("/pii-attr", definir), print.PrintNotChecked);
  });
  await caso("R5print mudança via CSSOM antes do print impede a captura", async () => {
    pages["/pii-cssom"] = '<h1>Contato</h1><style></style>';
    await assert.rejects(naCaptura("/pii-cssom", null, null, () => {
      document.querySelector("style").sheet.insertRule('body::after{visibility:hidden;content:"ana@example.com"}');
    }), print.PrintNotChecked);
  });
  await caso("R5print pseudo visível em shadow aberto dentro de iframe", async () => {
    pages["/pii-interno"] = `<div id=a></div><script>
      a.attachShadow({mode:"open"}).innerHTML='<style>#x::before{visibility:visible!important;content:"123.456.789-00"}</style><span id=x></span>'
    </script>`;
    pages["/pii-externo"] = '<iframe src="/pii-interno"></iframe>';
    await assert.rejects(naCaptura("/pii-externo"), print.PrintNotChecked);
  });
  await caso("R5print valor de botão alterado durante a captura", async () => {
    pages["/pii-botao"] = '<h1>Contato</h1><input type=checkbox value="98765-4321">';
    await assert.rejects(naCaptura("/pii-botao", () => {
      document.querySelector("input").type = "button";
    }), /dado pessoal visível após a máscara/);
  });
  await caso("R5print texto visível dividido por trecho invisível", async () => {
    pages["/pii-visivel"] = '<p>ana<span hidden>!</span>@example.com</p>';
    await assert.rejects(naCaptura("/pii-visivel"), /dado pessoal visível após a máscara/);
  });
  await caso("R7pseudo ::before fixo em caixa de tamanho zero impede o print", async () => {
    pages["/pii-fixo"] = `<h1>Dados de contato</h1><div></div>
      <style>div{width:0;height:0}div::before{position:fixed;visibility:visible;content:"ana@teste.local"}</style>`;
    const r = await comPrint("/pii-fixo", "fixo");
    semArquivo("fixo");
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /NÃO CONFERIDO.*pseudo-elemento/);
    assert.doesNotMatch(r.out, /ana@/);
  });
  await caso("R7pseudo ::after oculto impede o print", async () => {
    pages["/pii-oculta"] = '<h1>Contatos</h1><span hidden></span><style>span::after{content:"oculto@teste.local"}</style>';
    await assert.rejects(naCaptura("/pii-oculta"), print.PrintNotChecked);
  });
  await caso("R7frame iframe que navega após a máscara impede a captura", async () => {
    await assert.rejects(naCaptura("/pii-recarrega", () => { throw new Error("chegou ao print"); }, null, () =>
      new Promise((done) => {
        const frame = document.querySelector("iframe");
        frame.onload = () => done();
        frame.contentWindow.location.reload();
      })
    ), /quadro sem máscara/);
  });
  await caso("R7frame iframe criado após a máscara impede o print", async () => {
    await assert.rejects(naCaptura("/pii-tarde", null, null, () => {
      const frame = document.createElement("iframe");
      document.body.append(frame);
      frame.contentDocument.body.textContent = "tarde@teste.local";
    }), /quadro sem máscara/);
  });
  await caso("R6frame quadro sem corpo impede o print", async () => {
    pages["/pii-xml"] = '<h1>Componente externo</h1><iframe src="data:application/xml,%3Cdoc/%3E"></iframe>';
    const r = await comPrint("/pii-xml", "xml");
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /NÃO CONFERIDO.*quadro/);
    semArquivo("xml");
  });
  await caso("R7origem iframe em outra porta impede o print mesmo sem raiz fechada", async () => {
    pages["/pii-porta"] = `<h1>Dados de contato</h1><iframe src="http://127.0.0.1:${api.address().port}/aberto"></iframe>`;
    const r = await comPrint("/pii-porta", "porta");
    semArquivo("porta");
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /NÃO CONFERIDO.*outra origem/);
  });
  await caso("R7origem iframe de outro site com raiz fechada impede o print", async () => {
    pages["/pii-outra"] = `<h1>Dados de contato</h1><iframe src="http://localhost:${api.address().port}/fechado"></iframe>`;
    const r = await comPrint("/pii-outra", "outra");
    assert.ok(hits.includes("EXT GET /fechado"));
    semArquivo("outra");
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /NÃO CONFERIDO.*outra origem/);
  });
  await caso("R6shadow raiz fechada declarativa impede o print", async () => {
    pages["/pii-ssr"] = '<h1>Componente privado</h1><div><template shadowrootmode="closed">privado@teste.local</template></div>';
    const r = await comPrint("/pii-ssr", "ssr");
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /NÃO CONFERIDO.*shadow root fechado/);
    semArquivo("ssr");
  });
  await caso("R5shadow raiz fechada continua fechada e impede o print", async () => {
    pages["/pii-fechada"] = `<h1>Componente privado</h1><div id=a></div><script>
      a.attachShadow({mode:"closed"}).textContent="privado@teste.local";
      if (a.shadowRoot) throw new Error("raiz aberta indevidamente");
    </script>`;
    const r = await comPrint("/pii-fechada", "fechada");
    assert.doesNotMatch(r.out, /indevidamente|privado@/);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /NÃO CONFERIDO.*shadow root fechado/);
    semArquivo("fechada");
  });
  await caso("R5shadow raiz fechada criada durante a captura descarta a imagem", async () => {
    await assert.rejects(naCaptura("/pii-tarde", () => {
      document.body.appendChild(document.createElement("div")).attachShadow({ mode: "closed" });
    }), /shadow root fechado/);
  });
  await browser.close();

  // Falso "passou" (achados 12-17).
  const naoConferido = async (config, texto, password) => {
    const r = await run(config, password);
    assert.equal(r.code, 2, r.out);
    if (texto) assert.match(r.out, texto);
  };
  const reprova = async (config, texto) => {
    const r = await run(config);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, texto);
  };
  const tela = (extra) => ({ login, stepTimeout: 1500, screens: [{ name: "t", path: "/ok", ...extra }] });
  await caso("12 only com erro de digitação", () => naoConferido(tela({ only: "celuar" }), /only/));
  await caso("13 500 de outra origem", () => reprova(screen("/outra500"), /500 GET .*\/e500/));
  await caso("13 API fora do ar", () => reprova(screen("/apifora"), /sem resposta GET/));
  await caso("14 desvio atrasado", () => reprova(screen("/spa"), /foi parar em \/login/));
  await caso("14 desvio depois de um passo", () => reprova(screen("/clica-e-sai", [{ click: "#sair" }]), /foi parar em \/login/));
  await caso("15 login.ok que já existe no login", async () => {
    await naoConferido({ ...screen("/ok"), login: { ...login, ok: "h1" } }, /já existe antes/);
    assert.ok(!hits.includes("POST /api/entrar"), "enviou a senha com configuração errada");
  });
  await caso("16 tela sem path", () => naoConferido(tela({ path: undefined }), /path/));
  await caso("16 steps escrito errado", () => naoConferido(tela({ stpes: [{ see: "#x" }] }), /stpes/));
  await caso("16 passo desconhecido", () => naoConferido(tela({ steps: [{ digitar: "x" }] }), /passo desconhecido/));
  await caso("16 campo desconhecido na raiz", () => naoConferido({ ...screen("/ok"), blockget: ["/pdf/"] }, /blockget/));
  await caso("17 bloqueio reprova", () => reprova(screen("/rpc"), /bloqueado pela trava: POST \/api\/rpc/));
  await caso("17 envio por WebSocket reprova", () => reprova(screen("/wssend"), /bloqueado pela trava: WEBSOCKET/));
  await caso("R2 allowBlocked deixou de existir", () => naoConferido(tela({ allowBlocked: true }), /allowBlocked/));

  // Robustez (achados 18-19): não conseguir conferir sai 2, nunca 1 nem 0.
  for (const [nome, extra, texto] of [
    ["18 regex inválida em blockGet", { blockGet: ["["] }, /blockGet/],
    ["18 allowPost como texto", { allowPost: "[" }, /allowPost/],
    ["18 regex inválida em ignore", { ignore: ["("] }, /ignore/],
    ["18 regex inválida em login.request", { login: { ...login, request: "(" } }, /login\.request/],
    ["18 mask como texto", { mask: ".nome" }, /mask/],
    ["18 stepTimeout como texto", { stepTimeout: "rápido" }, /stepTimeout/]
  ]) {
    await caso(nome, async () => {
      await naoConferido({ ...screen("/ok"), ...extra }, texto);
      assert.deepEqual(hits, [], "não podia nem abrir o app");
    });
  }
  await caso("18 opção desconhecida", async () => {
    const r = await run(screen("/ok"), "senha-certa", ["--soo", "x"]);
    assert.equal(r.code, 2, r.out);
  });
  await caso("19 app fora do ar, sem login", () => naoConferido({ baseUrl: foraDoAr, screens: [{ name: "t", path: "/ok" }] }, /NÃO CONFERIDO/));
  await caso("19 app fora do ar, com blockGet", () => naoConferido({ baseUrl: foraDoAr, blockGet: ["/pdf/"], screens: [{ name: "t", path: "/ok" }] }, /NÃO CONFERIDO/));
  await caso("19 app fora do ar, com login", () => naoConferido({ ...screen("/ok"), baseUrl: foraDoAr }, /NÃO CONFERIDO/));

  // Rodada 2: login.ok ausente antes do envio, presente depois.
  const spa = { ...login, path: "/pub-spa", ok: "nav" };
  await caso("R1 SPA que fica na mesma rota", async () => {
    const r = await run({ login: spa, stepTimeout: 1500, screens: [{ name: "painel", path: "/pub-spa", steps: [{ see: "nav" }] }] });
    assert.equal(r.code, 0, r.out);
  });
  await caso("R1 SPA com senha errada falha", async () => {
    const r = await run({ login: spa, stepTimeout: 1500, screens: [{ name: "painel", path: "/pub-spa" }] }, "senha-errada");
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /FALHOU +login/);
  });
  await caso("R2 allowPost libera só POST", async () => {
    await run({ ...screen("/metodos"), allowPost: ["/api/itens$"] });
    assert.deepEqual([...new Set(escritas())], ["POST /api/itens"]);
  });
  await caso("R2 allowWrite deixa passar só o listado", async () => {
    let r = await run({ ...screen("/metrica"), allowWrite: ["/api/metrica$"] });
    assert.equal(r.code, 0, r.out);
    assert.deepEqual([...new Set(escritas())].sort(), ["POST /api/metrica", "PUT /api/metrica"]);
    r = await run({ ...screen("/metodos"), allowWrite: ["/api/metrica$"] });
    assert.equal(r.code, 1, r.out);
    assert.deepEqual(escritas(), []);
  });
  // Rodada 2: escrita e senha (agy 2, 3, 7, 9, 10).
  pages["/pub-dup"] = pages["/pub-dup"].replace("window.EXTERNA", `'http://127.0.0.1:${api.address().port}'`);
  pages["/pub-foge"] = `<h1>Login que foge</h1><script>setTimeout(()=>location='http://127.0.0.1:${api.address().port}/externo',100)</script>`;
  await caso("R3 só um POST, na mesma origem, depois do clique", async () => {
    await run({ login: { ...login, path: "/pub-dup", ok: "nav" }, stepTimeout: 1500, screens: [{ name: "t", path: "/ok" }] });
    assert.deepEqual(hits.filter((h) => h.includes("/api/entrar")), ["POST /api/entrar"]);
  });
  await caso("R3 senha não sai na URL", async () => {
    const r = await run({ login: { ...login, path: "/pub-get", ok: "nav" }, stepTimeout: 1500, screens: [{ name: "t", path: "/ok" }] });
    assert.ok(!hits.includes("GET /entrar-get"), `a senha foi na URL: ${hits}`);
    assert.equal(r.code, 1, r.out);
  });
  await caso("R3 login não vai para outra origem", async () => {
    const r = await run({ login: { ...login, path: "/pub-foge", ok: "nav" }, stepTimeout: 1500, screens: [{ name: "t", path: "/ok" }] });
    assert.ok(!hits.some((h) => h.startsWith("EXT")), `saiu do app: ${hits}`);
    assert.equal(r.code, 2, r.out);
  });
  await caso("R3 WebSocketStream e WebTransport desligados", async () => {
    await run(screen("/streams"));
    assert.ok(!hits.includes("WS frame"), "gravou por WebSocketStream");
    assert.ok(hits.includes("GET /tem-undefined-undefined"), `${hits.filter((h) => h.includes("tem-"))}`);
  });
  await caso("R3 blockGet com maiúscula e percent-encoding", async () => {
    await run({ ...screen("/pdf-variantes"), blockGet: ["/pdf/"] });
    assert.ok(!hits.some((h) => /pdf\/|%70df\//i.test(h) && !h.includes("variantes")), `${hits}`);
  });
  // Rodada 2: credencial e endereço (agy 8, 12, 34).
  await caso("R4 usuário e senha escapada fora da saída", async () => {
    pages["/eco2"] = `<h1>Erro que repete o login</h1><script>throw new Error('conferente-sete ' + JSON.stringify('a"b-senha-certa'))</script>`;
    const r = await run(screen("/eco2"), 'a"b-senha-certa', [], "conferente-sete");
    assert.equal(r.code, 1, r.out);
    assert.doesNotMatch(r.out, /conferente-sete|a\\?"b-/);
  });
  await caso("H4 usuário e senha em erro de formulário", async () => {
    const user = "conta de conferência~";
    const password = "cofre +~ senha-certa";
    const encoded = new URLSearchParams({ user, password });
    pages["/eco-formulario"] = `<h1>Falha de validação do formulário</h1><script>throw new Error(${JSON.stringify(String(encoded))})</script>`;
    const r = await run(screen("/eco-formulario"), password, [], user);
    assert.equal(r.code, 1);
    assert.ok(r.out.includes("erro de JavaScript"));
    assert.ok(!r.out.includes(String(encoded).split("&")[0]), "o usuário do formulário apareceu na saída");
  });
  await caso("R4 usuário e senha no endereço", async () => {
    const comSenha = baseUrl.replace("//", "//conta:Segredo!2026@");
    for (const r of [await run({ ...screen("/ok"), baseUrl: comSenha }), await run(screen("/ok"), "senha-certa", ["--url", comSenha])]) {
      assert.equal(r.code, 2, r.out);
      assert.match(r.out, /usuário e senha/);
      assert.doesNotMatch(r.out, /Segredo/);
    }
  });
  for (const endereco of ["file:///C:/Windows/win.ini", "http://app.exemplo.invalid"]) {
    await caso(`R4 recusa ${endereco.split(":")[0]} fora do computador`, () =>
      naoConferido({ baseUrl: endereco, screens: [{ name: "t", path: "/ok" }] }, /https/)
    );
  }
  await caso("R4 IPv6 tira print", async () => {
    const v6 = http.createServer((req, res) => res.writeHead(200, { "content-type": "text/html" }).end("<body></body>"));
    await new Promise((r) => v6.listen(0, "::1", r));
    const r = await run({ baseUrl: `http://[::1]:${v6.address().port}`, screens: [{ name: "v6", path: "/x" }] });
    v6.closeAllConnections();
    v6.close();
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /print: /);
  });
  // Rodada 2: falso "passou" (agy 19-24, 35).
  await caso("R6 min só conta o que aparece", () => reprova(screen("/oculto", [{ min: [".row", 1] }]), /esperava pelo menos 1/));
  await caso("R6 absent espera a consulta lenta", () =>
    reprova({ ...screen("/erro-em-6s", [{ click: "#carregar" }, { absent: ".erro" }]), stepTimeout: 15000 }, /não deveria aparecer/)
  );
  await caso("R6 consulta sem resposta reprova", () => reprova(screen("/pendurada"), /a rede não parou.*\/pendurado/));
  await caso("R6 desvio para outra origem com o mesmo caminho", async () => {
    pages["/vai-fora"] = `<h1>Manutenção</h1><script>location='http://127.0.0.1:${api.address().port}/vai-fora'</script>`;
    await reprova(screen("/vai-fora"), /foi parar em http/);
  });
  await caso("R6 path com barra invertida", () => naoConferido(tela({ path: "/\\outro.invalid/x" }), /mesmo endereço/));
  await caso("R6 erro HTTP em nova aba", () => reprova(screen("/popup500", [{ click: "a" }]), /500 GET \/api\/quebrada/));
  await caso("R6 erro de JavaScript em nova aba", () => reprova(screen("/popup-erro", [{ click: "a" }]), /erro de JavaScript/));
  await caso("R6 dismiss sem passo click", async () => {
    const r = await run({ ...screen("/tour-ver", [{ see: "#conteudo" }]), dismiss: ["button:has-text('Pular')"] });
    assert.equal(r.code, 0, r.out);
  });
  await caso("R6 login.path de outra origem", () =>
    naoConferido({ ...screen("/ok"), login: { ...login, path: "http://localhost:1/login" } }, /mesmo endereço/)
  );
  // Rodada 2: configuração (agy 4, 25, 27, 29, 30, 32, 33).
  for (const [nome, extra, texto] of [
    ["R7 allowPost vazio", { allowPost: [""] }, /allowPost/],
    ["R7 ignore vazio", { ignore: [""] }, /ignore/],
    ["R7 blockGet null", { blockGet: null }, /blockGet/],
    ["R7 seletor de mask inválido", { mask: ["[x"] }, /seletor inválido/],
    ["R7 seletor de dismiss inválido", { dismiss: ["[x"] }, /seletor inválido/],
    ["R7 seletor de passo inválido", { screens: [{ name: "t", path: "/ok", steps: [{ see: "button:has-text('a'" }] }] }, /seletor inválido/],
    ["R7 nomes que dão o mesmo arquivo", { screens: [{ name: "Pedidos / A", path: "/ok" }, { name: "pedidos - a", path: "/ok" }] }, /mesmo nome/]
  ]) {
    await caso(nome, () => naoConferido({ ...screen("/ok"), ...extra }, texto));
  }
  await caso("R7 --so vazio não confere tudo", async () => {
    const r = await run(screen("/ok"), "senha-certa", ["--so", ""]);
    assert.equal(r.code, 2, r.out);
  });
  for (const [name, config, diagnostic, extra] of [
    ["nome só com espaços", tela({ name: "   " }), /name/],
    ["only como array", tela({ only: ["computador"] }), /only/],
    ["min com terceiro item", tela({ steps: [{ min: [".row", 1, 2] }] }), /min/],
    ["landsOn como número", tela({ landsOn: 42 }), /landsOn/],
    ["seletor inválido em tela fora do filtro", {
      ...tela(), screens: [...tela().screens, { name: "outra", path: "/ok", steps: [{ see: "[x" }] }]
    }, /seletor inválido/, ["--so", "t"]]
  ]) {
    await caso(`H2 ${name}`, async () => {
      const r = await run(config, "senha-certa", extra);
      assert.equal(r.code, 2, r.out);
      assert.match(r.out, diagnostic);
      assert.deepEqual(hits, [], "configuração inválida não pode abrir o app");
    });
  }
  await caso("R7 aviso de alteração não salva não trava a próxima tela", async () => {
    const r = await run({ ...screen("/ok"), screens: [{ name: "a", path: "/sujo", steps: [{ click: "#editar" }] }, { name: "b", path: "/ok" }] });
    assert.equal(r.code, 0, r.out);
  });
  await caso("R7 dismiss em tela sem passo", async () => {
    pages["/tour-mudo"] = `<h1>Tela com apresentação</h1><button id=pular onclick="this.remove();fetch('/api/quebrada')">Pular</button>`;
    await reprova({ ...screen("/tour-mudo"), dismiss: ["#pular"] }, /500 GET \/api\/quebrada/);
  });
  // Achados do review da rodada 2.
  await caso("R9 corpo não segue o redirecionamento", async () => {
    await run({ login: { ...login, path: "/pub-303", request: "/api/entrar303$", ok: "nav" }, stepTimeout: 1500, screens: [{ name: "t", path: "/ok" }] });
    assert.ok(!hits.some((h) => h.startsWith("VAZOU")), `${hits}`);
  });
  await caso("R9 nada é enviado na saída da tela", async () => {
    await run({ ...screen("/saida"), screens: [{ name: "a", path: "/saida" }, { name: "b", path: "/ok" }] });
    assert.deepEqual(escritas(), []);
  });
  for (const [nome, path] of [["R9 fetchLater", "/depois-do-tempo"], ["R9 sendBeacon em janela about:blank", "/janela"]]) {
    await caso(nome, async () => {
      await run(screen(path));
      assert.deepEqual(escritas(), []);
    });
  }
  await caso("R9 login por formulário em outro domínio", async () => {
    const fora = `http://127.0.0.1:${api.address().port}`;
    pages["/pub-form-fora"] = `<h1>Login em outro domínio</h1><form method=post action="${fora}/auth"><input name=email><input type=password name=senha><button>Entrar</button></form>`;
    await run({ login: { ...login, path: "/pub-form-fora", request: `^${fora}/auth$`, ok: "nav" }, stepTimeout: 1500, screens: [{ name: "t", path: "/ok" }] });
    assert.ok(hits.includes("EXT POST /auth"), `${hits}`);
  });
  await caso("R9 ignore não esconde passo que falhou", async () => {
    await reprova({ ...screen("/ok", [{ see: "#analytics" }]), ignore: ["analytics"] }, /não apareceu/);
  });
  await caso("R9 WebSocket barrado aparece mesmo sem envio", () => reprova(screen("/so-recebe"), /bloqueado pela trava: WEBSOCKET/));
  await caso("R9 consulta cancelada pelo app", () => reprova(screen("/desiste"), /cancelado sem resposta.*\/pendurado/));

  pages["/consultas-distintas"] = `<h1>Consulta de dois pedidos</h1><script>
    fetch('/dado?pedido=1');
    fetch('/dado?pedido=2',{signal:AbortSignal.timeout(300)}).catch(()=>{});
  </script>`;
  await caso("H1 consulta cancelada com outra query respondida", () =>
    reprova(screen("/consultas-distintas"), /cancelado sem resposta.*\/dado/)
  );

  pages["/consultas-iguais"] = `<h1>Duas consultas no mesmo endereço</h1><p id=resultado>Carregando</p><script>
    const controller = new AbortController();
    fetch('/dado-duplicado', { headers: { 'X-Pendente': '1' }, signal: controller.signal }).catch(() => {});
    fetch('/dado-duplicado').then(r => r.text()).then(text => {
      resultado.textContent = text;
      controller.abort();
    });
  </script>`;
  await caso("R3 consulta cancelada com outra idêntica respondida", async () => {
    await reprova(screen("/consultas-iguais", [{ see: "#resultado:text-is('ok')" }]), /cancelado sem resposta.*\/dado-duplicado/);
  });

  pages["/pub-login-sem-envio"] = `<h1>Entrar no sistema</h1><input name=email><input type=password>
    <button onclick="document.body.insertAdjacentHTML('beforeend','<nav>Menu</nav>')">Entrar</button>`;
  await caso("H1 menu de login aparece sem envio", () => reprova({
    login: { ...login, path: "/pub-login-sem-envio", ok: "nav" },
    stepTimeout: 1500,
    screens: [{ name: "painel", path: "/pub-login-sem-envio", only: "computador" }]
  }, /FALHOU +login/));

  await caso("R8 login bem-sucedido registra escrita bloqueada e erros", async () => {
    pages["/pub-login-com-erros"] = `${pages["/pub-spa"]}<script>
      fetch('/api/quebrada');fetch('/api/gravar-no-login',{method:'POST'}).catch(()=>{});
      throw new Error('erro no login sintético');</script>`;
    const r = await run({
      ...screen("/ok"),
      login: { ...login, path: "/pub-login-com-erros", ok: "nav" },
      ignore: ["POST /api/gravar-no-login"]
    });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /FALHOU +login[^\n]*\n(?:    - [^\n]*\n)*    - bloqueado pela trava: POST \/api\/gravar-no-login/);
    assert.match(r.out, /resposta 500 GET \/api\/quebrada/);
    assert.match(r.out, /erro de JavaScript: erro no login sintético/);
    assert.match(r.out, /passou +celular +\/ok/);
    assert.ok(!hits.includes("POST /api/gravar-no-login"));
  });

  await caso("R8 tela com texto apenas em shadow DOM aberto", async () => {
    pages["/pub-shadow-texto"] = `<div id=app></div><script>
      app.attachShadow({mode:'open'}).innerHTML='<article></article>';
      app.shadowRoot.querySelector('article').attachShadow({mode:'open'}).innerHTML='<h1>Pedidos no painel</h1>';
      </script>`;
    const r = await run({ screens: [{ name: "shadow", path: "/pub-shadow-texto", only: "computador" }] });
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /passou +computador +shadow/);
  });

  await caso("R8 print não conferido preserva HTTP 500 e continua nas telas seguintes", async () => {
    const quadro = `<iframe src="http://127.0.0.1:${api.address().port}/aberto"></iframe>`;
    pages["/pub-print-incompleto"] = `<h1>Quadro de outro endereço</h1>${quadro}`;
    pages["/pub-print-com-erro"] = `${pages["/api500"]}${quadro}`;
    pages["/pub-print-ok"] = '<h1>Pedidos no painel</h1>';
    const screens = [
      { name: "incompleto", path: "/pub-print-incompleto", only: "computador" },
      { name: "erro", path: "/pub-print-com-erro", only: "computador" },
      { name: "painel", path: "/pub-print-ok" }
    ];
    for (const flags of [[], ["--prints"]]) {
      const mixed = await run({ screens }, undefined, flags);
      assert.equal(mixed.code, 1, mixed.out);
      assert.match(mixed.out, /FALHOU +computador +erro\s+- resposta 500 GET \/api\/quebrada\s+NÃO CONFERIDO[^\n]*quadro de outra origem/);
      assert.match(mixed.out, /passou +computador +painel/);
      assert.match(mixed.out, /passou +celular +painel/);
      const incomplete = await run({ screens: [screens[0], screens[2]] }, undefined, flags);
      assert.equal(incomplete.code, 2, incomplete.out);
      assert.match(incomplete.out, /NÃO CONFERIDO[^\n]*quadro de outra origem/);
      assert.match(incomplete.out, /passou +celular +painel/);
      assert.doesNotMatch(incomplete.out, /Todas as telas passaram/);
    }
  });

  if (falhas.length) process.exitCode = 1;
  console.log(falhas.length ? `conferir-telas: ${falhas.length} caso(s) vermelho(s).` : "conferir-telas: todos os casos passaram.");
} finally {
  server.closeAllConnections();
  server.close();
  api.close();
}
