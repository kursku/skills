---
name: conferir-telas
description: Use when a web app was just published or deployed and its screens need checking in the real environment, when about to ask the user to open a page, click something or send a screenshot to confirm that a screen works, or when the user says "confere as telas", "verifica a tela", "portal ok?", "deu certo em produção?".
---

# Conferir telas

Você confere as telas, não a pessoa. O script abre o app publicado, entra com uma conta de conferência, passa pelas telas no computador e no celular e diz o que falhou. Fora o login, todo envio (POST, PUT, PATCH, DELETE, WebSocket) é bloqueado no navegador.

## Passos

1. Procure `.conferir-telas.json` na raiz do projeto. Se não existir, crie a partir de `references/config.md`: leia as rotas e os seletores no código **publicado** (`git show origin/main:...` se o checkout estiver atrasado), não chute.
2. Acrescente um passo para o que a publicação mudou. Se ela depende de gravar algo, a trava impede a prova: diga isso no relato.
3. Rode na raiz do projeto: `node <pasta-desta-skill>/scripts/conferir.mjs`
   - `--so "Nome"`: uma tela. `--prints`: print também das que passaram. `--url`: outro ambiente. `--config <arquivo>`: configuração fora da raiz.
4. Leia o código de saída:

| Saída | Significa | Faça |
|---|---|---|
| 0 | Passou | Relate as telas conferidas |
| 1 | Alguma tela falhou | Abra o print, ache a causa no código e relate |
| 2 | **Não conferido** | Relate como não conferido, com o motivo e o comando que o script mostrou. Não é "passou" |

5. Relate nesta ordem: resultado, telas que falharam e por quê, o que o script não cobre.

## Login

Saída 2 com "sem login salvo": a pessoa cria no app uma conta só para isso, com o menor papel que enxerga as telas (se só o administrador enxerga, a pessoa decide entre essa conta e deixar a tela de fora), faz a primeira troca de senha se o app exigir, e roda no terminal dela o comando que o script mostrou. A senha fica criptografada no Windows dela.

A senha não passa por você: não peça no chat, não leia o arquivo, não rode `salvar-login.ps1 -Ler`, não use a conta pessoal de ninguém.

## Limites

- Bloqueio que aparece em "bloqueado pela trava" e quebra a tela: libere em `allowPost` só o endereço que comprovadamente apenas lê, como uma busca feita por POST. Se grava, a tela fica fora e você relata isso.
- GET que tem efeito (registra acesso, baixa PDF, dispara algo): ponha em `blockGet`.
- Não cobre: salvar, enviar, permissões de outros papéis, aparência. Para aparência, use `--prints` e olhe.
- Prints ficam fora do repo, com CPF, telefone e e-mail cobertos. Nomes só com `mask`. Não publique.

Depois de mudar o script: `node scripts/test-conferir.mjs`.
