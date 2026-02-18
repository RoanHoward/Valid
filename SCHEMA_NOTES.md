# Valid — Database Schema Decisions

## Tables Overview

| Table | Purpose |
|---|---|
| `polls` | Every question on the platform |
| `options` | Answer choices per poll (2–5) |
| `votes` | One vote per fingerprint per poll |
| `comments` | Anonymous comments on polls |
| `comment_votes` | Upvotes on comments (powers "most valid" sort) |
| `group_choice_cache` | Cached AI synthesis so we don't call OpenAI every load |

---

## Key Design Decisions

### 1. Fingerprint stored as plain TEXT
Browser fingerprints (e.g. from FingerprintJS) are hashed strings. We store them as-is. No PII, no accounts.

### 2. Denormalized vote counts
`vote_count` lives on both `polls` and `options`. This means rendering a poll page requires **zero aggregation queries** — just a single row read. Kept in sync automatically via Postgres triggers.

### 3. pgvector for AI matching
The `embedding` column on `polls` stores a 1536-dimension OpenAI vector. When a user types a query, we embed it and run a cosine similarity search. This is how "find the nearest poll" works — fast, cheap, and accurate.

### 4. Group Choice is cached, not live
Calling OpenAI on every poll view would burn budget fast. Instead, we generate the Group Choice synthesis server-side, cache it in `group_choice_cache`, and only regenerate when the vote or comment count meaningfully changes (threshold TBD — likely every 10 new votes or 5 new comments).

### 5. One vote per fingerprint enforced at DB level
The `UNIQUE (poll_id, fingerprint)` constraint on `votes` means even if client-side logic fails, the database will reject duplicate votes. Same pattern on `comment_votes`.

### 6. RLS (Row Level Security) enabled
Supabase exposes the DB directly to the frontend via API keys. RLS ensures users can only read/insert — never update or delete other people's data. The `group_choice_cache` is write-protected to server-side only.

---

## Next Step
With schema done, the next build step is:
1. Initialize the Next.js project
2. Connect Supabase client
3. Build the landing page (search bar + space animation)
