# API Gateway Service 🚪

O **Gateway** é o ponto de entrada oficial da malha de rede para clientes externos (como o Frontend Next.js do OpenRPG).

## 🧭 Padrões Arquiteturais

### Reverse Proxy Pattern (API Roteador Único)
Todos os serviços do OpenRPG operam internamente e são isolados do cliente final. Para garantir Segurança (CORS centralizado), Tolerância a Falhas e Padronização de Contratos, todas as solicitações HTTP devem ser endereçadas à porta `:8000`.
Utilizamos FastAPI e requisições HTTP assíncronas com timeout longo (para comportar a geração de texto generativo do serviço IA-DM) para mapear rotas públicas (`/api/*`) em rotas privadas de cada cluster.

### Path Rewriting e Forwarding Loop Prevent
A fim de manter o princípio de Single Responsibility em cada microsserviço, o Gateway ativamente suprime prefixos, removendo o sufixo `/api/{serviço}/` e entregando caminhos limpos (`/`). Além disso, os *Host headers* originais são removidos antes do proxy repassar os dados para evitar roteamento cíclico e anomalias nos servidores UVicorn dos serviços alvo.

## 🚀 Como funciona

O Gateway varre e intercepta 4 raízes principais:
1. `@app.api_route("/api/character")` ➔ Transfere para `CHARACTER_SERVICE_URL:8002`
2. `@app.api_route("/api/campaign")` ➔ Transfere para `CAMPAIGN_SERVICE_URL:8003`
3. `@app.api_route("/api/combat")` ➔ Transfere para `COMBAT_SERVICE_URL:8004`
4. `@app.api_route("/api/ai-dm")` ➔ Transfere para `AI_DM_SERVICE_URL:8005`
