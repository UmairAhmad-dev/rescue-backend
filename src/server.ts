import { createServer } from "node:http";
import { createPortal } from "./modules/hospital/routes.js";
import { z } from "zod";
import { config } from "dotenv";
import { createApp } from "./app.js";
import { parseEnv } from "./config/env.js";
import { attachSocketServer } from "./platform/realtime/socket.js";

config({ quiet: true });
const env = parseEnv(process.env);
const portal = createPortal(env.DATABASE_URL, z.string().min(32).parse(process.env.JWT_SECRET));
const http = createServer(createApp(env.CORS_ORIGINS, portal.router));
const io = attachSocketServer(http, env.CORS_ORIGINS);
portal.hub.attach(io);
portal.tracking.attach(io);

http.once("error", (err: NodeJS.ErrnoException) => {
  console.error("HTTP server error", err.code);
  process.exitCode = 1;
});
http.listen(env.PORT, () => console.log("RESCUE-IQ listening on port", env.PORT));

function shutdown() {
  void io.close().finally(portal.close);
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
