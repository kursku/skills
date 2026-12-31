---
name: conferir-telas
description: Use when a web app was just published or deployed and its screens need checking in the real environment, when about to ask the user to open a page, click something or send a screenshot to confirm that a screen works, or when the user says "confere as telas", "verifica a tela", "portal ok?", "deu certo em produção?".
---

# Conferir telas

Você confere as telas, não a pessoa. O script abre o app publicado, entra com uma conta de conferência, passa pelas telas no computador e no celular e diz o que falhou. Fora o login e o que estiver em `allowPost` (só POST) ou `allowWrite`, o navegador barra POST, PUT, PATCH, DELETE e conexão WebSocket da página, e desliga Worker, SharedWorker, WebSocketStream, WebTransport, `fetchLater` e `keepalive`. Um envio barrado reprova a tela.

## Passos

1. Procure `.conferir-telas.json` na raiz do projeto. Se não existir, crie a partir de `references/config.md`: leia as rotas e os seletores no código **publicado** (`git show origin/main:...` se o checkout estiver atrasado), não chute.
2. Acrescente um passo para o que a publicação mudou. Se ela depende de gravar algo, a trava impede a prova: diga isso no relato.
3. Rode na raiz do projeto: `node <pasta-desta-skill>/scripts/conferir.mjs`
   - `--so "Nome"`: uma tela. `--prints`: print também das que passaram. `--url`: outro ambiente. `--config <arquivo>`: configuração fora da raiz.
4. Leia o código de saída:

| Saída | Significa | Faça |
|---|---|---|
| 0 | Passou | Relate as telas conferidas |
| 1 | Alguma tela ou o login falhou | Abra o print (login não tem), ache a causa no código e relate |
| 2 | **Não conferido** (sem login, configuração inválida, app fora do ar ou print não conferido) | Relate como não conferido, com o motivo e o comando que o script mostrou, se houver. Não é "passou" |

5. Relate nesta ordem: resultado, telas que falharam e por quê, o que o script não cobre.

## Login

Saída 2 com "sem login salvo": a pessoa cria no app uma conta só para isso, com o menor papel que enxerga as telas (se só o administrador enxerga, a pessoa decide entre essa conta e deixar a tela de fora), faz a primeira troca de senha se o app exigir, e roda no terminal dela o comando que o script mostrou. A senha fica criptografada no Windows dela.

A senha não passa por você: não peça no chat, não rode `salvar-login.ps1`, não abra nem descriptografe o arquivo salvo (nem copiando o comando que o `conferir.mjs` usa), não use a conta pessoal de ninguém. O login salvo só funciona no Windows.

## Limites

- A conferência pressupõe uma página do próprio projeto. Páginas que sabotam a verificação de propósito ficam fora do escopo.
- "bloqueado pela trava": se o endereço comprovadamente só lê (busca feita por POST), libere em `allowPost`. `allowWrite` deixa a gravação **chegar ao servidor**: só com o ok da pessoa, para o que pode ser gravado a cada conferência (ex.: métrica de uso), e diga isso no relato. Sem esse ok, a tela fica fora e você relata isso.
- GET que tem efeito (registra acesso, baixa PDF, dispara algo): ponha em `blockGet`.
- A trava não promete nada sobre WebRTC, nem sobre o que `allowPost`, `allowWrite`, `allowWebSocket` ou `allowWorkers` liberarem.
- Não cobre: salvar, enviar, permissões de outros papéis, aparência. Para aparência, use `--prints` e olhe.
- Não percebe: desvio que acontece bem depois de a tela carregar (mais de cerca de 1,5 s sem rede), rota que muda só depois do `#`, dado errado ou faltando que nenhum passo procura.
- Prints ficam fora do repo. São cobertos, no texto da página (inclusive shadow DOM criado por script e iframes de mesma origem já abertos na hora do print): e-mail, telefone, CPF e outros números de 8 dígitos ou mais, campos de formulário, `placeholder`, `label`, `alt` e texto de `::marker`. **Não** são cobertos: nomes (use `mask`), números curtos, imagens e canvas. Olhe antes de compartilhar e não publique.

- Dado pessoal que sobra visível após a máscara reprova a tela. Frame de outra origem, frame que navega durante a captura, shadow root fechado, quadro sem máscara ou dado pessoal em `::before` ou `::after`, mesmo oculto, deixam o print como não conferido. O script descarta esse print, relata as falhas já encontradas e segue com as outras telas. A saída é 1 se houver falha e 2 se houver print não conferido sem nenhuma falha.

Depois de mudar o script, rode o autoteste da pasta da skill (`cd <pasta da skill>`, depois `node scripts/test-conferir.mjs`). Leva alguns minutos e usa um site falso local.
