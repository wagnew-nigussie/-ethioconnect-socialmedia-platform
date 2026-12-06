import "dotenv/config";
import { createApp } from "./app.ts";
import { config } from "./config/index.ts";

const app = createApp();

app.listen(config.port, () => {
  console.log(`[EthioConnect] backend listening on http://localhost:${config.port} (${config.nodeEnv})`);
});
