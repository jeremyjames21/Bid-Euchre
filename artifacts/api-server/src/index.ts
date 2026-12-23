import app from "./app";
import { logger } from "./lib/logger";
import { attachGameSocket } from "./game/socket";
import { ensureSchema } from "./game/ensureSchema";

const rawPort = process.env["PORT"] || "3000";
const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

try {
  await ensureSchema();
} catch (err) {
  logger.fatal({ err }, "Could not prepare the database");
  throw err;
}

const server = app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});

attachGameSocket(server);
