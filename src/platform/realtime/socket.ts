import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";

export function attachSocketServer(http: HttpServer, origins: string[]) {
  return new Server(http, {
    path: "/api/v1/socket.io",
    cors: { origin: origins, credentials:true },
    allowRequest(req, done) {
      const origin = req.headers.origin;
      const sameHost = origin === "http://"+req.headers.host || origin === "https://"+req.headers.host;
      done(null, origin === undefined || sameHost || origins.includes(origin));
    },
  });
}
