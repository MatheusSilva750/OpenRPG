# OpenRPG: IA-Driven d20 Fantasy Engine 🐉🎲

O **OpenRPG** é uma plataforma inovadora de interpretação de papéis em texto (Text-based RPG), que utiliza um **Mestre de Jogo movido a Inteligência Artificial** para gerar aventuras dinâmicas e infinitas, baseadas nas mecânicas clássicas do sistema d20.

A arquitetura moderna do sistema foi projetada utilizando padrões de microsserviços, permitindo que a simulação de regras, a evolução dos personagens e as tomadas de decisões da Inteligência Artificial operem em conjunto, mas sejam escaláveis de maneira independente.

---

## 🏗️ Padrões Arquiteturais e Design System

O OpenRPG adota as seguintes premissas arquiteturais:

### 1. Arquitetura de Microsserviços
A aplicação é dividida em serviços isolados, o que garante melhor escalabilidade e facilidade de manutenção. Os serviços se comunicam de forma **síncrona via HTTP REST** utilizando a biblioteca `httpx` de forma assíncrona para não bloquear threads (I/O non-blocking).

### 2. API Gateway (Padrão de Roteamento)
O acesso dos clientes (Frontend) não é direto aos serviços. Todos os comandos passam pelo **API Gateway** (`gateway`), que atua como proxy reverso, removendo prefixos de rota (`/api/nome_servico`) e repassando o contexto adequadamente para o microsserviço de destino.

### 3. State Management Segregado
O estado global foi extraído para o **MongoDB**, tornando a maioria dos serviços *stateless* (sem estado na memória da aplicação em si).
- `Character Service`: É responsável pelo esquema e persistência de Fichas de Personagem, Atributos e Inventário.
- `Campaign Service`: É responsável por salvar a linha temporal do RPG, o *status* do jogo (Vida ou Permadeath) e anexar os históricos de ações.

### 4. Inteligência Artificial e RAG (Retrieval-Augmented Generation)
O coração da aplicação é o serviço `ai-dm` (Dungeon Master IA), que faz uso do framework **LangChain** e do banco vetorial **ChromaDB**. O fluxo ocorre da seguinte maneira:
- O sistema indexa um arquivo de regras nativo (`rulebook.txt`) na memória via ChromaDB (Embeddings).
- Quando o jogador envia uma ação, o serviço puxa o contexto da Ficha (Character) e os acontecimentos passados (Campaign).
- A RAG é acionada: buscamos as regras mecânicas mais parecidas com o input do jogador no ChromaDB.
- Se a intenção do jogador envolver combate ou testes, ocorre uma **interação híbrida**: a aplicação Python pré-calcula resultados matemáticos e os anexa de forma forçada ("In-Context Prompting") ao LLM do **Ollama**.
- **Agentic Output Parsing**: O LLM foi instruído via prompt para retornar "tags" (como `[DANO: X]`, `[DESCANSO]`, `[ADD_ITEM:]`) baseando-se no desfecho da narrativa. O serviço varre a resposta com Expressões Regulares (Regex) para manipular o estado do banco de dados (remover vida, dar loot) autonomamente, fundindo Roleplay e Mecânica.

---

## 🧩 Visão Geral dos Serviços

| Serviço | Porta Externa | Função Principal |
| :--- | :--- | :--- |
| **Frontend** | `:3000` | Interface de Usuário desenvolvida em Next.js (React), renderiza o console do Mestre, inventário e a ficha visual do jogador. |
| **Gateway** | `:8000` | Roteador e Proxy. Concentra CORS e roteamento. |
| **Character** | `:8002` | Gerenciamento da ficha do personagem, regras de Level Up, HP/Mana e modificação do Inventário de itens. |
| **Campaign** | `:8003` | Gerenciamento de instâncias de campanha, status (Ativo / Morto) e Histórico em formato de Log textual. |
| **Combat** | `:8004` | Motor isolado para simular rolagens de dados virtuais (Rolador de Dados em formato REST). |
| **AI-DM** | `:8005` | Cérebro da aventura. Integração Ollama (Gemma), LangChain, VectorDB e analisador sintático de mecânicas narrativas. |
| **MongoDB** | `:27017` | Banco de dados persistente NoSQL central para Character e Campaign. |
| **Ollama** | `:11434` | Container local que executa o LLM nativamente para assegurar que as narrativas sejam privadas e geradas *on-the-fly*. |

---

## 🚀 Como Executar

A execução é simplificada utilizando Docker. Todos os serviços, dependências Python e Node.js já estão encapsulados.

```bash
# Certifique-se de ter o Docker e Docker Compose instalados.
docker compose up --build
```
> Após os serviços subirem, acesse `http://localhost:3000` para iniciar a aventura!

---

## 📜 Documentações Secundárias
Cada microsserviço possui uma responsabilidade delimitada. Por favor, acesse o diretório correspondente para informações mais profundas sobre suas APIs:

- [API Gateway](./gateway/README.md)
- [Frontend Web](./frontend/README.md)
- [Character Service](./services/character/README.md)
- [Campaign Service](./services/campaign/README.md)
- [Combat Service](./services/combat/README.md)
- [AI Dungeon Master Service](./services/ai-dm/README.md)
