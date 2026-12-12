# Eventos Socket.IO

Canal em tempo real para presença, convites, turnos, sincronização de tabuleiro e resultado.

- **URL:** `ws://localhost:3000` (mesmo host/porta do servidor HTTP)
- **Biblioteca:** `socket.io` v4
- **CORS:** definido por `CORS_ORIGIN`

## 1. Autenticação e rooms

O token JWT é enviado no handshake:

```js
const socket = io('http://localhost:3000', { auth: { token } });
```

O servidor valida o JWT em um middleware de handshake. Em caso de falha, a conexão é recusada com `error { code: 'UNAUTHORIZED' }`.

Ao conectar, o servidor adiciona o socket às rooms:

| Room | Descrição |
| --- | --- |
| `user:{userId}` | Canal privado do usuário (convites, notificações) |
| `game:{gameId}` | Canal da partida (entra ao aceitar/iniciar) |

O servidor também mantém um **registro de presença** em memória: `userId → { socketId, connectedAt, currentGameId }`.

## 2. Eventos Client → Server

| Evento | Payload | Descrição |
| --- | --- | --- |
| `lobby:listOnline` | — | Solicita a lista de usuários online. |
| `invitation:send` | `{ inviteeId }` | Convida um usuário online para uma partida. |
| `invitation:respond` | `{ invitationId, accept }` | Aceita (`true`) ou rejeita (`false`) um convite. |
| `game:placeFleet` | `{ gameId, ships }` | Envia o posicionamento da frota (fase `SETUP`). |
| `game:fire` | `{ gameId, x, y }` | Realiza um disparo (apenas no seu turno). |
| `game:abandon` | `{ gameId }` | Abandona a partida. |
| `game:reconnect` | `{ gameId }` | Reidrata o estado de uma partida em andamento. |

Eventos que alteram o estado usam **acknowledgement** (`callback`) com `{ ok: true, data }` ou `{ ok: false, error }`.

## 3. Eventos Server → Client

| Evento | Payload | Destino | Descrição |
| --- | --- | --- | --- |
| `presence:online` | `{ users: [{id, username}] }` | broadcast | Lista atualizada de online. |
| `presence:updated` | `{ userId, status }` | broadcast | Entrou/saiu (`ONLINE`/`OFFLINE`). |
| `invitation:received` | `{ invitation, game, inviter }` | `user:{inviteeId}` | Novo convite. |
| `invitation:accepted` | `{ game }` | `user:{inviterId}` | Convite aceito. |
| `invitation:rejected` | `{ invitationId }` | `user:{inviterId}` | Convite rejeitado. |
| `game:start` | `{ game, turnUserId }` | `game:{id}` | Frota de ambos pronta. |
| `game:opponentReady` | `{ userId }` | `game:{id}` | Um jogador posicionou a frota. |
| `game:state` | `{ game, board, turnUserId }` | socket (privado) | Estado após reconexão. |
| `game:turn` | `{ turnUserId, turnNumber }` | `game:{id}` | Mudança de turno. |
| `game:shotResult` | `{ shooterId, targetUserId, x, y, result, sunkShip }` | `game:{id}` | Resultado de um disparo. |
| `game:over` | `{ result, winnerId, loserId, game }` | `game:{id}` | Fim da partida. |
| `game:opponentLeft` | `{ userId, reason }` | `game:{id}` | Adversário abandonou/desconectou. |
| `error` | `{ code, message }` | socket | Erro de validação ou de estado. |

### Códigos de erro (`error.code`)

| Código | Significado |
| --- | --- |
| `UNAUTHORIZED` | Token ausente/inválido no handshake. |
| `USER_NOT_FOUND` | Usuário alvo inexistente. |
| `USER_OFFLINE` | Convite para usuário offline. |
| `INVITATION_EXPIRED` | Convite expirado. |
| `NOT_YOUR_TURN` | Disparo fora do turno. |
| `INVALID_MOVE` | Coordenada inválida ou repetida. |
| `NOT_PARTICIPANT` | Usuário não pertence à partida. |
| `GAME_ALREADY_OVER` | Partida já encerrada. |

## 4. Fluxo do lobby ao fim

```mermaid
sequenceDiagram
  participant P1 as Jogador 1
  participant S as Servidor
  participant P2 as Jogador 2

  P1->>S: connect(auth.token)
  P2->>S: connect(auth.token)
  S-->>P1: presence:online
  S-->>P2: presence:online

  P1->>S: invitation:send {inviteeId: P2}
  S-->>P2: invitation:received
  P2->>S: invitation:respond {accept: true}
  S-->>P1: invitation:accepted
  S-->>P2: invitation:accepted

  P1->>S: game:placeFleet
  S-->>P2: game:opponentReady
  P2->>S: game:placeFleet
  S-->>P1: game:start
  S-->>P2: game:start

  loop Turnos
    P1->>S: game:fire {x, y}
    S-->>P1: game:shotResult
    S-->>P2: game:shotResult
    S-->>P1: game:turn {turnUserId: P2}
    S-->>P2: game:turn {turnUserId: P2}
  end

  S-->>P1: game:over
  S-->>P2: game:over
```

## 5. Regras de negócio aplicadas no servidor

- **Fonte de verdade:** o cliente apenas envia intenções; o servidor recalcula e difunde o estado.
- **Validação de turno:** `game:fire` só é aceito do `turnUserId` corrente.
- **Validação de frota:** sem sobreposição, dentro do tabuleiro, conjuntos de embarcações corretos.
- **Sigilo:** o tabuleiro adversário nunca é enviado; apenas os tiros e resultados já revelados.
- **Reconexão:** `game:reconnect` retorna `game:state` reconstruído a partir de `Ship`/`Shot`/engine.
- **Tempo real:** público na room `game:{id}` recebe `game:shotResult`, `game:turn` e `game:over` simultaneamente.

## 6. Contrato de payloads (exemplos)

**`invitation:received`**
```json
{
  "invitation": { "id": "uuid", "status": "PENDING", "expiresAt": "2026-10-09T20:05:00.000Z" },
  "game": { "id": "uuid", "status": "WAITING" },
  "inviter": { "id": "uuid", "username": "capitao" }
}
```

**`game:shotResult`**
```json
{ "shooterId": "uuid", "targetUserId": "uuid", "x": 4, "y": 7, "result": "HIT", "sunkShip": null }
```

**`game:over`**
```json
{ "result": "WIN", "winnerId": "uuid", "loserId": "uuid", "game": { "id": "uuid", "status": "FINISHED", "totalTurns": 24 } }
```

## 7. Bots e Disconnect (Fases 8 e 9)

- **Turno do Bot**: Ao jogar contra a CPU (`isBot: true`), o servidor processa o tiro humano, emite `game:turn` passando o turno para o bot e, via `setImmediate`, o bot executa seu disparo. Em seguida, os clientes recebem o `game:shotResult` correspondente ao bot e um novo `game:turn` devolvendo o turno ao humano.
- **Desconexão e Tolerância**: Ao desconectar durante uma partida em andamento, o servidor inicia uma janela de tolerância (`RECONNECT_GRACE_MS`, por padrão 30s).
  - Se o jogador não enviar `game:reconnect` dentro da janela, o servidor aciona o abandono automático.
  - O adversário recebe `game:opponentLeft` com `reason: "ABANDONED"` e em seguida `game:over` (`result: "WIN"`).

## 8. Mapa de implementação

| Evento | Status |
| --- | --- |
| `connection` / `disconnect` + handshake JWT | ✅ implementado (`src/socket/index.js`) |
| `presence:online`, `presence:updated`, `lobby:listOnline` | ✅ implementado (`src/socket/presence.js`) |
| `invitation:*` | ✅ implementado (Fase 3) |
| `game:*` | ✅ implementado (Fases 4–5) |
| Timeout de desconexão e eventos do Bot | ✅ implementado (Fases 8 e 9) |
