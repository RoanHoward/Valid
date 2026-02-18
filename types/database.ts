// ============================================================
// Valid — TypeScript types mirroring the Supabase schema
// ============================================================

export type Json = string | number | boolean | null | { [key: string]: Json } | Json[]

export interface Database {
  public: {
    Tables: {
      polls: {
        Row: {
          id: string
          question: string
          created_at: string
          creator_fp: string
          vote_count: number
          comment_count: number
          embedding: number[] | null
        }
        Insert: {
          id?: string
          question: string
          created_at?: string
          creator_fp: string
          vote_count?: number
          comment_count?: number
          embedding?: number[] | null
        }
        Update: Partial<Database['public']['Tables']['polls']['Insert']>
      }
      options: {
        Row: {
          id: string
          poll_id: string
          text: string
          vote_count: number
          position: number
          created_at: string
        }
        Insert: {
          id?: string
          poll_id: string
          text: string
          vote_count?: number
          position: number
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['options']['Insert']>
      }
      votes: {
        Row: {
          id: string
          poll_id: string
          option_id: string
          fingerprint: string
          created_at: string
        }
        Insert: {
          id?: string
          poll_id: string
          option_id: string
          fingerprint: string
          created_at?: string
        }
        Update: never
      }
      comments: {
        Row: {
          id: string
          poll_id: string
          option_id: string | null
          fingerprint: string
          body: string
          vote_count: number
          created_at: string
        }
        Insert: {
          id?: string
          poll_id: string
          option_id?: string | null
          fingerprint: string
          body: string
          vote_count?: number
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['comments']['Insert']>
      }
      comment_votes: {
        Row: {
          id: string
          comment_id: string
          fingerprint: string
          created_at: string
        }
        Insert: {
          id?: string
          comment_id: string
          fingerprint: string
          created_at?: string
        }
        Update: never
      }
      group_choice_cache: {
        Row: {
          id: string
          poll_id: string
          synthesis: string
          generated_at: string
          vote_snapshot: number
          comment_snapshot: number
        }
        Insert: {
          id?: string
          poll_id: string
          synthesis: string
          generated_at?: string
          vote_snapshot: number
          comment_snapshot: number
        }
        Update: Partial<Database['public']['Tables']['group_choice_cache']['Insert']>
      }
    }
  }
}

// ── Convenience types for use throughout the app ─────────────

export type Poll = Database['public']['Tables']['polls']['Row']
export type Option = Database['public']['Tables']['options']['Row']
export type Vote = Database['public']['Tables']['votes']['Row']
export type Comment = Database['public']['Tables']['comments']['Row']
export type CommentVote = Database['public']['Tables']['comment_votes']['Row']
export type GroupChoiceCache = Database['public']['Tables']['group_choice_cache']['Row']

// Poll with its options joined — the main shape used on the poll page
export type PollWithOptions = Poll & {
  options: Option[]
  group_choice?: string | null
  user_vote?: string | null  // option_id the current user voted for, if any
}

// Match result from AI similarity search
export type MatchResult = {
  poll: Poll
  similarity: number
  isExact: boolean
}
