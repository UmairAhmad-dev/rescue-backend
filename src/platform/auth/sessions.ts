import type { Router, RequestHandler } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { ApiError } from "../http/errors.js";

const claims = z.object({ sub: z.guid(), sid: z.guid() });
const denied = () => new ApiError(401, "SESSION_REQUIRED", "Sign in again to continue.");
const credentials = z.strictObject({
  phone: z.string().trim().min(1).max(64),
  password: z.string().min(1).refine(p => Buffer.byteLength(p) <= 72),
});
const options = { issuer: "rescue-iq", audience: "rescue-api" };
const cookie = { httpOnly: true, sameSite: "strict" as const, path: "/api/v1", secure: process.env.NODE_ENV === "production" };

export function verifySessionToken(token:string,secret:string){
  return claims.parse(jwt.verify(token,secret,{...options,algorithms:["HS256"]}));
}

export function sessions(router: Router, prisma: PrismaClient, secret: string, revoked:()=>void): RequestHandler {
  router.post("/sessions", async (req, res) => {
    if (!req.is("application/json")) throw denied();
    const input = credentials.parse(req.body);
    const result = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE phone=${input.phone} FOR UPDATE`;
      const user = await tx.user.findUnique({ where: { phone: input.phone } });
      if (!user || user.disabledAt || (user.lockedUntil && user.lockedUntil > new Date())) return null;
      if (!await bcrypt.compare(input.password, user.passwordHash)) {
        const failures = user.failures + 1;
        await tx.user.update({ where: { id: user.id }, data: failures >= 5 ?
          { failures: 0, lockedUntil: new Date(Date.now()+900000) } : { failures } });
        return null;
      }
      const roles = await tx.roleGrant.findMany({
        where: { userId: user.id, endedAt: null, grantedAt: { lte: new Date() } },
        select: { role: true, hospitalId: true },
      });
      if (!roles.length) return null;
      await tx.user.update({ where: { id: user.id }, data: { failures: 0, lockedUntil: null } });
      const session = await tx.session.create({ data: { userId: user.id, expiresAt: new Date(Date.now()+8*3600000) } });
      return { session, roles };
    });
    if (!result) throw new ApiError(401, "LOGIN_FAILED", "Check your sign-in details or try again later.");
    const { session, roles } = result;
    const token = jwt.sign({ sid: session.id }, secret, { ...options, subject: session.userId, expiresIn: "8h" });
    const web = req.get("X-Portal") === "web";
    if (web) res.cookie("riq", token, cookie);
    res.status(201).json({ data: { roles, expiresAt: session.expiresAt, ...(!web && { accessToken: token }) } });
  });

  const authenticate: RequestHandler = async (req, res, next) => {
    const token = req.get("Authorization")?.match(/^Bearer (.+)$/)?.[1] ??
      (req.get("X-Portal") === "web" ? req.get("Cookie")?.match(/(?:^|; *)riq=([^;]+)/)?.[1] : undefined);
    if (!token) throw denied();
    let identity;
    try { identity = verifySessionToken(token,secret); }
    catch { throw denied(); }
    const { sub, sid } = identity;
    const now = new Date();
    const valid = await prisma.session.updateMany({
      where: { id: sid, userId: sub, revokedAt: null, expiresAt: { gt: now },
        lastActiveAt: { gt: new Date(Date.now()-1800000) }, user: { disabledAt: null } },
      data: { lastActiveAt: now },
    });
    if (!valid.count) throw denied();
    res.locals.identity = identity;
    next();
  };
  router.delete("/sessions/current", authenticate, async (_req,res) => {
    await prisma.session.update({ where: { id: res.locals.identity.sid }, data: { revokedAt: new Date() } });
    revoked();
    res.clearCookie("riq",cookie).sendStatus(204);
  });
  router.get("/me", authenticate, async (_req,res) => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: res.locals.identity.sub },
      select: { id: true, name: true, viaRoleGrant_user: {
        where: { endedAt: null, grantedAt: { lte: new Date() } },
        select: { role: true, hospitalId: true, hospital: { select: { name: true, ownership: true } } },
      } },
    });
    res.json({ data: { id: user.id, name: user.name, roles: user.viaRoleGrant_user } });
  });
  return authenticate;
}
