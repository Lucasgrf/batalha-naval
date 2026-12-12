# API REST

- **Base URL:** `http://localhost:3000/api`
- **Formato:** JSON (`Content-Type: application/json`)
- **Autenticação:** `Authorization: Bearer <jwt>` nos endpoints marcados com 🔒
- **Erros:** ver [formato padrão](#7-erros)

> Operações em tempo real (convites, turnos, resultado) acontecem via **Socket.IO**; consulte [SOCKET_EVENTS.md](./SOCKET_EVENTS.md). Esta API cobre autenticação, consultas e operações atômicas.

## 1. Health

### `GET /health`
Sem autenticação.

**200**
```json
{ "status": "ok", "uptime": 42.1, "timestamp": "2026-10-09T20:00:00.000Z" }
```

## 2. Autenticação

### `POST /auth/register`
Cria um usuário. Senha armazenada como hash bcrypt.

**Request**
```json
{ "username": "capitao", "password": "segredo123" }
```

**201**
```json
{
  "token": "eyJhbGciOi...",
  "user": { "id": "uuid", "username": "capitao", "wins": 0, "losses": 0, "draws": 0 }
}
```

**Erros:** `400` payload inválido · `409` username já existe.

### `POST /auth/login`
Autentica e retorna um JWT.

**Request**
```json
{ "username": "capitao", "password": "segredo123" }
```

**200**
```json
{
  "token": "eyJhbGciOi...",
  "user": { "id": "uuid", "username": "capitao", "wins": 3, "losses": 1, "draws": 1 }
}
```

**Erros:** `400` payload inválido · `401` credenciais inválidas.

### `GET /auth/me` 🔒
Retorna o usuário autenticado.

**200**
```json
{ "id": "uuid", "username": "capitao", "wins": 3, "losses": 1, "draws": 1, "isBot": false }
```

### `POST /auth/logout` 🔒
Encerra a sessão (invalida presença/register de logout).

**204** sem corpo.

## 3. Usuários

### `GET /users/online` 🔒
Lista usuários atualmente online.

**200**
```json
[ { "id": "uuid", "username": "capitao" }, { "id": "uuid", "username": "almirante" } ]
```

### `GET /users/:id` 🔒
Perfil público de um usuário.

**200**
```json
{ "id": "uuid", "username": "almirante", "wins": 5, "losses": 2, "draws": 0 }
```

**Erros:** `404` usuário não encontrado.

### `GET /scoreboard` 
Ranking público ordenado por `wins` desc, `draws` desc.

**Query:** `limit` (default 20, máx 100).

**200**
```json
[
  { "rank": 1, "userId": "uuid", "username": "almirante", "wins": 5, "losses": 2, "draws": 0 },
  { "rank": 2, "userId": "uuid", "username": "capitao", "wins": 3, "losses": 1, "draws": 1 }
]
```

## 4. Partidas

### `POST /games` 🔒
Cria uma partida e envia convite a um usuário online.

**Request**
```json
{ "inviteeId": "uuid-do-adversario" }
```

**201**
```json
{
  "game": { "id": "uuid", "status": "WAITING", "player1Id": "uuid", "player2Id": "uuid" },
  "invitation": { "id": "uuid", "status": "PENDING", "expiresAt": "2026-10-09T20:05:00.000Z" }
}
```

**Erros:** `400` convidar a si mesmo · `403` convidado offline · `404` usuário não encontrado · `409` convite pendente para o mesmo par.

### `POST /games/vs-bot` 🔒
Cria uma partida contra o jogador virtual (CPU). O bot aceita o convite e posiciona a frota automaticamente. O jogador autenticado só precisa posicionar a própria frota e atirar.

**201**
```json
{ "gameId": "uuid", "botId": "uuid" }
```

**Erros:** `401` não autenticado.

### `GET /games` 🔒
Histórico de partidas do usuário autenticado.

**Query:** `status` (opcional), `limit`, `offset`.

**200**
```json
[
  {
    "id": "uuid",
    "status": "FINISHED",
    "result": "WIN",
    "winnerId": "uuid",
    "opponent": { "id": "uuid", "username": "almirante" },
    "totalTurns": 24,
    "startedAt": "2026-10-09T20:00:00.000Z",
    "endedAt": "2026-10-09T20:10:00.000Z"
  }
]
```

### `GET /games/:id` 🔒
Retorna o estado da partida para o jogador autenticado. O tabuleiro do adversário vem **mascarado** (apenas resultados já revelados).

**200**
```json
{
  "game": { "id": "uuid", "status": "IN_PROGRESS", "turnUserId": "uuid", "totalTurns": 12 },
  "you": { "id": "uuid", "board": { "ships": [], "shotsReceived": [] } },
  "opponent": { "id": "uuid", "shotsFired": [] }
}
```

**Erros:** `403` não participante · `404` partida não encontrada.

### `GET /games/:id/result` 🔒
Resultado final para ambos os jogadores.

**200**
```json
{
  "gameId": "uuid",
  "status": "FINISHED",
  "result": "WIN",
  "winnerId": "uuid",
  "loserId": "uuid",
  "totalTurns": 24,
  "endedAt": "2026-10-09T20:10:00.000Z"
}
```

Em empate: `result: "DRAW"`, `winnerId: null`, `loserId: null`.

**Erros:** `404` partida não encontrada · `409` partida ainda em andamento.

## 5. Convites

### `POST /invitations/:id/accept` 🔒
Aceita um convite (somente o convidado). A partida vai para `SETUP`.

**200**
```json
{ "gameId": "uuid", "status": "SETUP" }
```

**Erros:** `403` não é o convidado · `404` convite inexistente · `409` convite já respondido · `410` expirado.

### `POST /invitations/:id/reject` 🔒
Rejeita um convite (somente o convidado).

**200**
```json
{ "invitationId": "uuid", "status": "REJECTED" }
```

**Erros:** `403` não é o convidado · `404` inexistente · `409` já respondido.

## 6. Setup e jogadas

### `POST /games/:id/fleet` 🔒
Posiciona a frota. Quando ambos os jogadores enviam, a partida passa a `IN_PROGRESS`.

**Request**
```json
{
  "ships": [
    { "type": "CARRIER", "positions": [{"x":0,"y":0},{"x":1,"y":0},{"x":2,"y":0},{"x":3,"y":0},{"x":4,"y":0}] },
    { "type": "DESTROYER", "positions": [{"x":0,"y":2},{"x":0,"y":3}] }
  ]
}
```

**200**
```json
{ "gameId": "uuid", "status": "SETUP", "waitingFor": "opponent" }
```
ou, se ambos prontos:
```json
{ "gameId": "uuid", "status": "IN_PROGRESS", "turnUserId": "uuid" }
```

**Erros:** `400` frota inválida (sobreposição, tamanho, fora do tabuleiro) · `403` não participante · `409` jogada fora da fase `SETUP` ou frota já enviada.

### `POST /games/:id/shots` 🔒
Realiza um disparo. Só o jogador do turno pode atirar.

**Request**
```json
{ "x": 4, "y": 7 }
```

**200**
```json
{
  "x": 4,
  "y": 7,
  "result": "HIT",
  "sunkShip": null,
  "turnUserId": "uuid-do-adversario",
  "turnNumber": 13,
  "gameOver": false
}
```

**Erros:** `400` coordenadas inválidas · `403` não participante · `409` fora do turno / célula já atingida / partida não iniciada.

### `POST /games/:id/abandon` 🔒
Abandona a partida; o adversário vence.

**200**
```json
{ "gameId": "uuid", "status": "ABANDONED", "winnerId": "uuid-do-adversario" }
```

**Erros:** `403` não participante · `409` partida já encerrada.

## 7. Erros

Formato padrão:

```json
{
  "error": "ConflictError",
  "message": "Não é o seu turno."
}
```

| Código | Significado |
| --- | --- |
| 400 | Requisição inválida / validação |
| 401 | Não autenticado / token inválido |
| 403 | Autenticado, mas sem permissão |
| 404 | Recurso não encontrado |
| 409 | Conflito de estado (turno, convite, duplicidade) |
| 410 | Convite expirado |
| 500 | Erro interno |

## 8. Mapa de implementação

| Recurso | Status |
| --- | --- |
| `/health` | ✅ implementado |
| `/auth/register`, `/auth/login`, `/auth/me`, `/auth/logout` | ✅ implementado |
| `/users/online`, `/users/:id` | ✅ implementado |
| `/scoreboard` | ✅ implementado (Fase 7) |
| `/games/*`, `/invitations/*` | ✅ implementado (Fases 3–5) |
| `/games/vs-bot` | ✅ implementado (Fase 9) |
