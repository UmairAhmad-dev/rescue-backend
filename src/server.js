
import "dotenv/config";
import app from "./app.js";
import prisma from "./config/prisma.js";

const PORT = process.env.PORT || 5000;
const HOST = "0.0.0.0";

const server = app.listen(PORT, HOST, () => {
  console.log(`Rescue 1122 Backend running on ${HOST}:${PORT}`);
  console.log(`Local health check: http://localhost:${PORT}/api/health`);
  console.log(`Mobile health check: http://192.168.1.8:${PORT}/api/health`);
});

const shutdown = async () => {
  console.log("Shutting down server...");

  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
