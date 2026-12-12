# Modelo de Dados

Banco: **SQLite** via Sequelize. Todas as tabelas usam `timestamps: true` (`createdAt`, `updatedAt`). O nome do modelo no código usa *singular + PascalCase* (ex.: `User`), e o Sequelize pluraliza as tabelas (ex.: `Users`).

## 1. Diagrama Entidade-Relacionamento

```mermaid
erDiagram
  USER ||--o{ GAME : "player1"
  USER ||--o{ GAME : "player2"
  USER ||--o{ GAME : "winner"
  USER ||--o{ INVITATION : "envia"
  USER ||--o{ INVITATION : "recebe"
  USER ||--o{ SHIP : "possui"
  USER ||--o{ SHOT : "dispara"
  USER ||--o{ AUDITLOG : "gera"
  GAME ||--o{ INVITATION : "possui"
  GAME ||--o{ SHIP : "contem"
  GAME ||--o{ SHOT : "contem"
  GAME ||--o{ AUDITLOG : "registra"

  USER {
    uuid id PK
    string username UK
    string passwordHash
    int wins
    int losses
    int draws
    boolean isBot
  }
  GAME {
    uuid id PK
    uuid player1Id FK
    uuid player2Id FK
    enum status
    enum result
    uuid winnerId FK
    uuid abandonedById FK
    int totalTurns
    date startedAt
    date endedAt
  }
  INVITATION {
    uuid id PK
    uuid gameId FK
    uuid inviterId FK
    uuid inviteeId FK
    enum status
    date expiresAt
  }
  SHIP {
    uuid id PK
    uuid gameId FK
    uuid userId FK
    enum type
    int size
    json positions
    boolean sunk
  }
  SHOT {
    uuid id PK
    uuid gameId FK
    uuid shooterId FK
    uuid targetUserId FK
    int turnNumber
    int x
    int y
    enum result
  }
  AUDITLOG {
    int id PK
    enum eventType
    text description
    uuid userId FK
    uuid gameId FK
    json metadata
  }
```

> O estado **online/presença** não é uma tabela: é derivado do registro de conexões Socket.IO em memória (ver [ARCHITECTURE.md §3.2](./ARCHITECTURE.md)).

## 2. Dicionário de dados

### User
| Campo | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| `id` | UUID | PK, default UUIDV4 | Identificador |
| `username` | STRING | único, 3–20, obrigatório | Nome de login |
| `passwordHash` | STRING | obrigatório | Hash bcrypt da senha (nunca exposto) |
| `wins` | INTEGER | default 0 | Partidas ganhas |
| `losses` | INTEGER | default 0 | Partidas perdidas |
| `draws` | INTEGER | default 0 | Empates |
| `isBot` | BOOLEAN | default false | Jogador virtual gerenciado pelo servidor |

### Game
| Campo | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| `id` | UUID | PK | Identificador |
| `player1Id` | UUID | FK User, obrigatório | Criador/desafiante |
| `player2Id` | UUID | FK User, nulo até o aceite | Adversário |
| `status` | ENUM | default `WAITING` | `WAITING`, `SETUP`, `IN_PROGRESS`, `FINISHED`, `ABANDONED` |
| `result` | ENUM | nulo em andamento | `WIN` ou `DRAW` |
| `winnerId` | UUID | FK User, nulo | Vencedor (nulo em empate) |
| `abandonedById` | UUID | FK User, nulo | Quem abandonou, se houver |
| `totalTurns` | INTEGER | default 0 | Nº de turnos concluídos |
| `startedAt` | DATE | nulo | Início efetivo (ambas frotas prontas) |
| `endedAt` | DATE | nulo | Fim da partida |

### Invitation
| Campo | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| `id` | UUID | PK | Identificador |
| `gameId` | UUID | FK Game, obrigatório | Partida vinculada |
| `inviterId` | UUID | FK User, obrigatório | Quem convidou |
| `inviteeId` | UUID | FK User, obrigatório | Quem foi convidado |
| `status` | ENUM | default `PENDING` | `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED` |
| `expiresAt` | DATE | nulo | Expiração do convite |

### Ship
| Campo | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| `id` | UUID | PK | Identificador |
| `gameId` | UUID | FK Game | Partida |
| `userId` | UUID | FK User | Dono da embarcação |
| `type` | ENUM | — | `CARRIER`, `BATTLESHIP`, `CRUISER`, `SUBMARINE`, `DESTROYER` |
| `size` | INTEGER | — | Tamanho em células |
| `positions` | JSON | — | Lista `[{x, y}]` ocupada |
| `sunk` | BOOLEAN | default false | Se já foi afundada |

### Shot
| Campo | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| `id` | UUID | PK | Identificador |
| `gameId` | UUID | FK Game | Partida |
| `shooterId` | UUID | FK User | Quem disparou |
| `targetUserId` | UUID | FK User | Alvo do disparo |
| `turnNumber` | INTEGER | — | Turno do disparo |
| `x` | INTEGER | 0–9 | Coluna |
| `y` | INTEGER | 0–9 | Linha |
| `result` | ENUM | — | `MISS`, `HIT`, `SUNK` |

### AuditLog
| Campo | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, autoincrement | Identificador |
| `eventType` | ENUM | obrigatório | Ver lista abaixo |
| `description` | TEXT | obrigatório | Descrição legível |
| `userId` | UUID | FK User, nulo | Usuário relacionado |
| `gameId` | UUID | FK Game, nulo | Partida relacionada |
| `metadata` | JSON | nulo | Dados adicionais (IP, payload, erro) |

**Valores de `eventType`:** `USER_REGISTER`, `USER_LOGIN`, `USER_LOGOUT`, `USER_CONNECTED`, `USER_DISCONNECTED`, `GAME_CREATED`, `INVITATION_SENT`, `INVITATION_ACCEPTED`, `INVITATION_REJECTED`, `GAME_START`, `MOVE_MADE`, `GAME_END`, `GAME_ABANDONED`, `ERROR`.

## 3. Regras de integridade

- `username` é único (unicidade garantida no banco).
- `Game.player1Id ≠ Game.player2Id`.
- Uma partida em `FINISHED`/`ABANDONED` possui `endedAt` preenchido.
- `result = DRAW` implica `winnerId` nulo; `result = WIN` implica `winnerId` preenchido.
- Não pode haver dois `Shot` com o mesmo `(gameId, x, y, targetUserId)`.

## 4. Configuração do tabuleiro

- Grade **10 × 10** (100 células), coordenadas `x, y ∈ [0, 9]`.
- Frota padrão (17 células):
  - `CARRIER` (5), `BATTLESHIP` (4), `CRUISER` (3), `SUBMARINE` (3), `DESTROYER` (2).
- Fim de jogo: quando as 17 células de um jogador forem atingidas.

## 5. Mapeamento requisito → entidade

| Requisito | Entidades / mecanismo |
| --- | --- |
| Registro de Usuários | `User` (+ bcrypt) |
| Autenticação Segura | `User.passwordHash` + JWT |
| Usuários Online | Registro em memória (sessões Socket.IO) |
| Criação e Gestão de Partidas | `Game` + `Invitation` |
| Sincronização do Jogo | `Ship` + `Shot` + engine em memória |
| Resultado Final | `Game.result`, `Game.winnerId` |
| Abandono/Desistência | `Game.status=ABANDONED`, `abandonedById`, `winnerId` |
| Monitoramento e Logs | `AuditLog` |
| Placar/Ranking | `User.wins`, `User.draws` |
| Jogador Bot | `User.isBot` |
| Reconexão | `Ship` + `Shot` (reidratação) |

## 6. Implementação atual

Já implementados em `src/models/`: `User`, `Game`, `AuditLog` e suas associações (`src/models/index.js`).
Ainda a implementar (documentados, sem código): `Invitation`, `Ship`, `Shot` — previstos para a fase de desenvolvimento.
