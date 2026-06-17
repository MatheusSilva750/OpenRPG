# AI Dungeon Master Service 🧠⚔️

O serviço **AI-DM** atua como o Cérebro Narrativo do OpenRPG. Ele combina LLMs nativos com análise de regras em tempo real para proporcionar aos jogadores uma experiência interativa sem precisar de um humano na função de Mestre (DM - Dungeon Master).

## 🧭 Padrões Arquiteturais e Design

### Retrieval-Augmented Generation (RAG)
O serviço utiliza `ChromaDB` (um banco de dados vetorial in-memory) para aplicar RAG. O arquivo `rulebook.txt` é fragmentado no momento do boot. Quando o jogador tenta uma ação, o serviço utiliza similaridade de vetores para puxar a regra que melhor se aplica ao contexto (Ex: Regras de Acerto Crítico, ou Iniciativa) injetando-as no prompt do Mestre.

### Padrão In-Context Prompting & Interceptação de Expressões
Antes do Prompt ser enviado ao Ollama, a aplicação em Python faz varreduras Regex no input do jogador (`"atacar"`, `"magia"`, etc). Se identificado combate, o serviço pede ao `Combat Service` para pré-rolar os dados. Esse resultado mecânico absoluto é forçado no contexto do LLM. O LLM não gera a matemática, ele apenas *"veste"* a matemática com narrativa.

### Inverse Action Parsing (Automação de Dano/Loot)
Nós instruímos o LLM a emitir comandos em tags de formatação especial caso a própria narrativa decida consequências para o jogador:
- `[DANO: X]`: Interceptado pela aplicação para machucar o personagem no DB.
- `[DESCANSO]`: Cura o jogador por dormir.
- `[ADD_ITEM: Nome]` e `[REMOVE_ITEM: Nome]`: Manipulação de Inventário de forma orgânica.

Essa inversão permite que o motor do jogo (Regras HTTP) seja modificado dinamicamente pela conversa com o LLM, emulando um RPG real.

## 🚀 Como funciona a API
A API expõe o endpoint `POST /chat`.
**Payload**: `campaign_id`, `message`
**Retorno**: Um objeto contendo a `narrative` processada (sem as tags da IA), um `combat_log` amigável aos jogadores, o `player_status` atualizado e a verificação de permadeath (`campaign_ended`).
