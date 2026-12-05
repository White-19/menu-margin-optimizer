import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { initDatabase } from './db.js';
import { createApiRouter } from './routes.js';

export function createApp(dbPath) {
  const db = initDatabase(dbPath);
  const app = express();

  app.use(cors());
  app.use(express.json());
  app.use('/api', createApiRouter(db));

  const clientDist = path.resolve(process.cwd(), 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  return { app, db };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const port = Number(process.env.PORT) || 3001;
  const { app } = createApp();
  app.listen(port, () => {
    console.log(`Menu Margin Optimizer API listening on http://localhost:${port}`);
  });
}
