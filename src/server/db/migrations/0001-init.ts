import "server-only";


// The whole schema, as Postgres left it after its nine migrations (supabase/migrations/), in MySQL.
// Written for MySQL 8 and MariaDB 10.11 alike: no RETURNING, no `AS new` upserts, no named time
// zones. Every time is DATETIME(3) in UTC — the connection's time zone is pinned to +00:00
// (client.ts) — and every time-zone rule lives in TypeScript (shared/utils/slots.ts).
//
// What Postgres judged in row-level security, triggers and functions is now the repos' to judge,
// each one beside the statement it guards. The checks below are the second line.

const ID = "CHAR(36) CHARACTER SET ascii COLLATE ascii_bin";

export const INIT = `
CREATE TABLE IF NOT EXISTS users (
  id         ${ID} NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY users_created_idx (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A browser's session: only the SHA-256 of its cookie is kept.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  user_id    ${ID} NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (token_hash),
  KEY sessions_user_idx (user_id),
  CONSTRAINT sessions_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A player's code for signing in on another device. Kept readable so the host can send it on.
CREATE TABLE IF NOT EXISTS login_codes (
  user_id    ${ID} NOT NULL,
  code       VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id),
  CONSTRAINT login_codes_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rooms (
  id               ${ID} NOT NULL,
  slug             VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  host_name        VARCHAR(30) NOT NULL,
  host_gender      ENUM('m', 'f') NOT NULL DEFAULT 'm',
  group_name       VARCHAR(60) NOT NULL,
  reason           ENUM('fired', 'quit', 'fed_up') NULL,
  timezone         VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'Asia/Jerusalem',
  window_start     DATE NOT NULL,
  window_end       DATE NOT NULL,
  day_start_hour   TINYINT NOT NULL,
  day_end_hour     TINYINT NOT NULL,
  voting_closes_at DATETIME(3) NOT NULL,
  status           ENUM('voting', 'locked', 'exited') NOT NULL DEFAULT 'voting',
  locked_slot      DATETIME(3) NULL,
  exited_at        DATETIME(3) NULL,
  created_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  locale           ENUM('he', 'en') NOT NULL DEFAULT 'he',
  PRIMARY KEY (id),
  UNIQUE KEY rooms_slug_key (slug),
  KEY rooms_exited_idx (status, exited_at),
  KEY rooms_created_idx (created_at),
  CONSTRAINT rooms_slug_valid CHECK (slug REGEXP '^[A-Za-z0-9_-]{6,16}$'),
  CONSTRAINT rooms_host_name_length CHECK (CHAR_LENGTH(host_name) BETWEEN 1 AND 30),
  CONSTRAINT rooms_group_name_length CHECK (CHAR_LENGTH(group_name) BETWEEN 1 AND 60),
  CONSTRAINT rooms_day_start_valid CHECK (day_start_hour BETWEEN 0 AND 23),
  CONSTRAINT rooms_day_end_valid CHECK (day_end_hour BETWEEN 1 AND 24),
  CONSTRAINT rooms_hours_valid CHECK (day_end_hour > day_start_hour),
  CONSTRAINT rooms_window_valid CHECK (DATEDIFF(window_end, window_start) BETWEEN 0 AND 6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The admin token's hash, apart from the room so no read of a room can carry it.
CREATE TABLE IF NOT EXISTS room_secrets (
  room_id          ${ID} NOT NULL,
  admin_token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  PRIMARY KEY (room_id),
  CONSTRAINT room_secrets_room_fk FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Which users are the room's host, one per device they opened the admin link on.
CREATE TABLE IF NOT EXISTS room_hosts (
  room_id    ${ID} NOT NULL,
  user_id    ${ID} NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (room_id, user_id),
  KEY room_hosts_user_idx (user_id),
  CONSTRAINT room_hosts_room_fk FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE,
  CONSTRAINT room_hosts_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS players (
  room_id      ${ID} NOT NULL,
  user_id      ${ID} NOT NULL,
  display_name VARCHAR(24) NOT NULL,
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (room_id, user_id),
  KEY players_user_idx (user_id),
  CONSTRAINT players_room_fk FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE,
  CONSTRAINT players_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT players_name_length CHECK (CHAR_LENGTH(TRIM(display_name)) BETWEEN 1 AND 24)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS votes (
  id         BIGINT NOT NULL AUTO_INCREMENT,
  room_id    ${ID} NOT NULL,
  user_id    ${ID} NOT NULL,
  slot_start DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY votes_room_user_key (room_id, user_id),
  KEY votes_user_idx (user_id),
  CONSTRAINT votes_room_fk FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE,
  CONSTRAINT votes_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS scores (
  id         BIGINT NOT NULL AUTO_INCREMENT,
  room_id    ${ID} NOT NULL,
  user_id    ${ID} NOT NULL,
  game       ENUM('runaway', 'trivia', 'catch', 'picture') NOT NULL,
  score      INT NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY scores_room_game_idx (room_id, game),
  KEY scores_user_idx (user_id),
  CONSTRAINT scores_room_fk FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE,
  CONSTRAINT scores_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  -- Light anti-cheat: nothing outside what the games can produce.
  CONSTRAINT scores_score_range CHECK (
    (game = 'runaway' AND score BETWEEN 250 AND 600000)
    OR (game = 'trivia' AND score BETWEEN 0 AND 1500)
    OR (game = 'catch' AND score BETWEEN -1000 AND 3000)
    OR (game = 'picture' AND score BETWEEN 0 AND 1500)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wall_messages (
  id           BIGINT NOT NULL AUTO_INCREMENT,
  room_id      ${ID} NOT NULL,
  user_id      ${ID} NOT NULL,
  display_name VARCHAR(24) NOT NULL,
  body         VARCHAR(140) NOT NULL,
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY wall_messages_room_idx (room_id, created_at),
  KEY wall_messages_poster_idx (room_id, user_id, created_at),
  KEY wall_messages_user_idx (user_id),
  CONSTRAINT wall_messages_room_fk FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE,
  CONSTRAINT wall_messages_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT wall_messages_body_length CHECK (CHAR_LENGTH(TRIM(body)) BETWEEN 1 AND 140)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One reaction per person per message, like WhatsApp. Binary collation, so one emoji never
-- compares equal to another.
CREATE TABLE IF NOT EXISTS wall_reactions (
  message_id BIGINT NOT NULL,
  user_id    ${ID} NOT NULL,
  room_id    ${ID} NOT NULL,
  emoji      VARCHAR(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (message_id, user_id),
  KEY wall_reactions_room_idx (room_id),
  KEY wall_reactions_user_idx (user_id),
  CONSTRAINT wall_reactions_message_fk FOREIGN KEY (message_id) REFERENCES wall_messages (id) ON DELETE CASCADE,
  CONSTRAINT wall_reactions_room_fk FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE,
  CONSTRAINT wall_reactions_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT wall_reactions_emoji_valid CHECK (emoji IN ('❤️', '😂', '😢', '🫡', '👏', '🔥'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The write routes' counts: one row per key per fixed window (docs/DECISIONS.md #15).
CREATE TABLE IF NOT EXISTS rate_limits (
  rate_key     VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  window_start DATETIME NOT NULL,
  hits         INT NOT NULL DEFAULT 1,
  PRIMARY KEY (rate_key, window_start),
  KEY rate_limits_window_idx (window_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;
