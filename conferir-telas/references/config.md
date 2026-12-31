# `.conferir-telas.json`

Fica na raiz do projeto e vai para o git. Campo desconhecido, regex inválida ou tipo errado: o script sai 2 sem abrir o app. Nunca leva senha, nome de pessoa nem outro dado real.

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
| `login.request` | Obrigatório com `login`. Regex do endereço que recebe a senha. Liberado só durante o login, além do `allowPost` |
| `login.ok` | Algo que só existe depois de entrar. Além dele, o endereço precisa sair da rota de login |
| `dismiss` | Botões que fecham tour, aviso de cookies ou modal de primeiro acesso. A conta abre sempre num navegador novo |
| `blockGet` | Regex de GET que não pode acontecer, direto ou por redirecionamento. Com `blockGet`, conexões `EventSource` também são barradas |
| `allowPost` | Regex de envio que só lê. Ex.: renovação de sessão do Supabase, `/auth/v1/token` |
| `allowWebSocket` | `true` libera WebSocket. Só se ele não gravar nada |
| `allowWorkers` | `true` liga Worker e SharedWorker. A trava **não** enxerga o que eles enviam: só se não gravarem nada |
| `ignore` | Regex de problema conhecido e aceito. Explique o porquê no PR |
| `mask` | Seletores cobertos no print. Use para nomes de pessoas |
| `stepTimeout` | Espera máxima por passo, em ms. Padrão: 15000 |

**Tela:** `name` e `path` (começa com `/`). Opcionais: `steps`, `only` (`"computador"` ou `"celular"`), `landsOn` (outro caminho final aceito, quando a rota redireciona de propósito ou um `click` navega) e `allowBlocked` (`true`: envio barrado não reprova esta tela).

**Passos:** `see` (aparece), `absent` (não aparece), `min` (`[seletor, quantidade]`), `click`. Seletores são os do Playwright: CSS, `text=...`, `role=button[name="Abrir"]`.

**Conferido sozinho em toda tela:** resposta 400 ou maior e pedido sem resposta (de qualquer origem), envio barrado, erro de JavaScript, tela vazia, desvio para outra página (depois de carregar e no fim dos passos) e, no celular, tela mais larga que o aparelho.

Um envio que é redirecionado com 307 ou 308 é barrado, mesmo que o primeiro endereço esteja liberado.

`see` de um título não prova que os dados chegaram: espere a lista **ou** o texto de lista vazia, e só então use `absent` para o erro.

As regex são testadas contra o endereço inteiro, com a query. Em `allowPost`, seja exato: `"^https://api\\.exemplo\\.com/busca$"`.
