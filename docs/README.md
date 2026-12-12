# Documentação — Capstone Batalha Naval

Documentação técnica do jogo de Batalha Naval multiplayer, construído com **Node.js + Express 5 + Sequelize 6 + SQLite**, com comunicação em tempo real via **Socket.IO 4**.

## Índice

| Documento | Conteúdo |
| --- | --- |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Arquitetura em camadas, responsabilidades, diagrama de componentes e fluxos (Mermaid). |
| [DATA_MODEL.md](./DATA_MODEL.md) | Modelo de dados (ER), dicionário de tabelas, enums e mapeamento requisito → entidade. |
| [API.md](./API.md) | Referência da API REST (endpoints, payloads, respostas e erros). |
| [openapi.yaml](./openapi.yaml) | Especificação OpenAPI 3.0 da API REST. |
| [SOCKET_EVENTS.md](./SOCKET_EVENTS.md) | Catálogo de eventos Socket.IO (client ↔ server), rooms e sequências. |
| [REQUIREMENTS_TRACEABILITY.md](./REQUIREMENTS_TRACEABILITY.md) | Matriz de rastreabilidade requisito → componente → status. |
| [ROADMAP.md](./ROADMAP.md) | Fases de implementação ordenadas por prioridade e dependência. |

## Visão geral do sistema

```mermaid
flowchart LR
  C[Cliente / Frontend] -- REST /api --> A[Express API]
  C -- WebSocket --> S[Socket.IO]
  A --> SV[Services]
  S --> SV
  SV --> R[Repositories]
  R --> DB[(SQLite)]
  SV --> ENG[Game Engine em memória]
```

- **REST** cobre registro, login, consultas (online, placar, histórico) e operações atômicas.
- **Socket.IO** cobre os eventos em tempo real: presença, convites, turnos e resultado.
- **Engine em memória** mantém as partidas vivas; **SQLite** persiste partidas finalizadas, jogadas e logs de auditoria.

## Requisitos de origem

Os requisitos funcionais e não funcionais estão em [REQUIREMENTS.md](./REQUIREMENTS.md).

## Convenções

- Todos os endpoints REST são prefixados por `/api`.
- Autenticação por **JWT** no header `Authorization: Bearer <token>`.
- Nenhuma resposta expõe `passwordHash`.
- Coordenadas do tabuleiro: colunas `A–J` (índices `0–9` na API), linhas `1–10` (índices `0–9`). A API sempre trafega inteiros `x` (0–9) e `y` (0–9).
- Datas em **ISO 8601 UTC**.
