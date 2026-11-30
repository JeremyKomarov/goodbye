import "server-only";
import { z } from "zod";

// Private values, server only. The secret key bypasses row-level security, so it is read here
// and handed to server/db/ alone. The MySQL values are the ones hPanel shows for the database,
// apart, so a password never needs escaping into a URL.
const ServerEnvSchema = z.object({
  supabaseSecretKey: z.string().min(1),
  mysql: z.object({
    host: z.string().min(1),
    port: z.coerce.number().int().positive().default(3306),
    database: z.string().min(1),
    user: z.string().min(1),
    password: z.string().min(1),
  }),
});

export const serverEnv = ServerEnvSchema.parse({
  supabaseSecretKey: process.env.SUPABASE_SECRET_KEY,
  mysql: {
    host: process.env.MYSQL_HOST,
    port: process.env.MYSQL_PORT || undefined,
    database: process.env.MYSQL_DATABASE,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
  },
});
