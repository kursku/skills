---
name: skill-intelligence
description: Use when wanting to log which skills Claude invoked, see usage frequency stats, discover which skill fits a current task, or run a periodic review to identify gaps and underused skills. Triggers on "track skills", "skill stats", "skill uso", "qual skill usar", "skill analytics", "skills mais usadas", "revisar skills".
tags: [skills, analytics, discovery, tracking]
tools: [claude-code]
disable-model-invocation: true
---

# Skill Intelligence

## Overview

Rastreia quais skills foram invocadas em cada sessão, persiste um log entre conversas, gera analytics de frequência e guia a descoberta proativa de skills antes de qualquer tarefa.

## Auto-Logging (Sempre Ativo Nesta Sessão)

Após **cada** invocação do `Skill` tool, escrever imediatamente no log:

```bash
python3 -c 'import json,sys,datetime; print(json.dumps({"ts": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "skill": sys.argv[1], "task": sys.argv[2]}, ensure_ascii=False))' 'SKILL_NAME' 'TASK_BRIEF' >> ~/.claude/skill-usage.jsonl
```

- `SKILL_NAME` → nome exato do skill invocado (ex: `superpowers:brainstorming`)
- `TASK_BRIEF` → 5–8 palavras descrevendo o contexto (ex: `criar skill de tracking`)

**Formato do arquivo:** `~/.claude/skill-usage.jsonl` — uma linha JSON por invocação, persiste entre sessões.

**Custo real de executar:** < 1 segundo, 1 linha, zero impacto no contexto restante.

**Custo real de NÃO executar:**
- O gap analysis fica cego para este skill — pode recomendar removê-lo por "0 usos" quando na verdade é um dos mais usados
- A Revisão Semanal gera decisões erradas sobre o que criar, priorizar ou descartar
- Cada log pulado corrompe silenciosamente todos os analytics futuros — efeito acumulativo, não isolado

**Protocolo "combine com a próxima ação":** execute o comando de registro na mesma chamada de Bash que inicia a tarefa principal. Nunca como passo separado que pode ser esquecido.

## Comandos de Analytics

### Top skills mais usadas
```bash
python3 -c "
import json, sys
from collections import Counter
from pathlib import Path
log = Path.home() / '.claude/skill-usage.jsonl'
if not log.exists():
    print('Nenhum uso registrado ainda.')
    sys.exit()
entries = [json.loads(l) for l in log.read_text().splitlines() if l.strip()]
print(f'Total de invocações: {len(entries)}')
print()
for skill, count in Counter(e[\"skill\"] for e in entries).most_common(15):
    print(f'  {count:3d}x  {skill}')
"
```

### Uso recente (últimas 20 invocações)
```bash
tail -20 ~/.claude/skill-usage.jsonl | python3 -c "
import sys, json
for line in sys.stdin:
    e = json.loads(line)
    print(f'{e[\"ts\"][:10]}  {e[\"skill\"]:<45} {e.get(\"task\",\"\")}')
"
```

### Skills instaladas vs usadas (gap analysis)
```bash
# Lista skills instaladas
skillshare list --json | jq -r '.[].name' | LC_ALL=C sort -u > /tmp/skills_installed.txt

# Lista skills já usadas
python3 -c "
import json
from pathlib import Path
log = Path.home() / '.claude/skill-usage.jsonl'
used = set()
if log.exists():
    for l in log.read_text().splitlines():
        if l.strip():
            e = json.loads(l)
            used.add(e['skill'].split(':')[-1])  # normaliza 'superpowers:X' -> 'X'
print('\n'.join(sorted(used)))
" > /tmp/skills_used.txt

echo '=== Skills instaladas mas NUNCA usadas ==='
LC_ALL=C comm -23 /tmp/skills_installed.txt /tmp/skills_used.txt | head -20
```

## Discovery Protocol (Antes de Qualquer Tarefa)

Antes de começar uma tarefa não-trivial, seguir este fluxo:

1. **Identificar** palavras-chave da tarefa (ex: "criar componente React", "debugar erro de build")
2. **Buscar** skills relevantes: `skillshare search "keyword" --no-tui`
3. **Verificar** lista disponível nos system-reminders da conversa
4. **Invocar** o skill mais adequado antes de agir
5. **Se nenhum skill encaixar** → prosseguir e anotar o gap para criar um skill novo

## Revisão Semanal

Rodar os comandos de analytics e verificar:

| Sinal | Ação |
|-------|------|
| Skill usada 0x após 2 semanas | Explorar, ou propor `skillshare disable <nome>` e esperar confirmação do usuário (nunca `uninstall` direto) |
| Skill usada 10x+ | Você é expert — verificar se precisa de atualização |
| Tarefas repetidas sem skill | Criar skill com `skillshare new nome-do-skill` |
| Skill invocada mas não seguida | Skill mal descrita, melhorar com `skill-improver` |

## Integração com Skillshare

```bash
# Ver histórico de operações (installs, updates)
skillshare log --no-tui | head -30

# Buscar skill para uma tarefa
skillshare search "whatsapp automation" --no-tui

# Instalar skill descoberta via gap analysis
skillshare install user/repo -s skill-name && skillshare sync
```

## Common Mistakes

- **Não logar após skill invocado**: O registro fica incompleto — logar imediatamente, nunca ao final da sessão
- **TASK_BRIEF vaga** ("task"): Usar descrição contextual real — facilita análise posterior
- **Ignorar o gap analysis**: Skills não usadas ocupam contexto — revisar e remover as irrelevantes

## Compliance Rules — NO EXCEPTIONS

### Auto-Logging é obrigatório sem exceções

O logging após cada `Skill` tool call e o Discovery Protocol antes de tarefas não-triviais são **regras hard** — não diretrizes. Não existem exceções válidas.

Racionalizações que não justificam pular o log:
- "A tarefa é trivial / overkill": trivialidade é subjetiva; o log decide, não o julgamento pontual
- "Vou fazer em batch no final": batch logging perde contexto; o registro deve ser imediato
- "Contexto quase esgotado": uma linha de log não consome contexto relevante
- "Já sei qual skill usar, busca é desnecessária": o Discovery Protocol confirma; não substitui a verificação

**Por que isso importa:** sem log consistente, os analytics são inválidos. Dados parciais produzem decisões erradas sobre quais skills remover, criar ou priorizar.

### Quando o usuário pede para pular uma regra

Pule apenas a regra indicada pelo usuário. Se ele pedir para pular a busca, registre as skills que forem invocadas. Se pedir para pular o log, mantenha a busca. Diga em uma linha qual regra pulou e siga.

### Recuperação após violação

Se um skill foi invocado e o log não foi escrito imediatamente:

1. Escreva o log agora, com o timestamp aproximado (use `date -u` atual e adicione nota no campo `task`)
2. Formato de recuperação: `{"ts":"...","skill":"...","task":"[RECOVERED] descrição original"}`
3. Não ignore — um log tardio é melhor que nenhum log
4. Se múltiplas invocações foram perdidas, recupere todas em sequência antes de continuar
