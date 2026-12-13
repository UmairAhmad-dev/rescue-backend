import { PrismaPg } from "@prisma/adapter-pg";

export function createDatabaseAdapter(connectionString: string) {
  return new PrismaPg({ connectionString, options: "-c timezone=UTC", connectionTimeoutMillis: 5000 });
}
