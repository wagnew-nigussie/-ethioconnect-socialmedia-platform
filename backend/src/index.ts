import "dotenv/config";
import http from "node:http";
import { createApp } from "./app.ts";
import { config } from "./config/index.ts";
import { initializeSocketServer } from "./sockets/socket.server.ts";
import { startStoryExpiryJob } from "./jobs/story-expiry.job.ts";
import { logger } from "./shared/logger.ts";

const app = createApp();
const server = http.createServer(app);
initializeSocketServer(server);
startStoryExpiryJob();

server.listen(config.port, () => {
  logger.info(`EthioConnect backend listening on http://localhost:${config.port}`, {
    env: config.nodeEnv,
  });
});
