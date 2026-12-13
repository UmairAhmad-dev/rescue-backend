import express from "express";
import request from "supertest";
import { expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { parseEnv } from "../src/config/env.js";
import { handleError } from "../src/platform/http/errors.js";
import { createDatabaseAdapter } from "../src/platform/db/adapter.js";

const origin = "http://localhost:5173";
const app = createApp([origin]);
const path = "/api/v1/health";

it("reports liveness without a database connection", async () => {
  const response = await request(app).get(path).set("Origin", origin)
    .expect(200, { status: "ok" })
    .expect("Access-Control-Allow-Origin", origin)
    .expect("X-Content-Type-Options", "nosniff");
  expect(response.headers["x-powered-by"]).toBeUndefined();
});

it("does not grant browser access to unknown origins", async () => {
  const response = await request(app).get(path).set("Origin", "https://example.org");
  expect(response.headers["access-control-allow-origin"]).toBeUndefined();
});

it("returns JSON for missing routes", async () => {
  const response = await request(app).get("/unknown").expect(404);
  expect(response.body.error.code).toBe("NOT_FOUND");
});

it("rejects malformed JSON without echoing it", async () => {
  const response = await request(app).post(path).type("json").send("{private").expect(400);
  expect(response.body.error.code).toBe("INVALID_JSON");
  expect(response.text).not.toContain("private");
});

it("limits request bodies", async () => {
  await request(app).post(path).send({ text: "x".repeat(110000) }).expect(413);
});

it("keeps unexpected failures private", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const failing = express();
  failing.get("/", () => { throw new Error("sensitive detail"); });
  failing.use(handleError);
  const response = await request(failing).get("/").expect(500);
  expect(response.body.error.code).toBe("INTERNAL_ERROR");
  expect(response.text).not.toContain("sensitive detail");
  expect(log).toHaveBeenCalledWith("Unexpected request error");
});

it("validates settings and constructs a disconnected adapter", () => {
  const env = parseEnv({ DATABASE_URL: "postgresql://localhost/test" });
  expect(env.PORT).toBe(5000);
  expect(env.CORS_ORIGINS).toEqual([]);
  expect(createDatabaseAdapter(env.DATABASE_URL).provider).toBe("postgres");
});

it("reports invalid fields without values", () => {
  expect(() => parseEnv({ DATABASE_URL: "secret", PORT: "0", CORS_ORIGINS: "*" }))
    .toThrow(/^Invalid environment variables: PORT, DATABASE_URL, CORS_ORIGINS$/);
});
