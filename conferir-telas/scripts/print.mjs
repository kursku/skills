import { writeFileSync } from "node:fs";

// Cobre dados pessoais antes do print. Nomes só saem com "mask" na configuração.
export const PERSONAL = [
  /[\p{L}\p{M}\p{N}._%+-]+@[\p{L}\p{M}\p{N}-]+(\.[\p{L}\p{M}\p{N}-]+)+/gu, // e-mail
  /\+?\d[\d\s().\/\u2010-\u2015\u2212-]{8,}\d/gu, // telefone, CPF e outros números longos
  /(?<!\d)(?:9\s?)?\d{4}[\s\u2010-\u2015\u2212-]?\d{4}(?!\d)/gu // telefone sem DDD
];

export class PrintNotChecked extends Error {}
export class PersonalVisible extends Error {}

function hasClosedShadow(node) {
  return node.shadowRootType === "closed" || node.shadowRoots?.some(hasClosedShadow) ||
    node.children?.some(hasClosedShadow) || (node.contentDocument && hasClosedShadow(node.contentDocument));
}

export async function checkShadow(page) {
  // O CDP da página pode omitir quadros de outro processo. srcdoc herda a origem da página.
  const origin = new URL(page.url()).origin;
  for (const frame of page.frames()) {
    if (frame === page.mainFrame()) continue;
    const frameOrigin = await frame.evaluate(() => window.origin).catch(() => {
      throw new PrintNotChecked("não foi possível conferir a origem do quadro");
    });
    if (frameOrigin !== origin) throw new PrintNotChecked("quadro de outra origem");
  }
  const session = await page.context().newCDPSession(page);
  try {
    const { root } = await session.send("DOM.getDocument", { depth: -1, pierce: true });
    if (hasClosedShadow(root)) throw new PrintNotChecked("shadow root fechado");
  } finally {
    await session.detach();
  }
}

// Roda no navegador: sem opções mede o texto; com opções instala a máscara do print.
export function inspectPage(options) {
  const visibleText = (root) => {
    let text = "";
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement ?? root.host;
      if (getComputedStyle(parent).visibility !== "visible") continue;
      range.selectNodeContents(node);
      if (range.getClientRects().length) text += node.data;
    }
    return text;
  };
  if (!options) {
    const read = (root) => {
      let text = visibleText(root);
      for (const element of root.querySelectorAll("*")) {
        if (element.shadowRoot) text += read(element.shadowRoot);
      }
      return text;
    };
    return document.body ? read(document.body).trim().length : 0;
  }
  const { patterns, secrets } = options;
  const regexes = patterns.map(([source, flags]) => new RegExp(source, flags));
  const sheet = new CSSStyleSheet();
  // Campo preenchido depois e iframe criado depois ficam invisíveis.
  sheet.replaceSync(
    "input,textarea,select{color:transparent!important;-webkit-text-fill-color:transparent!important}iframe:not([data-conferido]){visibility:hidden!important}"
  );
  const roots = new Set();
  const personal = (value) => secrets.some((secret) => value.includes(secret)) || regexes.some((regex) => value.search(regex) >= 0);
  const attributes = ["placeholder", "label", "alt"];
  const buttons = "input[type=button],input[type=submit],input[type=reset]";
  const run = (root) => {
    if (!roots.has(root)) {
      roots.add(root);
      const host = root === document.body ? document : root;
      host.adoptedStyleSheets = [...host.adoptedStyleSheets, sheet];
      observer.observe(root, { subtree: true, childList: true, characterData: true, attributeFilter: [...attributes, "value"] });
      for (const frame of root.querySelectorAll("iframe")) frame.dataset.conferido = "";
    }
    // O dado pode estar partido em vários nós: procura no texto junto e apaga o trecho em cada nó.
    const nodes = [];
    let text = "";
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (["SCRIPT", "STYLE"].includes(node.parentNode.nodeName)) continue;
      nodes.push([node, text.length]);
      text += node.data;
    }
    const found = regexes.flatMap((regex) => [...text.matchAll(regex)].map((m) => [m.index, m.index + m[0].length]));
    for (const secret of secrets) {
      for (let at = text.indexOf(secret); at >= 0; at = text.indexOf(secret, at + secret.length)) found.push([at, at + secret.length]);
    }
    for (const [node, start] of nodes) {
      let data = node.data;
      for (const [a, b] of found) {
        const from = Math.max(a - start, 0);
        const to = Math.min(b - start, data.length);
        if (from < to) data = data.slice(0, from) + "•".repeat(to - from) + data.slice(to);
      }
      if (data !== node.data) node.data = data;
    }
    for (const field of root.querySelectorAll("input,textarea")) {
      if (!["checkbox", "radio", "button", "submit", "reset"].includes(field.type) && field.value && field.value !== "•••") field.value = "•••";
    }
    for (const element of root.querySelectorAll("*")) {
      for (const name of attributes) {
        if (element.hasAttribute(name) && personal(element.getAttribute(name))) element.setAttribute(name, "•••");
      }
      if (element.matches(buttons) && personal(element.value)) element.value = "•••";
      if (personal(getComputedStyle(element, "::marker").content)) {
        element.style.setProperty("visibility", "hidden", "important");
      }
      if (element.shadowRoot) run(element.shadowRoot);
    }
  };
  // O estilo da página pode vencer a máscara. Confira o resultado no DOM e no CSS calculado.
  const exposed = (root) => {
    if (personal(visibleText(root))) return true;
    for (const element of root.querySelectorAll("*")) {
      if (element.shadowRoot) {
        const result = exposed(element.shadowRoot);
        if (result) return result;
      }
      // O pseudo-elemento pode aparecer fora da caixa do elemento que o gerou.
      for (const pseudo of ["::before", "::after"]) {
        if (personal(getComputedStyle(element, pseudo).content)) return "pseudo";
      }
      if (element.checkVisibility({ visibilityProperty: true })) {
        if (attributes.some((name) => personal(element.getAttribute(name) ?? ""))) return true;
        if (element.matches("input:not([type=radio],[type=checkbox]),textarea") && personal(element.value)) return true;
      }
      const marker = getComputedStyle(element, "::marker");
      if (marker.visibility === "visible" && marker.display !== "none" && personal(marker.content)) return true;
    }
    return false;
  };
  const observer = new MutationObserver(() => [...roots].forEach(run));
  const attach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (options) {
    const root = attach.call(this, options);
    if (root.mode === "open") run(root);
    return root;
  };
  run(document.body);
  window.__conferirPrint = (rescan) => {
    // Se a página voltou a expor dados entre varreduras, descarte até o print que a segunda cobriria.
    const changed = rescan && exposed(document);
    if (rescan) run(document.body);
    return exposed(document) || changed;
  };
}

async function coverFrame(frame, options) {
  try {
    await frame.evaluate(inspectPage, options);
  } catch {
    throw new PrintNotChecked("não foi possível cobrir o quadro");
  }
}

async function verify(page, rescan) {
  await checkShadow(page);
  const check = (rescan) => window.__conferirPrint?.(rescan);
  for (const frame of page.frames()) {
    const exposed = await frame.evaluate(check, rescan).catch(() => {
      throw new PrintNotChecked("não foi possível conferir o quadro");
    });
    if (exposed === undefined) throw new PrintNotChecked("quadro sem máscara");
    if (exposed === "pseudo") throw new PrintNotChecked("dado pessoal em pseudo-elemento");
    if (exposed) throw new PersonalVisible("dado pessoal visível após a máscara");
  }
}

export async function takePrint(page, file, mask, secrets = []) {
  const options = { patterns: PERSONAL.map((regex) => [regex.source, regex.flags]), secrets };
  // Quadro que troca de documento perde a máscara: nesse caso não há print.
  let moved = false;
  const onMove = () => {
    moved = true;
  };
  page.on("framenavigated", onMove);
  try {
    // Se algum quadro não puder ser coberto, o erro sobe e não há print.
    for (const frame of page.frames()) await coverFrame(frame, options);
    await verify(page, true);
    if (moved) throw new PrintNotChecked("a página mudou durante o print");
    const image = await page.screenshot({ mask: page.frames().flatMap((frame) => mask.map((selector) => frame.locator(selector))) });
    if (!moved) await verify(page, false);
    if (moved) throw new PrintNotChecked("a página mudou durante o print");
    writeFileSync(file, image);
  } finally {
    page.off("framenavigated", onMove);
  }
}
