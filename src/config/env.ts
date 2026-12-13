import { z } from "zod";

const origin = z.url({ protocol: /^https?$/ }).refine(value => {
  try {
    return new URL(value).origin === value;
  } catch {
    return false;
  }
});

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }).refine(value => {
    try {
      const url = new URL(value);
      return Boolean(url.hostname && url.pathname.length > 1);
    } catch {
      return false;
    }
  }),
  CORS_ORIGINS: z.string().optional()
    .transform(value => value === undefined ? [] : value.split(",").map(item => item.trim()))
    .pipe(z.array(origin)),
});

export function parseEnv(input: NodeJS.ProcessEnv) {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fields = Object.keys(result.error.flatten().fieldErrors);
    throw new Error("Invalid environment variables: " + fields.join(", "));
  }
  return result.data;
}
