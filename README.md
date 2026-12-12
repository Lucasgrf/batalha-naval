# ⚓ Batalha Naval (Naval Battle)

![Node.js](https://img.shields.io/badge/Node.js-22+-339933?style=flat-square&logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?style=flat-square&logo=express&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?style=flat-square&logo=socket.io&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)
![SQLite](https://img.shields.io/badge/SQLite-Sequelize%206-003B57?style=flat-square&logo=sqlite&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=flat-square&logo=docker&logoColor=white)
[![Render](https://img.shields.io/badge/Live%20Demo-Render-46E3B7?style=flat-square&logo=render&logoColor=black)](https://batalha-naval-rytz.onrender.com)

Aplicação full-stack multiplayer de **Batalha Naval** em tempo real, desenvolvida com **Node.js + Express 5**, **Sequelize 6 + SQLite**, **Socket.IO 4** e **React 18 + Vite**.

🌐 **Demo ao vivo:** [https://batalha-naval-rytz.onrender.com](https://batalha-naval-rytz.onrender.com)

---

## ✨ Funcionalidades

- **Autenticação segura com JWT e bcrypt** — registro, login e validação de sessão tanto nas rotas REST quanto no handshake WebSocket.
- **Lobby e presença em tempo real** — lista de jogadores online atualizada dinamicamente, convites instantâneos (`invitation:send` / `invitation:respond`) e suporte a modo contra **Bot**.
- **Engine de jogo autoritativa no servidor** — posicionamento validado de frota (`10×10`), controle rigoroso de turnos, detecção de acerto/erro/navio afundado e encerramento automático.
- **Reconexão resiliente** — *grace period* em desconexões e reidratação completa do estado da partida via `game:reconnect`.
- **Placar e histórico** — ranking público (`/api/scoreboard`), estatísticas por jogador e histórico de partidas persistido no SQLite com trilha de auditoria (`AuditLogs`).
- **Interface tática em React** — tema *blueprint* naval, posicionamento interativo da frota, telemetria em tempo real e efeitos sonoros.
- **Pronto para produção** — imagem Docker unificada para **Render** e composição Docker com segmentação de redes (DMZ + rede interna) para demonstração local.

---

## 🏗️ Arquitetura

```mermaid
flowchart LR
  C["Cliente SPA (React + Vite)"] -- "REST /api" --> A["Express 5 API"]
  C -- "WebSocket" --> S["Socket.IO 4"]
  A --> SV["Services"]
  S --> SV
  SV --> R["Repositories (Sequelize)"]
  R --> DB[("SQLite")]
  SV --> ENG["Game Engine (em memória)"]
```

- **REST (`/api`)**: autenticação, consultas de usuários, placar, convites e histórico.
- **Socket.IO**: presença online, convites, posicionamento de frota, disparos por turno, reconexão e fim de partida.
- **SPA unificada**: em produção, o próprio Express serve os arquivos estáticos de `frontend/dist` na mesma porta da API e do WebSocket.

---

## 🛠️ Stack Tecnológica

| Camada | Tecnologias |
| --- | --- |
| **Backend** | Node.js, Express 5, Sequelize 6, SQLite3, JWT, bcrypt |
| **Tempo real** | Socket.IO 4 |
| **Frontend** | React 18, React Router 6, Vite 5, Socket.IO Client |
| **Testes** | Jest + Supertest (backend), Vitest + Testing Library (frontend) |
| **Infraestrutura** | Docker, Docker Compose, Nginx, Render |

---

## 🚀 Como executar localmente

### Pré-requisitos

- **Node.js** 18+ (recomendado 22+)
- **npm** 9+

### Instalação

```bash
git clone https://github.com/Lucasgrf/batalha-naval.git
cd batalha-naval

npm install
npm run build          # instala dependências do frontend e gera frontend/dist
cp .env.example .env   # configure JWT_SECRET e demais variáveis
```

### Execução

```bash
npm start              # produção (Express servindo API + Socket.IO + SPA em :3000)
npm run dev            # desenvolvimento backend com hot-reload (nodemon)
npm run frontend:dev   # desenvolvimento frontend com Vite
```

Acesse `http://localhost:3000` (ou a URL do Vite em desenvolvimento).

---

## 🧪 Testes

```bash
npm test               # executa a suíte de testes do backend (Jest)
npm run coverage       # gera relatório de cobertura do backend
npm run frontend:test  # executa os testes do frontend (Vitest)
```

---

## 🐳 Docker

O projeto oferece dois modos de containerização:

### 1. Imagem unificada (Produção / Render)

O `Dockerfile` na raiz compila o frontend (`frontend/dist`) e sobe o servidor Node.js servindo SPA, API REST e Socket.IO na mesma porta (`3000`):

```bash
docker build -t batalha-naval .
docker run -p 3000:3000 -e JWT_SECRET=seu-segredo-forte batalha-naval
```

### 2. Demo local com segmentação de redes (`docker-compose.yml`)

Separa o proxy reverso Nginx em uma rede de borda (`edge`) e isola o backend + SQLite em uma rede interna (`app`), sem exposição direta do backend para o host:

```
cliente ──▶ :8080 ─▶ [nginx] ──▶ [backend:3000] ──▶ volume SQLite
                      edge          app (internal)
```

```bash
cp .env.example .env   # ajuste JWT_SECRET
docker compose up -d --build
# Acesse http://localhost:8080
```

---

## ☁️ Deploy no Render

🌐 **Aplicação em produção:** [https://batalha-naval-rytz.onrender.com](https://batalha-naval-rytz.onrender.com)

O projeto está preparado para deploy no **Render** como Web Service (via `Dockerfile` ou ambiente Node nativo):

- **Docker**: utiliza o `Dockerfile` da raiz automaticamente.
- **Node nativo**:
  - **Build Command**: `npm install && npm run build`
  - **Start Command**: `npm start`
- **Health Check Path**: `/api/health`
- **Variáveis de ambiente recomendadas**:
  - `NODE_ENV=production`
  - `JWT_SECRET=<segredo-forte>`
  - `CORS_ORIGIN=*` (ou o domínio do serviço)
  - `DB_STORAGE=/app/data/database.sqlite` (caso utilize disco persistente)

---

## ⚙️ Variáveis de ambiente

| Variável | Default | Descrição |
| --- | --- | --- |
| `PORT` | `3000` | Porta do servidor HTTP/Socket.IO |
| `NODE_ENV` | `development` | Ambiente (`test` utiliza SQLite em memória) |
| `CORS_ORIGIN` | `*` | Origem permitida para o Socket.IO |
| `JWT_SECRET` | — | Segredo para assinatura de tokens JWT |
| `JWT_EXPIRES_IN` | `1d` | Tempo de expiração do token |
| `DB_STORAGE` | `./database.sqlite` | Caminho do arquivo SQLite |
| `DB_LOGGING` | `false` | Habilita logs de queries SQL |

---

## 📡 Visão geral da API e WebSockets

### Endpoints REST principais (`/api`)

- `GET /api/health` — status e uptime do servidor
- `GET /api/scoreboard` — ranking público de jogadores
- `POST /api/auth/register` · `POST /api/auth/login` · `GET /api/auth/me`
- `GET /api/users/online` · `GET /api/users/me/history`
- `GET /api/invitations` · `POST /api/invitations`
- `GET /api/games/:id` · `POST /api/games/bot`

### Eventos Socket.IO principais

- **Client → Server**: `lobby:listOnline`, `invitation:send`, `invitation:respond`, `game:placeFleet`, `game:fire`, `game:abandon`, `game:reconnect`
- **Server → Client**: `presence:online`, `presence:updated`, `invitation:received`, `invitation:accepted`, `invitation:rejected`, `game:opponentReady`, `game:start`, `game:turn`, `game:shotResult`, `game:state`, `game:over`, `game:opponentLeft`

---

## 📁 Estrutura do projeto

```text
.
├── server.js              # Bootstrap HTTP, Express, Socket.IO e sync do banco
├── src/
│   ├── config/            # Configuração do Sequelize/SQLite
│   ├── controllers/       # Camada HTTP
│   ├── middlewares/       # Autenticação JWT e tratamento global de erros
│   ├── models/            # Entidades Sequelize (User, Game, Ship, Shot, Invitation, AuditLog)
│   ├── repositories/      # Acesso e persistência de dados
│   ├── routes/            # Definição das rotas /api
│   ├── services/          # Regras de negócio, engine da partida, bot e auditoria
│   └── socket/            # Gateway Socket.IO, presença e emissores
├── frontend/              # Aplicação React + Vite (SPA)
├── tests/                 # Testes de integração e unidade do backend (Jest)
├── docs/                  # Documentação técnica detalhada
├── Dockerfile             # Build unificado para produção / Render
├── Dockerfile.backend     # Imagem isolada do backend para Docker Compose
└── docker-compose.yml     # Orquestração com segmentação de redes
```

---

## 📚 Documentação técnica

Consulte [`docs/`](./docs/README.md) para especificações completas:

- [Arquitetura](./docs/ARCHITECTURE.md)
- [Modelo de Dados](./docs/DATA_MODEL.md)
- [API REST](./docs/API.md) · [OpenAPI](./docs/openapi.yaml)
- [Eventos Socket.IO](./docs/SOCKET_EVENTS.md)
- [Requisitos](./docs/REQUIREMENTS.md) · [Rastreabilidade](./docs/REQUIREMENTS_TRACEABILITY.md)
- [Roadmap](./docs/ROADMAP.md)
