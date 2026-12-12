# Matriz de Rastreabilidade

Mapeia cada requisito de [REQUIREMENTS.md](./REQUIREMENTS.md) para os componentes, endpoints, eventos e entidades que o atendem.

**Legenda de status:** ✅ implementado · 🟡 documentado, pendente de código · 🔜 a implementar.

> Estado atual do projeto: Fases 1–9 concluídas — autenticação, presença em tempo real, criação/convite de partidas, engine de jogo, turnos, resultado, abandono, auditoria, scoreboard, reconexão e bot implementados e validados.

## Requisitos base

| ID | Requisito | Componentes | REST | Socket.IO | Entidades | Status |
| --- | --- | --- | --- | --- | --- | --- |
| R1 | Registro de usuários (username/password, armazenamento seguro) | `authController`, `authService`, `userRepository`, bcrypt | `POST /auth/register` | — | `User` | ✅ |
| R2 | Autenticação segura sem expor dados | `authService`, `authMiddleware`, JWT | `POST /auth/login`, `GET /auth/me`, `POST /auth/logout` | handshake JWT | `User` | ✅ |
| R3 | Mostrar usuários online | `socket/presence`, `socket` gateway | `GET /users/online` | `presence:online`, `presence:updated`, `lobby:listOnline` | (memória) | ✅ |
| R4.1 | Criar partida e convidar usuário online | `gameService`, `socket` gateway | `POST /games` | `invitation:send`, `invitation:received` | `Game`, `Invitation` | ✅ |
| R4.2 | Aceitar ou rejeitar convite | `gameService` | `POST /invitations/:id/accept`, `POST /invitations/:id/reject` | `invitation:respond`, `invitation:accepted`, `invitation:rejected` | `Invitation` | ✅ |
| R5.1 | Atualizar tabuleiro conforme o turno (jogada) | `gameEngineService`, `gameService` | `POST /games/:id/fleet`, `POST /games/:id/shots` | `game:placeFleet`, `game:fire`, `game:turn` | `Ship`, `Shot` | ✅ |
| R5.2 | Atualização simultânea em tempo real | `socket` gateway + rooms | `GET /games/:id` | `game:shotResult`, `game:state` | `Shot` | ✅ |
| R6 | Resultado final (vencedor/perdedor/empate) | `gameEngineService`, `gameService` | `GET /games/:id/result` | `game:over` | `Game` (`result`, `winnerId`) | ✅ |
| R7 | Abandono/desistência concede vitória ao adversário | `gameEngineService` | `POST /games/:id/abandon` | `game:abandon`, `game:opponentLeft`, `game:over` | `Game` (`abandonedById`) | ✅ |
| R8 | Monitoramento e logs (persistir no banco) | `auditService`, `auditLogRepository`, `errorHandler` | todos os fluxos | todos os fluxos | `AuditLog` | ✅ |

## Requisitos opcionais (nice-to-have)

| ID | Requisito | Componentes | REST | Socket.IO | Entidades | Status |
| --- | --- | --- | --- | --- | --- | --- |
| O1 | Placar / ranking público | `userService`, `userRepository` | `GET /scoreboard` | `presence:online` | `User` (`wins`, `draws`) | ✅ |
| O2 | Jogador Bot (PvC) | `botService`, `gameService` | `POST /games/vs-bot` | eventos de partida | `User` (`isBot`) | ✅ |
| O3 | Reconexão a partida iniciada | `socket` gateway, `gameService`, grace period | `GET /games/:id` | `game:reconnect`, `game:state` | `Ship`, `Shot` | ✅ |
| O4 | Painel do servidor em tempo real | `dashboard` (novo), `auditService` | `GET /admin/*` | `dashboard:stats` | `AuditLog`, presença | 🔜 |
| O5 | Implantação em nuvem | CI/CD, variáveis de ambiente | — | — | — | 🔜 |

## Requisitos não funcionais (transversais)

| Tema | Mecanismo | Documento |
| --- | --- | --- |
| Segurança de credenciais | hash bcrypt, `passwordHash` nunca serializado | [DATA_MODEL.md](./DATA_MODEL.md), [API.md](./API.md) |
| Autenticação | JWT no header / handshake | [ARCHITECTURE.md](./ARCHITECTURE.md) §3.3 |
| Consistência de estado | servidor como fonte de verdade; validação de turno/jogada | [ARCHITECTURE.md](./ARCHITECTURE.md) §3.4 |
| Observabilidade | logger + `AuditLog` persistido | [ARCHITECTURE.md](./ARCHITECTURE.md) §6 |
| Latência | engine de partidas em memória | [ARCHITECTURE.md](./ARCHITECTURE.md) §3.1 |
| Escalabilidade futura | adapter distribuído para presença (ex.: Redis) | [ARCHITECTURE.md](./ARCHITECTURE.md) §3.2 |

## Cobertura

- Requisitos base: **9/9** documentados.
- Nice-to-have: **5/5** documentados (O2, O4 e O5 permanecem como trabalho futuro explícito).
- Todo requisito base está ligado a pelo menos um endpoint REST, um evento Socket.IO ou uma entidade persistida.
