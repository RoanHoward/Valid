-- ============================================================
-- VALID — Supabase PostgreSQL Schema
-- ============================================================
-- Run this in your Supabase SQL editor to initialize the DB.
-- ============================================================


-- ── POLLS ───────────────────────────────────────────────────
-- One row per question/poll that exists on the platform.
CREATE TABLE polls (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question        TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  creator_fp      TEXT NOT NULL,           -- browser fingerprint of creator
  vote_count      INT NOT NULL DEFAULT 0,  -- denormalized total for fast sort
  comment_count   INT NOT NULL DEFAULT 0,  -- denormalized total for fast sort
  embedding       VECTOR(1536)             -- OpenAI text-embedding for AI matching
);

-- Index for full-text search fallback and most-valid-of-day queries
CREATE INDEX polls_created_at_idx ON polls (created_at DESC);
CREATE INDEX polls_vote_count_idx ON polls (vote_count DESC);

-- pgvector index for fast nearest-neighbor matching
CREATE INDEX polls_embedding_idx ON polls
  USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);


-- ── OPTIONS ─────────────────────────────────────────────────
-- Each poll has 2-5 user options + 1 implicit "Group Choice".
-- "Group Choice" is NOT stored here — it is synthesized at runtime.
CREATE TABLE options (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id     UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  text        TEXT NOT NULL,
  vote_count  INT NOT NULL DEFAULT 0,   -- denormalized for fast render
  position    SMALLINT NOT NULL,        -- display order (0-indexed)
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX options_poll_id_idx ON options (poll_id);


-- ── VOTES ───────────────────────────────────────────────────
-- One vote per fingerprint per poll. Enforced by unique constraint.
CREATE TABLE votes (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id     UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  option_id   UUID NOT NULL REFERENCES options(id) ON DELETE CASCADE,
  fingerprint TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT one_vote_per_poll UNIQUE (poll_id, fingerprint)
);

CREATE INDEX votes_poll_id_idx ON votes (poll_id);
CREATE INDEX votes_fingerprint_idx ON votes (fingerprint);


-- ── COMMENTS ────────────────────────────────────────────────
-- Comments are attached to a poll. Optionally also to a specific option.
CREATE TABLE comments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id     UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  option_id   UUID,                           -- nullable: comment can be general
  fingerprint TEXT NOT NULL,
  body        TEXT NOT NULL,
  vote_count  INT NOT NULL DEFAULT 0,         -- "most valid" upvotes
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT fk_option FOREIGN KEY (option_id)
    REFERENCES options(id) ON DELETE SET NULL
);

CREATE INDEX comments_poll_id_idx ON comments (poll_id);
CREATE INDEX comments_vote_count_idx ON comments (vote_count DESC);


-- ── COMMENT VOTES ───────────────────────────────────────────
-- Upvotes on comments ("most valid" sort). One per fingerprint per comment.
CREATE TABLE comment_votes (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  comment_id  UUID NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  fingerprint TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT one_comment_vote UNIQUE (comment_id, fingerprint)
);

CREATE INDEX comment_votes_comment_id_idx ON comment_votes (comment_id);


-- ── GROUP CHOICE CACHE ──────────────────────────────────────
-- Stores the AI-synthesized Group Choice answer.
-- Invalidated and regenerated when vote_count or comment_count changes significantly.
CREATE TABLE group_choice_cache (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id         UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  synthesis       TEXT NOT NULL,        -- the AI-generated group answer text
  generated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  vote_snapshot   INT NOT NULL,         -- vote_count at time of generation
  comment_snapshot INT NOT NULL,        -- comment_count at time of generation

  CONSTRAINT unique_poll_cache UNIQUE (poll_id)
);


-- ============================================================
-- TRIGGERS — keep denormalized counts in sync
-- ============================================================

-- Auto-increment poll.vote_count and option.vote_count on insert
CREATE OR REPLACE FUNCTION increment_vote_counts()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE options SET vote_count = vote_count + 1 WHERE id = NEW.option_id;
  UPDATE polls   SET vote_count = vote_count + 1 WHERE id = NEW.poll_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_vote_insert
  AFTER INSERT ON votes
  FOR EACH ROW EXECUTE FUNCTION increment_vote_counts();

-- Auto-increment poll.comment_count on insert
CREATE OR REPLACE FUNCTION increment_comment_count()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE polls SET comment_count = comment_count + 1 WHERE id = NEW.poll_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_comment_insert
  AFTER INSERT ON comments
  FOR EACH ROW EXECUTE FUNCTION increment_comment_count();

-- Auto-increment comment.vote_count on upvote
CREATE OR REPLACE FUNCTION increment_comment_vote_count()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE comments SET vote_count = vote_count + 1 WHERE id = NEW.comment_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_comment_vote_insert
  AFTER INSERT ON comment_votes
  FOR EACH ROW EXECUTE FUNCTION increment_comment_vote_count();


-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================
-- Public can read everything. Writes are controlled per table.

ALTER TABLE polls          ENABLE ROW LEVEL SECURITY;
ALTER TABLE options        ENABLE ROW LEVEL SECURITY;
ALTER TABLE votes          ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments       ENABLE ROW LEVEL SECURITY;
ALTER TABLE comment_votes  ENABLE ROW LEVEL SECURITY;
ALTER TABLE group_choice_cache ENABLE ROW LEVEL SECURITY;

-- Polls: anyone can read and insert
CREATE POLICY "polls_read"   ON polls FOR SELECT USING (true);
CREATE POLICY "polls_insert" ON polls FOR INSERT WITH CHECK (true);

-- Options: anyone can read and insert
CREATE POLICY "options_read"   ON options FOR SELECT USING (true);
CREATE POLICY "options_insert" ON options FOR INSERT WITH CHECK (true);

-- Votes: anyone can read and insert (uniqueness enforced by constraint)
CREATE POLICY "votes_read"   ON votes FOR SELECT USING (true);
CREATE POLICY "votes_insert" ON votes FOR INSERT WITH CHECK (true);

-- Comments: anyone can read and insert
CREATE POLICY "comments_read"   ON comments FOR SELECT USING (true);
CREATE POLICY "comments_insert" ON comments FOR INSERT WITH CHECK (true);

-- Comment votes: anyone can read and insert
CREATE POLICY "comment_votes_read"   ON comment_votes FOR SELECT USING (true);
CREATE POLICY "comment_votes_insert" ON comment_votes FOR INSERT WITH CHECK (true);

-- Group choice cache: readable by all, only writable by service role (server-side)
CREATE POLICY "gc_cache_read" ON group_choice_cache FOR SELECT USING (true);


-- ============================================================
-- ENABLE PGVECTOR EXTENSION (run once per project)
-- ============================================================
-- Uncomment and run this first if pgvector is not already enabled:
-- CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================================
-- DONE — schema ready for Valid MVP
-- ============================================================
