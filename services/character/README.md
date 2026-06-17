# Character Service 🛡️

O **Character Service** é o núcleo gerencial de entidades vivas no OpenRPG. É nele que os metadados dos jogadores são guardados de forma altamente padronizada (Schema-based).

## 🧭 Padrões Arquiteturais

### Data Driven Design & Pydantic Validation
A modelagem de um Personagem não é fluida; ela é extremamente rigorosa para garantir estabilidade matemática na Engine d20. Utilizamos o **Pydantic** (`CharacterSchema` e `Attributes`) dentro do FastAPI para garantir que a geração de fichas contenha ranges corretos e limites predefinidos (ex: Pontos de Atributos limitados na compra).

### Atomicidade de Atualizações (NoSQL)
A persistência utiliza MongoDB Motor (Assíncrono). As atualizações, como subir de nível ou subtrair HP e perder itens do inventário, fazem o uso extensivo das queries nativas atômicas do Mongo (`$push`, `$set`), o que previne Concorrência e Race Conditions caso um personagem tente atacar e tomar dano da armadilha do Mestre simultaneamente.

## 🚀 Como funciona

As rotas deste serviço atuam fortemente na manipulação do Estado Ativo.

- `POST /character`: Permite ao jogador criar sua ficha baseada numa Pool de Pontos inicial. (Point-Buy Rules).
- `GET /character/{id}`: Snapshot do Personagem.
- `POST /character/{char_id}/damage`: Endpoint para cálculo reativo de dano (seja proveniente de ataque matemático ou provocado pela narrativa da IA). A vida do personagem é calculada via `max(0, hp - amount)`.
- `POST /character/{char_id}/rest`: Endpoint de regeneração completa disparado pela tag `[DESCANSO]` do Mestre.
- `POST /character/{char_id}/equip` e `/remove-item`: Abstração de Inventário. Modifica listas internas de Strings permitindo *Looting* dinâmico originado pelas interpretações de texto (IA).
- `POST /character/{char_id}/level-up`: Evolução lógica. Acrescenta HP Máximo e Mana Máxima baseado nos modificadores de Constituição e Inteligência atuais.
