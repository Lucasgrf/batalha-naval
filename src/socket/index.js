const authService = require('../services/authService');
const auditService = require('../services/auditService');
const gameService = require('../services/gameService');
const presence = require('./presence');
const emitter = require('./emitter');

function broadcastPresence(io) {
  io.emit('presence:online', { users: presence.listUsers() });
}

function reply(socket, ack, promise) {
  promise
    .then((data) => {
      if (typeof ack === 'function') {
        ack({ ok: true, data });
      }
    })
    .catch((err) => {
      const error = { code: err.code || 'ERROR', message: err.message };
      socket.emit('error', error);
      if (typeof ack === 'function') {
        ack({ ok: false, error });
      }
    });
}

function initSocket(io) {
  emitter.setIo(io);

  // Timers de grace period por userId (cancelados se o jogador reconectar)
  const gracePending = new Map();

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error('UNAUTHORIZED'));
    }

    try {
      socket.user = authService.verifyToken(token);
      return next();
    } catch (err) {
      return next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    const { id: userId, username } = socket.user;

    socket.join(`user:${userId}`);

    const justOnline = presence.add(userId, socket.id, { username });
    broadcastPresence(io);
    if (justOnline) {
      io.emit('presence:updated', { userId, status: 'ONLINE' });
    }

    // Cancela o timer de grace period se houver (reconexão antes do timeout)
    if (gracePending.has(userId)) {
      clearTimeout(gracePending.get(userId));
      gracePending.delete(userId);
    }

    socket.on('lobby:listOnline', (ack) => {
      const users = presence.listUsers();
      if (typeof ack === 'function') {
        ack({ ok: true, data: users });
      } else {
        socket.emit('presence:online', { users });
      }
    });

    socket.on('invitation:send', (payload, ack) => {
      reply(socket, ack, gameService.createGame(userId, payload || {}));
    });

    socket.on('invitation:respond', (payload, ack) => {
      const { invitationId, accept } = payload || {};
      const promise = accept
        ? gameService.acceptInvitation(invitationId, userId)
        : gameService.rejectInvitation(invitationId, userId);
      reply(socket, ack, promise);
    });

    socket.on('game:placeFleet', (payload, ack) => {
      const { gameId, ships } = payload || {};
      reply(socket, ack, gameService.placeFleet(gameId, userId, ships));
    });

    socket.on('game:fire', (payload, ack) => {
      const { gameId, x, y } = payload || {};
      reply(socket, ack, gameService.fireShot(gameId, userId, x, y));
    });

    socket.on('game:abandon', (payload, ack) => {
      const { gameId } = payload || {};
      reply(socket, ack, gameService.abandonGame(gameId, userId));
    });

    socket.on('game:reconnect', (payload, ack) => {
      const { gameId } = payload || {};
      gameService
        .getGameState(gameId, userId)
        .then((state) => {
          socket.emit('game:state', state);
          if (typeof ack === 'function') {
            ack({ ok: true, data: state });
          }
        })
        .catch((err) => {
          const error = { code: err.code || 'ERROR', message: err.message };
          socket.emit('error', error);
          if (typeof ack === 'function') {
            ack({ ok: false, error });
          }
        });
    });

    socket.on('disconnect', (reason) => {
      const wentOffline = presence.remove(userId, socket.id);
      broadcastPresence(io);

      if (wentOffline) {
        io.emit('presence:updated', { userId, status: 'OFFLINE' });
        auditService.record('USER_DISCONNECTED', `Usuário "${username}" desconectado.`, {
          userId,
          metadata: { reason },
        });

        // Janela de tolerância: aguarda RECONNECT_GRACE_MS antes de abandonar
        // partidas ativas. Se o jogador reconectar via game:reconnect o timer é cancelado.
        const GRACE_MS = Number(process.env.RECONNECT_GRACE_MS) || 30_000;

        const timer = setTimeout(async () => {
          gracePending.delete(userId);
          // Verifica se o usuário ainda está offline
          if (presence.isOnline(userId)) return;

          try {
            const activeGame = await gameService.findActiveGameForUser(userId);
            if (activeGame) {
              await gameService.abandonGame(activeGame.id, userId);
              console.log(`[socket] partida ${activeGame.id} abandonada por timeout de reconexão (user ${userId})`);
            }
          } catch (err) {
            console.error('[socket] erro ao abandonar por timeout:', err.message);
          }
        }, GRACE_MS);

        gracePending.set(userId, timer);
      }
    });

    auditService.record('USER_CONNECTED', `Usuário "${username}" conectado.`, {
      userId,
      metadata: { socketId: socket.id },
    });
  });
}

module.exports = { initSocket };
