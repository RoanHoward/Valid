# Valid

**Anonymous polling platform powered by AI semantic search.**

[Live Demo →](https://valid.vercel.app)

---

## Overview

Valid is a zero-friction polling platform where anyone can ask a question and get real community answers,  no login, no profile, completely anonymous. AI-powered query matching ensures you find existing polls before creating duplicates, and "Group Choice" synthesizes the collective opinion from votes and comments.

---

## Features

### **AI Query Matching**
- Semantic search using OpenAI embeddings + pgvector
- Finds existing polls even if worded differently
- Smart routing: exact match, near match, or create new

### **Frictionless Voting**
- Browser fingerprinting for anonymous identity
- One vote per person, enforced at database level
- Live vote counts and percentage breakdowns

### **Community Discussion**
- Anonymous comments on any poll
- Upvote system for "most valid" insights
- Sort by new or top

### **Group Choice Synthesis**
- AI-generated summary of community consensus
- Combines vote data + top comments
- Cached and regenerated as activity grows

### **Auto-Generate Poll Options**
- GPT-4 suggests answer choices from your question
- Edit manually or use AI suggestions

---

## Tech Stack

- **Frontend**: Next.js 14 (App Router), React, TypeScript, Tailwind CSS
- **Backend**: Next.js API Routes
- **Database**: Supabase (PostgreSQL + pgvector extension)
- **AI**: OpenAI API (text-embedding-3-small, GPT-4o-mini)
- **Authentication**: Anonymous browser fingerprinting (FingerprintJS)
- **Hosting**: Vercel

---

## Key Implementation Details

### AI-Powered Query Matching
Every poll question is embedded as a 1536-dimension vector using OpenAI's `text-embedding-3-small` model. User queries are embedded and compared using cosine similarity via pgvector's `<=>` operator. Three routing outcomes:

- **Option 1** (similarity ≥ 0.78): Exact match → redirect to existing poll
- **Option 2** (0.55–0.78): Near match → show related polls + option to create own
- **Option 3** (< 0.55): No match → create new poll

### Database Schema Highlights
- Denormalized vote/comment counts for instant reads
- Triggers keep counts in sync automatically
- Row-level security (RLS) for public read, controlled writes
- `group_choice_cache` table stores AI synthesis with snapshot counts

### Anonymous Identity
Uses browser fingerprinting instead of accounts. Each fingerprint can vote once per poll (enforced by unique constraint on `poll_id` + `fingerprint`).

---

## Project Structure

```
valid/
├── app/
│   ├── page.tsx                    # Landing page (search + star field)
│   ├── search/page.tsx             # Query routing (Option 1/2/3)
│   ├── create/page.tsx             # Poll creation
│   ├── poll/[id]/page.tsx          # Poll display + voting + comments
│   └── api/
│       ├── match/route.ts          # AI query matching
│       ├── polls/route.ts          # Create poll
│       ├── vote/route.ts           # Cast/check votes
│       ├── comment/route.ts        # Post/fetch comments
│       ├── group-choice/route.ts   # AI synthesis
│       └── generate-options/route.ts  # Auto-generate poll options
├── lib/
│   ├── supabase/                   # Supabase client utilities
│   ├── fingerprint.ts              # Browser fingerprinting
│   └── utils.ts                    # Helper functions
├── types/
│   └── database.ts                 # TypeScript types for Supabase
└── schema.sql                      # Complete database schema
```

---

## Local Development

### Prerequisites
- Node.js 18+
- Supabase account
- OpenAI API key

### Setup

1. **Clone and install dependencies**
   ```bash
   git clone https://github.com/RoanHoward/valid.git
   cd valid
   npm install
   ```

2. **Set up Supabase**
   - Create a new Supabase project
   - Enable the `vector` extension: Database → Extensions → search "vector" → enable
   - Run `schema.sql` in the SQL Editor
   - Run `match_polls_function.sql` to add the pgvector search function

3. **Configure environment variables**
   ```bash
   cp .env.example .env.local
   ```
   Fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `OPENAI_API_KEY`

4. **Run locally**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000)

---



## Design Philosophy

**Zero friction**. No accounts, no profiles, no barriers. The entire flow from landing page → search → vote → comment is designed to feel instant. The space-travel animation when submitting a query reinforces the idea of "moving through a universe of questions."

**AI as infrastructure, not a feature**. The AI layer is invisible to users, they just type a question and are routed correctly. No "AI-powered search" badges or prompts.

**Community truth over artificial advice**. Group Choice synthesizes real votes and comments, not hallucinated answers. The AI is a summarizer, not the source. Insteaed of "chatting" something you can check if it's "valid"

---

## Future Enhancements

- Real-time vote updates (Supabase subscriptions)
- Country-based filtering with live translation
- Trending polls algorithm
- Poll expiration and archival
- Mobile app (React Native)


---

Built by Roan Howard
