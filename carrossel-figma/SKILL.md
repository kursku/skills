---
name: carrossel-figma
description: Monta carrossel do Instagram @nickbargiela no Figma pelo MCP oficial (use_figma), na identidade Nick Bargiela/Voyager. Use quando o Nick pedir "monta o carrossel", "passa o briefing pro Figma", "preenche o template", ou mandar um briefing de lâminas para virar arte.
---

# Carrossel no Figma

Entrada: briefing com lâminas (título, apoio, CTA), em geral `outputs/*.md` da casa do agente Pixel Marketing. Saída: 10 frames 1080x1350 no arquivo de templates, conferidos por screenshot. Padrão é 10 lâminas (decisão do Nick, 05/12/2026); contador `NN/10`. A fileira modelo tem 8: clone lâminas de miolo até chegar a 10.

## Antes de tocar no arquivo

1. Carregue `figma:figma-use` e `figma:figma-generate-design`; `create_session` com o fileKey.
2. Template base: arquivo `7GBrwmQU3Oa4DmmmPhhlXF`. Modelo aprovado = fileira `bastidor-ia-A-01..08` na página "Carrossel — agente de marketing" (`2031:50`; imagem na lâmina inteira). Variações de referência (imagem no topo, imagem em moldura) na página "Modelos de carrossel — referência" (`2041:50`). Duplique a fileira inteira para uma página nova; nunca edite o modelo.
3. Posicione a cópia abaixo de tudo que existe na página (some `height` + 200 ao maior `y + height`). Fileira encostada em outra sobrepõe texto.

## Texto

Antes de montar, passe todo texto das lâminas e da legenda pela skill `stop-slop` (regra do Nick, 05/12/2026). Frase de efeito no CTA e "Spoiler:" na capa foram os sinais de IA no carrossel do boato RSA.

## Identidade (fonte: vault `wiki/brand-design.md`)

- Fundo `#0A0A0B`. Texto off-white `#FEFEFF` (apoio com opacidade 0.72).
- Único acento: azul `#1675F9`, só em numeração, contador, LED, seta, barra, tag, botão principal. Nunca título.
- Verde-limão `#ABFA54` está aposentado. Âmbar `#E3A755` só dentro de imagem.
- Space Grotesk (títulos Bold, corpo Regular/Medium). JetBrains Mono (labels, @, contador, números de resultado).
- Cabeçalho: wordmark `Nick Bargiela.` em JetBrains Mono Bold com o ponto azul; contador `0N/08` azul. Rodapé `@nickbargiela`.
- Use só fontes do Google. O servidor do MCP não tem fonte local (Helvetica Now, Fixture); texto com fonte ausente não edita.

## Layout

- Frame em auto-layout vertical, padding 80/64: `header | spacer | conteudo | spacer | rodapé`. Os dois spacers centralizam o bloco.
- `conteudo`: texto em cima (numeração, título 92–104, apoio 46), respiro de 24, depois o bloco visual.
- Blocos visuais para ocupar espaço, sempre com conteúdo verdadeiro: card de terminal (arquivo ou pedido real), número grande + barra de progresso, lista em linhas numeradas com divisória, botão `[ salvar ]` no CTA.
- Órfã = palavra curta (até 4 letras) sozinha na última linha, ou artigo/preposição pendurado no fim de uma linha. Palavra longa sozinha na última linha está ok. Corrija reduzindo 4–8 px.
- Print de post do X: sem login, pelo embed oficial `https://platform.twitter.com/embed/Tweet.html?id=<id>&theme=dark&dnt=true&lang=en` no Playwright (contexto com `deviceScaleFactor: 3`, `timezoneId: 'America/Sao_Paulo'`, fundo `#0A0A0B`), screenshot do `article`. Corte trecho do meio só sem alterar texto. Link do post: notícias que o incorporaram, ou o Nick cola.
- Imagem: lâmina com foto usa retângulo absoluto no topo (capa: tela cheia + degradê para o texto). Cena gerada segue a skill `feed-cena` (cassette futurism âmbar, azul só no LED). Foto/print real do Nick vale mais que cena gerada em post de bastidor.

## Higgsfield

Custo antes de gerar (`higgsfield generate cost`), ok do Nick antes de gastar. A conta é compartilhada com o bot do vault101: confira o saldo antes e depois e diga quem gastou.

## Conferir

Screenshot de cada lâmina após a montagem. O Higgsfield entrega WEBP (mesmo com URL `.png`). O render do servidor do Figma (screenshot do MCP e export da API) não desenha WEBP: converta para JPEG (`Image.open(f).convert("RGB").save(x.jpg, quality=90)`) antes do `upload_assets`. Procure texto cortado, sobreposição, palavra órfã, cor fora da paleta. 
