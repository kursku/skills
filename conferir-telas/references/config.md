# `.conferir-telas.json`

Fica na raiz do projeto e vai para o git. Nunca leva senha, nome de pessoa nem outro dado real.

```json
{
  "baseUrl": "https://app.exemplo.com",
  "login": {
    "path": "/login",
    "user": "input[type=email]",
    "password": "input[type=password]",
    "submit": "button:has-text('Entrar')",
    "request": "/api/session$",
    "ok": "nav"
  },
  "dismiss": ["button:has-text('Pular apresentação')"],
  "blockGet": ["/api/documentos/.*/pdf"],
  "mask": [".nome-cliente"],
  "screens": [
    { "name": "Pedidos", "path": "/pedidos", "steps": [{ "min": [".pedido", 1] }] },
    {
      "name": "Notificações",
      "path": "/pedidos",
      "steps": [
        { "click": "button[aria-label^='Notificações']" },
        { "see": "[role=dialog] li, [role=dialog] :text('Nenhuma notificação')" },
        { "absent": "[role=dialog] [role=alert]" }
      ]
    }
  ]
}
```

| Campo | Para que serve |
|---|---|
| `login` | Omita se o app não tem login. `path` precisa ser do mesmo endereço do `baseUrl` |
| `login.request` | Regex do endereço que recebe a senha. É o único envio liberado, e só durante o login |
| `login.ok` | Algo que só existe depois de entrar |
| `dismiss` | Botões que fecham tour, aviso de cookies ou modal de primeiro acesso. A conta abre sempre num navegador novo |
| `blockGet` | Regex de GET que não pode acontecer |
| `allowPost` | Regex de envio que só lê. Ex.: renovação de sessão do Supabase, `/auth/v1/token` |
| `allowWebSocket` | `true` libera WebSocket. Só se ele não gravar nada |
| `ignore` | Regex de problema conhecido e aceito. Explique o porquê no PR |
| `mask` | Seletores cobertos no print. Use para nomes de pessoas |
| `stepTimeout` | Espera máxima por passo, em ms. Padrão: 15000 |

**Tela:** `name`, `path`, `steps`. Opcionais: `only` (`"computador"` ou `"celular"`) e `landsOn` (caminho final, quando a rota redireciona de propósito).

**Passos:** `see` (aparece), `absent` (não aparece), `min` (`[seletor, quantidade]`), `click`. Seletores são os do Playwright: CSS, `text=...`, `role=button[name="Abrir"]`.

**Conferido sozinho em toda tela:** resposta 400 ou maior do próprio app, erro de JavaScript, tela vazia, desvio para outra página e, no celular, tela mais larga que o aparelho.

`see` de um título não prova que os dados chegaram: espere a lista **ou** o texto de lista vazia, e só então use `absent` para o erro.

As regex são testadas contra o endereço inteiro, com a query. Em `allowPost`, seja exato: `"^https://api\\.exemplo\\.com/busca$"`.
