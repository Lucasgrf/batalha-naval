# Roadmap de Implementação

Divide o desenvolvimento em fases ordenadas por **prioridade e dependência**, derivadas de [REQUIREMENTS.md](./REQUIREMENTS.md), [ARCHITECTURE.md](./ARCHITECTURE.md), [DATA_MODEL.md](./DATA_MODEL.md), [API.md](./API.md), [SOCKET_EVENTS.md](./SOCKET_EVENTS.md) e [REQUIREMENTS_TRACEABILITY.md](./REQUIREMENTS_TRACEABILITY.md).

## 1. Critérios de priorização

1. **Desbloqueio:** o que outros itens dependem vem primeiro (auth → presença → partidas → jogabilidade).
2. **Requisito base > nice-to-have:** atender 100% dos requisitos obrigatórios antes dos opcionais.
3. **Vertical slice:** cada fase entrega algo testável ponta a ponta (model → repository → service → controller/socket).
4. **Risco técnico:** integração Socket.IO, engine de turnos e reconexão são priorizados por serem os pontos de maior incerteza.

## 2. Visão geral

| Fase | Foco | Requisitos | Prioridade | Status |
| --- | --- | --- | --- | --- |
| 0 | Fundação (setup, models, servidor, docs) | — | — | ✅ Concluída |
| 1 | Autenticação e usuários | R1, R2 | P0 | ✅ Concluída |
| 2 | Presença online e lobby | R3 | P0 | ✅ Concluída |
| UI-1 | Frontend base (React) | R1–R3 (UI) | P1 | ✅ Concluída |
| 3 | Criação de partidas e convites | R4.1, R4.2 | P0 | ✅ Concluída |
| 4 | Engine de jogo e setup de frota | R5.1 | P0 | ✅ Concluída |
| 5 | Turnos em tempo real, resultado e abandono | R5.2, R6, R7 | P0 | ✅ Concluída |
| UI-2 | Frontend da partida (React) | R4–R7 (UI) | P1 | ✅ Concluída |
| 6 | Auditoria, erros e testes | R8 | P1 | ✅ Concluída |
| 7 | Placar / ranking | O1 | P2 | ✅ Concluída |
| 8 | Reconexão | O3 | P2 | ✅ Concluída |
| 9 | Jogador Bot | O2 | P3 | ✅ Concluída |
| 10 | Painel do servidor | O4 | P3 | 🔜 |
| 11 | Implantação em nuvem | O5 | P4 | 🔜 |

## 3. Dependências

```mermaid
flowchart LR
  F0[Fase 0 Fundação] --> F1[Fase 1 Auth]
  F1 --> F2[Fase 2 Presença/Lobby]
  F2 --> F3[Fase 3 Partidas/Convites]
  F3 --> F4[Fase 4 Engine/Setup]
  F4 --> F5[Fase 5 Turnos/Resultado/Abandono]
  F5 --> F6[Fase 6 Auditoria/Testes]
  F6 --> F7[Fase 7 Ranking]
  F5 --> F8[Fase 8 Reconexão]
  F5 --> F9[Fase 9 Bot]
  F6 --> F10[Fase 10 Dashboard]
  F8 --> F11[Fase 11 Nuvem]
  F9 --> F11
  F10 --> F11

  F1 --> UI1[UI-1 Frontend base React]
  F2 --> UI1
  F5 --> UI2[UI-2 Frontend partida React]
  UI1 --> UI2
```

## 4. Marcos (milestones)

| Marco | Fases | Critério |
| --- | --- | --- |
| **M1 — Base autenticada** | 1–2, UI-1 | Usuário registra, autentica-se e aparece em `/users/online`, inclusive pela UI React. |
| **M2 — Partida completa** | 3–5, UI-2 | Dois usuários jogam uma partida inteira em tempo real até o resultado, pela UI React. |
| **M3 — Entrega base** | 6 | 100% dos requisitos obrigatórios + logs persistidos + testes. |
| **M4 — Nice-to-have** | 7–11 | Ranking, reconexão, bot, dashboard e deploy. |

## 5. Detalhamento por fase

### Fase 0 — Fundação ✅
- **Entregue:** deps (`sqlite3`, `socket.io`), `User`/`Game`/`AuditLog`, `server.js` com Express + Socket.IO, `/api/health`, `.env.example` e toda a documentação.

### Fase 1 — Autenticação e usuários (P0) ✅
- **Objetivo:** registro e login seguros; base para tudo.
- **Requisitos:** R1, R2. **Depende de:** Fase 0.
- **Entregáveis:**
  - `userRepository` (create, findByUsername, findById, incrementStats).
  - `authService` (hash bcrypt, emissão/validação JWT), `userService`.
  - `authController`, `userController`, `authMiddleware`.
  - Rotas: `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`, `GET /users/:id`.
  - `auditService` gravando `USER_REGISTER`, `USER_LOGIN`, `USER_LOGOUT`.
- **Aceite:** senha nunca trafega/retorna em claro; `passwordHash` ausente de toda resposta; token valida em rota protegida; 401/409 corretos.
- **Demo:** registrar → login → `/auth/me` com Bearer.

### Fase 2 — Presença online e lobby (P0) ✅
- **Objetivo:** handshake autenticado e lista de usuários online.
- **Requisitos:** R3. **Depende de:** Fase 1.
- **Entregáveis:**
  - Middleware de handshake JWT do Socket.IO; registro de presença em memória (`userId → socketId`).
  - `socket/` gateway, room `user:{id}`.
  - Rotas: `GET /users/online`.
  - Eventos: `lobby:listOnline`, `presence:online`, `presence:updated`.
  - Desconexão remove da presença e emite `USER_DISCONNECTED`.
- **Aceite:** conexão sem token é recusada; lista online atualiza em tempo real entre múltiplos clientes.

### Fase 3 — Criação de partidas e convites (P0) ✅
- **Objetivo:** criar partida e negociar convite.
- **Requisitos:** R4.1, R4.2. **Depende de:** Fase 2.
- **Entregues:**
  - Modelo `Invitation` (+ associações e sincronização).
  - `gameRepository` (convites, jogos), `gameService` (create/accept/reject), `emitter` (rooms).
  - Rotas: `POST /games`, `POST /invitations/:id/accept`, `POST /invitations/:id/reject`.
  - Eventos: `invitation:send`, `invitation:received`, `invitation:respond`, `invitation:accepted`, `invitation:rejected`.
  - Expiração de convites (`INVITATION_TTL_MS`, default 5 min) e `AuditLog` de cada transição.
- **Aceite (validado no e2e):** só o convidado responde; convite para offline é `403 USER_OFFLINE`; estados `WAITING → SETUP` coerentes; `409` em dobro / `410 INVITATION_EXPIRED`.

### Fase 4 — Engine de jogo e setup de frota (P0) ✅
- **Objetivo:** estado da partida em memória e posicionamento da frota.
- **Requisitos:** R5.1. **Depende de:** Fase 3.
- **Entregues:**
  - Modelos `Ship` e `Shot`.
  - `gameEngineService`: criação de `GameState`, validação de frota (5 tipos, tamanhos, sem sobreposição, dentro do grid 10×10), transição `SETUP → IN_PROGRESS` quando ambos prontos; `buildFromDb` para reidratação.
  - Rota `POST /games/:id/fleet`; eventos `game:placeFleet`, `game:opponentReady`, `game:start`.
  - Room `game:{id}` gerida pelo `emitter`.
- **Aceite (validado no e2e):** frota inválida retorna `INVALID_MOVE`; partida só inicia com as duas frotas; tabuleiro adversarial permanece oculto até o fim.

### Fase 5 — Turnos, resultado e abandono (P0) ✅
- **Objetivo:** jogar a partida até o fim, com sincronização e desfecho.
- **Requisitos:** R5.2, R6, R7. **Depende de:** Fase 4.
- **Entregues:**
  - `POST /games/:id/shots`, `POST /games/:id/abandon`, `GET /games/:id`, `GET /games/:id/result`, `GET /games`.
  - Eventos: `game:fire`, `game:shotResult`, `game:turn`, `game:over`, `game:abandon`, `game:opponentLeft`.
  - Validação de turno/coordenada; detecção de naufrágio; fim por frota destruída; empate por `MAX_TURNS`; abandono concede vitória.
  - Persistência de `Shot`, `Game.status/result/winnerId/totalTurns`, atualização de `wins/losses/draws`.
- **Aceite (validado no e2e):** ambos recebem a jogada simultaneamente; `NOT_YOUR_TURN` fora do turno; resultado igual para os dois; abandono encerra com vencedor correto.

### Fase 6 — Auditoria, erros e testes (P1) ✅
- **Objetivo:** observabilidade e qualidade.
- **Requisitos:** R8. **Depende de:** Fase 5.
- **Entregáveis:** `auditLogRepository`; `AuditLog` completo (`GAME_CREATED`, `MOVE_MADE`, `GAME_END`, `GAME_ABANDONED`, `ERROR`); padronização de erros REST/socket; suíte Jest + Supertest (auth, partidas, engine) e testes de integração Socket.IO.
- **Aceite:** toda transição relevante gera log; `npm test` verde; cobertura dos services críticos.

### Fase 7 — Placar / ranking (P2, nice-to-have) ✅
- **Requisitos:** O1. **Depende de:** Fase 5.
- **Entregáveis:** `GET /scoreboard` (ordenado por `wins`, `draws`), cache de presença? opcional; exposição no lobby.
- **Aceite:** ranking reflete resultados reais; atualiza após cada partida.

### Fase 8 — Reconexão (P2) ✅
- **Requisitos:** O3. **Depende de:** Fase 5.
- **Entregáveis:** `game:reconnect` + `game:state`; reidratação de `GameState` a partir de `Ship`/`Shot`; janela de tolerância antes de tratar como abandono.
- **Aceite:** reconectar no meio da partida restaura tabuleiro, turno e histórico.

### Fase 9 — Jogador Bot (P3) ✅
- **Requisitos:** O2. **Depende de:** Fase 5.
- **Entregáveis:** `User.isBot`; IA de posicionamento e disparo no `gameEngineService`; criação de partida PvC via `POST /games/vs-bot`; `botService` com `generateFleet`, `chooseShot` (hunt & target) e `playBotTurn` automático.
- **Aceite:** jogador humano completa uma partida contra o bot sem intervenção.

### Fase 10 — Painel do servidor (P3)
- **Requisitos:** O4. **Depende de:** Fase 6.
- **Entregáveis:** endpoints `GET /admin/*` + evento `dashboard:stats`; visão de conectados, partidas ativas, estatísticas de conexão e erros (fonte: presença + `AuditLog`).
- **Aceite:** painel reflete o estado do servidor quase em tempo real.

### Fase 11 — Implantação em nuvem (P4)
- **Requisitos:** O5. **Depende de:** Fases 8–10.
- **Entregáveis:** variáveis de ambiente de produção, persistência do SQLite em volume, processo/gerenciador, CORS restrito, HTTPS/WSS, testes externos.
- **Aceite:** partida completa entre clientes externos via URL pública.

### Trilha Frontend — React (UI-1, UI-2)
Frontend em **React** (SPA), em trilha paralela ao backend, consumindo os mesmos contratos de [API.md](./API.md) e [SOCKET_EVENTS.md](./SOCKET_EVENTS.md).

- **Stack:** React 18 + Vite, `react-router-dom`, `socket.io-client`, cliente HTTP (`fetch`/`axios`) e Context API + hooks para estado.
- **Comunicação:** REST para autenticação e consultas; Socket.IO para presença, convites, turnos e resultado. O JWT vai no header REST e no handshake do socket.

#### UI-1 — Frontend base (P1)
- **Requisitos:** R1–R3 (interface). **Depende de:** Fases 1–2.
- **Entregáveis:** projeto Vite/React, roteamento, cliente HTTP com JWT, telas de registro/login, sessão persistida, lista de usuários online e envio de convite.
- **Aceite:** registrar/login pela UI e ver a lista de online atualizar em tempo real.

#### UI-2 — Frontend da partida (P1)
- **Requisitos:** R4–R7 (interface). **Depende de:** Fase 5 e UI-1.
- **Entregáveis:** tabuleiro 10×10, posicionamento de frota, notificação de convite (aceitar/recusar), realização de jogadas com indicação de turno e resultado (miss/hit/sunk), tela de fim de jogo (vitória/derrota/empate) e botão de desistência.
- **Aceite:** partida completa entre dois navegadores pela UI, com estado sincronizado em tempo real.

## 6. Definition of Done (por fase)

- Código segue as camadas definidas em [ARCHITECTURE.md](./ARCHITECTURE.md).
- Endpoints/eventos respondem exatamente ao contrato de [API.md](./API.md) e [SOCKET_EVENTS.md](./SOCKET_EVENTS.md).
- Entidades conforme [DATA_MODEL.md](./DATA_MODEL.md).
- Validações de erro cobrindo os códigos documentados.
- Logs de auditoria para os eventos da fase.
- Testes verdes (`npm test`).
- Interfaces (React) consumindo os contratos REST/Socket da fase correspondente.
- Requisitos da fase marcados como ✅ em [REQUIREMENTS_TRACEABILITY.md](./REQUIREMENTS_TRACEABILITY.md).

## 7. Riscos

| Risco | Fase | Mitigação |
| --- | --- | --- |
| Complexidade da engine de turnos | 4–5 | Começar com lógica pura e testes unitários antes do transporte. |
| Sincronização de estado divergente | 5, 8 | Servidor como fonte de verdade; reconexão via `Shot`/`Ship`. |
| Presença em memória não escala | 2, 11 | Abstrair registry para permitir adapter distribuído (Redis). |
| Cancelamento/expiração de convites | 3 | `expiresAt` + `status=EXPIRED` e logs. |
| Divergência entre UI e eventos socket | UI-2 | Estado derivado do servidor; reconciliar via `game:state` e `game:shotResult`. |
