import "server-only";
import { z } from "zod";

// Private values, server only: the database's, read here and handed to server/db/ alone. They are
// the ones hPanel shows for the database, apart, so a password never needs escaping into a URL.
const ServerEnvSchema = z.object({
  mysql: z.object({
    host: z.string().min(1),
    port: z.coerce.number().int().positive().default(3306),
    database: z.string().min(1),
    user: z.string().min(1),
    password: z.string().min(1),
  }),
});

export const serverEnv = ServerEnvSchema.parse({
  mysql: {
    host: process.env.MYSQL_HOST,
    port: process.env.MYSQL_PORT || undefined,
    database: process.env.MYSQL_DATABASE,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
  },
});
