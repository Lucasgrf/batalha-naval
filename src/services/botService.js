/**
 * Bot Service — Fase 9
 *
 * Lógica do jogador virtual (CPU):
 *  - Posicionamento aleatório de frota sem sobreposições.
 *  - Estratégia de disparo: "hunt & target" simplificada.
 *    • Modo HUNT: atira em células ainda não tentadas, com preferência
 *      por células em xadrez (paridade x+y) para maximizar cobertura.
 *    • Modo TARGET: após um HIT, tenta as células adjacentes até afundar.
 */

const FLEET_COMPOSITION = {
  CARRIER: 5,
  BATTLESHIP: 4,
  CRUISER: 3,
  SUBMARINE: 3,
  DESTROYER: 2,
};

const BOARD_SIZE = 10;

// ── Utilidades ─────────────────────────────────────────────────────────────

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function cellKey(x, y) {
  return `${x},${y}`;
}

// ── Posicionamento aleatório ────────────────────────────────────────────────

/**
 * Tenta posicionar um navio de `size` células a partir de (x, y) na direção dada.
 * Retorna as posições ou null se inválido/ocupado.
 */
function tryPlace(x, y, size, horizontal, occupied) {
  const positions = [];
  for (let i = 0; i < size; i++) {
    const cx = horizontal ? x + i : x;
    const cy = horizontal ? y : y + i;
    if (cx >= BOARD_SIZE || cy >= BOARD_SIZE) return null;
    const key = cellKey(cx, cy);
    if (occupied.has(key)) return null;
    positions.push({ x: cx, y: cy });
  }
  return positions;
}

/**
 * Gera um posicionamento aleatório completo da frota.
 * Retorna um array no mesmo formato aceito por gameService.placeFleet.
 */
function generateFleet() {
  const occupied = new Set();
  const ships = [];

  for (const [type, size] of Object.entries(FLEET_COMPOSITION)) {
    let placed = false;
    const attempts = shuffle(
      Array.from({ length: BOARD_SIZE * BOARD_SIZE * 2 }, (_, i) => ({
        x: Math.floor(Math.random() * BOARD_SIZE),
        y: Math.floor(Math.random() * BOARD_SIZE),
        horizontal: i % 2 === 0,
      }))
    );

    for (const { x, y, horizontal } of attempts) {
      const positions = tryPlace(x, y, size, horizontal, occupied);
      if (positions) {
        positions.forEach(({ x: cx, y: cy }) => occupied.add(cellKey(cx, cy)));
        ships.push({ type, positions });
        placed = true;
        break;
      }
    }

    if (!placed) {
      // Fallback determinístico se o random falhar (extremamente raro)
      return generateFleet();
    }
  }

  return ships;
}

// ── Estratégia de disparo ───────────────────────────────────────────────────

/**
 * Escolhe a próxima célula a atirar dado o histórico de tiros já realizados.
 *
 * @param {Array<{x, y, result}>} shotHistory  — tiros já efetuados pelo bot
 * @returns {{ x: number, y: number }}
 */
function chooseShot(shotHistory) {
  const fired = new Set(shotHistory.map(({ x, y }) => cellKey(x, y)));

  // Células que foram HIT mas ainda não SUNK (modo TARGET)
  const activeHits = shotHistory.filter((s) => s.result === 'HIT');

  if (activeHits.length > 0) {
    // Pega o HIT mais recente e tenta vizinhos não tentados
    for (const hit of [...activeHits].reverse()) {
      const neighbors = [
        { x: hit.x + 1, y: hit.y },
        { x: hit.x - 1, y: hit.y },
        { x: hit.x, y: hit.y + 1 },
        { x: hit.x, y: hit.y - 1 },
      ].filter(
        ({ x, y }) =>
          x >= 0 && x < BOARD_SIZE &&
          y >= 0 && y < BOARD_SIZE &&
          !fired.has(cellKey(x, y))
      );

      if (neighbors.length > 0) {
        return neighbors[Math.floor(Math.random() * neighbors.length)];
      }
    }
  }

  // Modo HUNT: preferência por paridade (xadrez) para máxima cobertura
  const parity = shotHistory.length % 2;
  const candidates = [];
  const fallback = [];

  for (let y = 0; y < BOARD_SIZE; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      if (!fired.has(cellKey(x, y))) {
        if ((x + y) % 2 === parity) {
          candidates.push({ x, y });
        } else {
          fallback.push({ x, y });
        }
      }
    }
  }

  const pool = candidates.length > 0 ? candidates : fallback;
  return pool[Math.floor(Math.random() * pool.length)];
}

// ── Criação do usuário bot ──────────────────────────────────────────────────

/**
 * Garante que existe um usuário bot no banco.
 * Reutiliza se já existir (evita duplicação).
 */
async function ensureBotUser(username = 'CPU') {
  const userRepository = require('../repositories/userRepository');
  const bcrypt = require('bcrypt');

  let baseUsername = username;
  let suffix = '';
  let bot;
  
  while (true) {
    bot = await userRepository.findByUsername(baseUsername + suffix);
    if (!bot) break;
    if (bot.isBot) return bot;
    suffix = suffix === '' ? '_bot' : `_bot_${Math.floor(Math.random() * 10000)}`;
  }

  const finalUsername = baseUsername + suffix;
  const passwordHash = await bcrypt.hash(`bot-${Date.now()}`, 10);
  return userRepository.create({ username: finalUsername, passwordHash, isBot: true });
}

// ── Fluxo completo do bot numa partida ─────────────────────────────────────

/**
 * Executa o turno do bot em uma partida.
 * Deve ser chamado quando `game.turnUserId === bot.id`.
 */
async function playBotTurn(gameId, botId) {
  const gameService = require('./gameService');
  const gameRepository = require('../repositories/gameRepository');

  // Busca histórico de tiros do bot nessa partida
  const allShots = await gameRepository.findShotsByGame(gameId);
  const botShots = allShots
    .filter((s) => s.shooterId === botId)
    .map((s) => ({ x: s.x, y: s.y, result: s.result }));

  const { x, y } = chooseShot(botShots);
  return gameService.fireShot(gameId, botId, x, y);
}

/**
 * Cria uma partida humano vs. bot.
 * O bot aceita automaticamente o convite e posiciona a frota.
 */
async function createBotGame(humanId) {
  const gameService = require('./gameService');
  const presence = require('../socket/presence');

  const bot = await ensureBotUser();

  // Adiciona bot à presença para passar a validação de "online"
  const BOT_SOCKET = `bot-socket-${bot.id}`;
  const wasAdded = presence.add(bot.id, BOT_SOCKET, { username: bot.username });

  try {
    // Humano convida o bot
    const { game, invitation } = await gameService.createGame(humanId, {
      inviteeId: bot.id,
    });

    // Bot aceita imediatamente
    await gameService.acceptInvitation(invitation.id, bot.id);

    // Bot posiciona a frota
    const fleet = generateFleet();
    await gameService.placeFleet(game.id, bot.id, fleet);

    return { gameId: game.id, botId: bot.id };
  } finally {
    // Remove presença temporária do bot (não ocupa slot de online real)
    if (wasAdded) {
      presence.remove(bot.id, BOT_SOCKET);
    }
  }
}

module.exports = {
  generateFleet,
  chooseShot,
  ensureBotUser,
  playBotTurn,
  createBotGame,
};
