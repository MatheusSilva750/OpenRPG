# Campaign Service 🏕️

O **Campaign Service** é responsável por manter o controle global do enredo do RPG e das instâncias das sessões. 

## 🧭 Padrões Arquiteturais

### Event Sourcing Pattern (Log de História)
Em vez de salvar as atualizações do mundo apagando os estados antigos, a arquitetura de Campanha utiliza um padrão simplificado inspirado no `Event Sourcing`. A chave `history` do documento de uma campanha guarda um **Append-only Log** contendo toda a troca de mensagens, resoluções mecânicas e declarações do Mestre.
Isso serve para dois grandes propósitos:
1. Permitir que o Frontend carregue perfeitamente o chat sem depender do estado em cache.
2. Servir como Contexto Retrospectivo para a injeção do LLM via Prompt. O *Dungeon Master* sempre recebe o estado do mundo das últimas N mensagens para dar a sensação de memória.

### State Transition & Permadeath Logic
O Status de uma campanha funciona como uma Máquina de Estados (FSM) simples. Pode estar `ACTIVE` ou, no caso do HP do jogador acabar, transiciona irreversivelmente para `FAILED`. Ao transicionar para Failed, o sistema trava o front-end e notifica a Permadeath do personagem.

## 🚀 APIs Disponíveis

- `POST /campaign`: Inicia uma nova sessão anexando `players` (Personagens atrelados).
- `GET /campaign/{id}`: Recupera a campanha inteira para renderização ou processamento de contexto.
- `POST /campaign/{id}/history`: Faz o append de uma string de evento (ex: "Jogador: Eu ataco" ou "Mestre: O goblin revida")
- `POST /campaign/{id}/status`: Força transições de estado na arquitetura.
