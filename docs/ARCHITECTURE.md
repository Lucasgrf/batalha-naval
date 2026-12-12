# Arquitetura

## 1. Estilo arquitetural

O projeto adota **arquitetura em camadas** com separação estrita de responsabilidades. O fluxo de uma requisição REST é:

```
route → controller → service → repository → model (Sequelize) → SQLite
```

Eventos Socket.IO reutilizam os mesmos **services**, garantindo que as regras de negócio existam em um único lugar independentemente do transporte.

```mermaid
flowchart TB
  subgraph Entrada
    HTTP[HTTP / Express Router]
    WS[Socket.IO Gateway]
  end

  subgraph Aplicação
    CTRL[Controllers]
    SVC[Services]
    ENG[Game Engine]
  end

  subgraph Dados
    REPO[Repositories]
    MODEL[Models Sequelize]
    DB[(SQLite)]
  end

  HTTP --> CTRL
  WS --> SVC
  CTRL --> SVC
  SVC --> ENG
  SVC --> REPO
  REPO --> MODEL
  MODEL --> DB
```

## 2. Estrutura de pastas

```
src/
├── config/          # Configuração do Sequelize/SQLite
├── controllers/     # Adaptação HTTP: parse do request e formatação da resposta
├── middlewares/     # Autenticação JWT, tratamento de erros, validação
├── models/          # Definição das entidades e associações (Sequelize)
├── repositories/    # Acesso a dados (queries encapsuladas sobre os models)
├── routes/          # Definição das rotas REST
├── services/        # Regras de negócio (auth, partidas, engine, auditoria)
└── socket/          # Gateway de eventos Socket.IO (fase de implementação)
```

| Camada | Responsabilidade | Não deve conter |
| --- | --- | --- |
| `routes` | Mapear verbo + URL para um controller e aplicar middlewares | Lógica de negócio |
| `controllers` | Traduzir HTTP ↔ domínio | Acesso direto ao banco |
| `services` | Regras de negócio e orquestração | Conhecimento de `req`/`res` |
| `repositories` | Queries e persistência | Regras de negócio |
| `models` | Estrutura e associações das tabelas | Regras de negócio |
| `socket` | Eventos em tempo real | Regras de negócio (delega aos services) |

## 3. Decisões de arquitetura

### 3.1 Engine em memória + persistência de eventos
Partidas em andamento são mantidas em um **registro em memória** (`Map<gameId, GameState>`), permitindo turnos com baixa latência e validações rápidas. No banco são persistidos:

- `Game` — status, jogadores, vencedor, resultado, turnos e timestamps;
- `Shot` — histórico completo de jogadas (auditoria/replay);
- `AuditLog` — eventos de servidor (login, início/fim de partida, erros).

Assim, a lista de partidas e o ranking sobrevivem a reinicializações, enquanto o estado volátil do tabuleiro é reconstruído a partir de `Shot`/`Ship` em caso de reconexão.

### 3.2 Presença online em memória
A lista de usuários online é derivada do registro de conexões Socket.IO (`userId → socketId`). Não é persistida, pois é estado efêmero de sessão. Em caso de múltiplas instâncias no futuro, deve migrar para um adapter distribuído (ex.: Redis).

### 3.3 Autenticação
- Senhas com hash **bcrypt** e campo `passwordHash` nunca serializado.
- Sessões via **JWT** (`JWT_SECRET`, `JWT_EXPIRES_IN`).
- REST: validação pelo middleware `authMiddleware`.
- Socket.IO: validação do token no handshake (`socket.handshake.auth.token`).

### 3.4 Confiabilidade
- O servidor é a **única fonte de verdade** do estado da partida; o cliente apenas envia intenções (`fire`, `placeFleet`, `abandon`).
- Toda jogada é validada (turno, coordenadas, repetição) antes de aplicar.
- Desconexões são tratadas: o jogo continua e a reconexão reidrata o estado.

## 4. Fluxos principais

### 4.1 Registro e autenticação

```mermaid
sequenceDiagram
  participant C as Cliente
  participant A as API
  participant S as AuthService
  participant DB as SQLite
  C->>A: POST /api/auth/register {username, password}
  A->>S: register()
  S->>S: bcrypt.hash(password)
  S->>DB: cria User
  S->>DB: AuditLog USER_REGISTER
  S-->>A: user + token JWT
  A-->>C: 201 {token, user}
```

### 4.2 Convite e aceite de partida

```mermaid
sequenceDiagram
  participant P1 as Jogador 1
  participant S as Socket.IO
  participant P2 as Jogador 2
  participant DB as SQLite
  P1->>S: invitation:send {inviteeId}
  S->>DB: cria Game(WAITING) + Invitation(PENDING)
  S-->>P2: invitation:received {invitation, inviter}
  P2->>S: invitation:respond {invitationId, accept:true}
  S->>DB: Invitation=ACCEPTED, Game=SETUP
  S-->>P1: invitation:accepted {game}
  S-->>P2: invitation:accepted {game}
```

### 4.3 Turnos e sincronização

```mermaid
sequenceDiagram
  participant P1 as Jogador 1
  participant ENG as Game Engine
  participant P2 as Jogador 2
  P1->>ENG: game:fire {gameId, x, y}
  ENG->>ENG: valida turno e coordenada
  ENG->>ENG: aplica tiro no tabuleiro de P2
  ENG-->>P1: game:shotResult {x, y, result}
  ENG-->>P2: game:shotResult {x, y, result}
  ENG-->>P1: game:turn {turnUserId: P2}
  ENG-->>P2: game:turn {turnUserId: P2}
  Note over ENG: Se toda a frota afundou → game:over
```

### 4.4 Abandono e fim de jogo

```mermaid
sequenceDiagram
  participant P1 as Jogador que abandona
  participant ENG as Game Engine
  participant P2 as Adversário
  P1->>ENG: game:abandon {gameId}
  ENG->>ENG: define vencedor = P2, status=ABANDONED
  ENG-->>P1: game:over {result:WIN, winnerId:P2}
  ENG-->>P2: game:over {result:WIN, winnerId:P2}
```

### 4.5 Reconexão

```mermaid
sequenceDiagram
  participant C as Cliente
  participant S as Socket.IO
  participant DB as SQLite
  C->>S: handshake {token}
  S->>S: valida JWT, entra em room user:{id}
  C->>S: game:reconnect {gameId}
  S->>DB: carrega Game + Ship + Shot
  S->>S: reconstroi GameState se necessário
  S-->>C: game:state {game, board, turn}
```

## 5. Diagrama de estados da partida

```mermaid
stateDiagram-v2
  [*] --> WAITING: Game + Invitation criados
  WAITING --> SETUP: convite aceito
  WAITING --> ABANDONED: convite rejeitado/expirado
  SETUP --> IN_PROGRESS: ambos posicionaram a frota
  IN_PROGRESS --> IN_PROGRESS: jogada válida
  IN_PROGRESS --> FINISHED: frota adversária destruída / empate
  IN_PROGRESS --> ABANDONED: jogador abandona/desconecta definitivamente
  FINISHED --> [*]
  ABANDONED --> [*]
```

## 6. Observabilidade

- **Logs de aplicação** em stdout (`console`), com prefixo `[socket]`, `[http]`, `[audit]`.
- **Logs de auditoria** persistidos em `AuditLog` (eventos de jogador, partida e erros).
- Nice-to-have: painel administrativo em tempo real consumindo a mesma origem de eventos.
