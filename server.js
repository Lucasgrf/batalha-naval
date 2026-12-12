require('dotenv').config();

const path = require('path');
const fs = require('fs');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const { DataTypes } = require('sequelize');

const { sequelize } = require('./src/models');
const routes = require('./src/routes');
const { initSocket } = require('./src/socket');
const { notFound, errorHandler } = require('./src/middlewares/errorHandler');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CORS_ORIGIN || '*' },
});

app.set('io', io);
app.use(express.json());
app.use('/api', routes);

const frontendDist = path.join(__dirname, 'frontend', 'dist');
if (fs.existsSync(frontendDist)) {
  app.use(
    express.static(frontendDist, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.mpeg') || filePath.endsWith('.mp3')) {
          res.setHeader('Content-Type', 'audio/mpeg');
        }
      },
    }),
  );
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      return res.sendFile(path.join(frontendDist, 'index.html'));
    }
    next();
  });
}

app.use(notFound);
app.use(errorHandler);

initSocket(io);

const PORT = process.env.PORT || 3000;

// Migração pontual: `sequelize.sync()` não adiciona colunas a tabelas existentes.
async function ensureShotSunkShipColumn() {
  const qi = sequelize.getQueryInterface();
  try {
    const columns = await qi.describeTable('Shots');
    if (!columns.sunkShip) {
      await qi.addColumn('Shots', 'sunkShip', { type: DataTypes.STRING, allowNull: true });
      console.log('Migração aplicada: coluna Shots.sunkShip adicionada.');
    }
  } catch (err) {
    console.error('Falha ao migrar a coluna Shots.sunkShip:', err.message);
  }
}

sequelize
  .sync()
  .then(() => ensureShotSunkShipColumn())
  .then(() => {
    console.log('Database synchronized successfully.');
    server.listen(PORT, () => {
      console.log(`Server listening on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Error synchronizing the database:', err);
    process.exit(1);
  });

module.exports = { app, server, io };
