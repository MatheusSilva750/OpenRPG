# Frontend Next.js Client 🖥️

O Frontend é o console interativo visual que conecta os jogadores ao ecossistema de microsserviços e Inteligência Artificial do OpenRPG.
Construído sobre o poderoso framweork Next.js 15 (com Server-Side App Router) e desenhado usando TailwindCSS.

## 🧭 Padrões Arquiteturais

### Componentização Isolada e Client-Side Rendering (CSR)
Devido ao alto nível de reatividade necessária para exibir rolagem de dados em tempo real (dados simulados com atraso pseudo-orgânico de Timeout) e as alterações instantâneas de barras de HP e Mana na Ficha de Personagem, o Console opera primariamente como um Cliente de Estado Assíncrono (`use client`). Todo o gerenciamento de estados Complexo ocorre através dos Hooks Nativos (`useState`, `useEffect`) que repassam os Requests ao nosso API Gateway através de Fetch assíncronos.

### Glassmorphism & UI Estilizada com TailwindCSS
Para garantir imersão ao Mestre das Masmorras, o projeto foi elaborado utilizando Design System escuro (Dark Mode). Utilizamos elementos reativos, barras de progresso limitadas a limites paramétricos da API e alertas contextuais integrados nativamente com `SVG` em `divs` absolutas (Modais Z-index).

## 🚀 Como funciona e integrações

- A porta-padrão de exposição na malha Docker é `:3000`.
- As requisições evitam *CORS Issues* comunicando-se sempre com o `API_BASE` estipulado nas variáveis de ambiente.
- Interfaces em Real-Time (polling falso não é necessário pois a estrutura do fluxo é Turn-Based): Quando uma ação de jogador é submetida, a tela exibe o "loader" pulsante *(DM is typing)* e a trava é solta apenas quando a pipeline inteira (Ollama -> ChromaDB -> Character Edit -> Campaign Status Save) é inteiramente resolvida no Backend de forma unificada.
