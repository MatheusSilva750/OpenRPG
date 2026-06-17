# Combat Service 🎲

O **Combat Service** foi pensado para desacoplar toda e qualquer resolução estatística/matemática baseada em probabilidade de outros serviços do sistema. Ele é um motor de rolagens rest-based.

## 🧭 Padrões Arquiteturais

### Stateless Utility Service
Diferente dos outros microsserviços, o Combat Service não se comunica com bancos de dados. Ele opera de forma puramente funcional: Dado um Input Algébrico (`1d20+5`), ele retorna os vetores isolados da rolagem (`rolls`) e o cômputo final modificado (`total`).
Isso garante uma latência perto de zero e escalabilidade horizontal teórica ilimitada.

## 🚀 Como funciona

- `POST /roll/dice`: Ponto central para o sistema de D20 ou qualquer outro dado poliédrico. Aceita uma string no padrão *"N*d*S+M"* (ex: `2d6+3`) e devolve um array com o resultado das faces geradas matematicamente via Pseudo-Random Number Generation (PRNG).
Esse endpoint é utilizado ativamente pelo jogador no painel (Front-end) e passivamente pelo AI-DM (quando o mestre detecta que uma resolução mecânica prévia é exigida para narração contínua).
