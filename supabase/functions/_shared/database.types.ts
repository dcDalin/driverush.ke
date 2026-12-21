export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      advertisers: {
        Row: {
          archived_at: string | null;
          contact_email: string | null;
          contact_name: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          kind: Database["public"]["Enums"]["advertiser_kind"];
          name: string;
          notes: string | null;
          school_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          contact_email?: string | null;
          contact_name?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["advertiser_kind"];
          name: string;
          notes?: string | null;
          school_id?: string | null;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          contact_email?: string | null;
          contact_name?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["advertiser_kind"];
          name?: string;
          notes?: string | null;
          school_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "advertisers_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      catalog_blocks: {
        Row: {
          content_hash: string;
          id: string;
          level_id: string;
          position: number;
          retired_at: string | null;
          revision: number;
          scored: boolean;
          skills: string[];
          type: string;
          updated_at: string;
          weight: number;
        };
        ComputedFields: never;
        Insert: {
          content_hash: string;
          id: string;
          level_id: string;
          position: number;
          retired_at?: string | null;
          revision?: number;
          scored: boolean;
          skills?: string[];
          type: string;
          updated_at?: string;
          weight: number;
        };
        Update: {
          content_hash?: string;
          id?: string;
          level_id?: string;
          position?: number;
          retired_at?: string | null;
          revision?: number;
          scored?: boolean;
          skills?: string[];
          type?: string;
          updated_at?: string;
          weight?: number;
        };
        Relationships: [
          {
            foreignKeyName: "catalog_blocks_level_id_fkey";
            columns: ["level_id"];
            isOneToOne: false;
            referencedRelation: "catalog_levels";
            referencedColumns: ["id"];
          },
        ];
      };
      catalog_challenges: {
        Row: {
          content_hash: string;
          id: string;
          kind: string;
          retired_at: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          content_hash: string;
          id: string;
          kind: string;
          retired_at?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          content_hash?: string;
          id?: string;
          kind?: string;
          retired_at?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      catalog_courses: {
        Row: {
          id: string;
          position: number;
          retired_at: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          position: number;
          retired_at?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          position?: number;
          retired_at?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      catalog_level_aliases: {
        Row: {
          alias: string;
          level_id: string;
        };
        ComputedFields: never;
        Insert: {
          alias: string;
          level_id: string;
        };
        Update: {
          alias?: string;
          level_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "catalog_level_aliases_level_id_fkey";
            columns: ["level_id"];
            isOneToOne: false;
            referencedRelation: "catalog_levels";
            referencedColumns: ["id"];
          },
        ];
      };
      catalog_levels: {
        Row: {
          challenge_id: string | null;
          content_hash: string;
          course_id: string;
          difficulty: string;
          id: string;
          kind: Database["public"]["Enums"]["level_kind"];
          lesson_id: string | null;
          n: number;
          position: number;
          retired_at: string | null;
          revision: number;
          title: string;
          unit_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          challenge_id?: string | null;
          content_hash: string;
          course_id: string;
          difficulty: string;
          id: string;
          kind: Database["public"]["Enums"]["level_kind"];
          lesson_id?: string | null;
          n: number;
          position: number;
          retired_at?: string | null;
          revision?: number;
          title: string;
          unit_id: string;
          updated_at?: string;
        };
        Update: {
          challenge_id?: string | null;
          content_hash?: string;
          course_id?: string;
          difficulty?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["level_kind"];
          lesson_id?: string | null;
          n?: number;
          position?: number;
          retired_at?: string | null;
          revision?: number;
          title?: string;
          unit_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "catalog_levels_challenge_id_fkey";
            columns: ["challenge_id"];
            isOneToOne: false;
            referencedRelation: "catalog_challenges";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "catalog_levels_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "catalog_courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "catalog_levels_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "catalog_units";
            referencedColumns: ["id"];
          },
        ];
      };
      catalog_meta: {
        Row: {
          hash: string;
          id: boolean;
          synced_at: string;
        };
        ComputedFields: never;
        Insert: {
          hash: string;
          id?: boolean;
          synced_at?: string;
        };
        Update: {
          hash?: string;
          id?: boolean;
          synced_at?: string;
        };
        Relationships: [];
      };
      catalog_signs: {
        Row: {
          category: string;
          code: string;
          name: string;
          pelican_id: string | null;
          retired_at: string | null;
          signs3d_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          code: string;
          name: string;
          pelican_id?: string | null;
          retired_at?: string | null;
          signs3d_id?: string | null;
          updated_at?: string;
        };
        Update: {
          category?: string;
          code?: string;
          name?: string;
          pelican_id?: string | null;
          retired_at?: string | null;
          signs3d_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      catalog_skills: {
        Row: {
          id: string;
          retired_at: string | null;
          title: string;
          unit_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          retired_at?: string | null;
          title: string;
          unit_id: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          retired_at?: string | null;
          title?: string;
          unit_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "catalog_skills_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "catalog_units";
            referencedColumns: ["id"];
          },
        ];
      };
      catalog_units: {
        Row: {
          course_id: string;
          id: string;
          position: number;
          retired_at: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          course_id: string;
          id: string;
          position: number;
          retired_at?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          course_id?: string;
          id?: string;
          position?: number;
          retired_at?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "catalog_units_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "catalog_courses";
            referencedColumns: ["id"];
          },
        ];
      };
      cost_categories: {
        Row: {
          archived_at: string | null;
          channel: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          kind: string;
          name: string;
          segment: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          channel?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind: string;
          name: string;
          segment: string;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          channel?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: string;
          name?: string;
          segment?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      cost_entries: {
        Row: {
          amount_kes: number;
          category_id: string;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          ends_on: string;
          id: string;
          note: string | null;
          starts_on: string;
          updated_at: string;
          updated_by: string | null;
          utm_campaign: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_kes: number;
          category_id: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          ends_on: string;
          id?: string;
          note?: string | null;
          starts_on: string;
          updated_at?: string;
          updated_by?: string | null;
          utm_campaign?: string | null;
        };
        Update: {
          amount_kes?: number;
          category_id?: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          ends_on?: string;
          id?: string;
          note?: string | null;
          starts_on?: string;
          updated_at?: string;
          updated_by?: string | null;
          utm_campaign?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "cost_entries_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "cost_categories";
            referencedColumns: ["id"];
          },
        ];
      };
      economics_targets: {
        Row: {
          direction: string;
          floor: number;
          low: number | null;
          metric: string;
          segment: string;
          target: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          direction: string;
          floor: number;
          low?: number | null;
          metric: string;
          segment: string;
          target: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          direction?: string;
          floor?: number;
          low?: number | null;
          metric?: string;
          segment?: string;
          target?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      email_unsubscribes: {
        Row: {
          created_at: string;
          email: string;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email: string;
          source: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          source?: string;
        };
        Relationships: [];
      };
      free_pass_invites: {
        Row: {
          accepted_by: string | null;
          closed_at: string | null;
          created_at: string;
          email: string;
          expires_at: string;
          full_name: string | null;
          id: string;
          invited_by: string | null;
          last_sent_at: string;
          months: number;
          note: string;
          sent_count: number;
          status: Database["public"]["Enums"]["invite_status"];
          subscription_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          accepted_by?: string | null;
          closed_at?: string | null;
          created_at?: string;
          email: string;
          expires_at?: string;
          full_name?: string | null;
          id?: string;
          invited_by?: string | null;
          last_sent_at?: string;
          months?: number;
          note: string;
          sent_count?: number;
          status?: Database["public"]["Enums"]["invite_status"];
          subscription_id?: string | null;
        };
        Update: {
          accepted_by?: string | null;
          closed_at?: string | null;
          created_at?: string;
          email?: string;
          expires_at?: string;
          full_name?: string | null;
          id?: string;
          invited_by?: string | null;
          last_sent_at?: string;
          months?: number;
          note?: string;
          sent_count?: number;
          status?: Database["public"]["Enums"]["invite_status"];
          subscription_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "free_pass_invites_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "learner_subscriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      journal_entries: {
        Row: {
          book_id: string;
          entry_date: string;
          id: string;
          idempotency_key: string;
          kind: Database["public"]["Enums"]["journal_kind"];
          memo: string;
          posted_at: string;
          posted_by: string | null;
          reverses_entry_id: string | null;
          school_id: string | null;
          source_id: string | null;
          source_type: string;
        };
        ComputedFields: never;
        Insert: {
          book_id: string;
          entry_date: string;
          id?: string;
          idempotency_key: string;
          kind: Database["public"]["Enums"]["journal_kind"];
          memo: string;
          posted_at?: string;
          posted_by?: string | null;
          reverses_entry_id?: string | null;
          school_id?: string | null;
          source_id?: string | null;
          source_type: string;
        };
        Update: {
          book_id?: string;
          entry_date?: string;
          id?: string;
          idempotency_key?: string;
          kind?: Database["public"]["Enums"]["journal_kind"];
          memo?: string;
          posted_at?: string;
          posted_by?: string | null;
          reverses_entry_id?: string | null;
          school_id?: string | null;
          source_id?: string | null;
          source_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "journal_entries_book_id_fkey";
            columns: ["book_id"];
            isOneToOne: false;
            referencedRelation: "ledger_books";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "journal_entries_reverses_entry_id_fkey";
            columns: ["reverses_entry_id"];
            isOneToOne: false;
            referencedRelation: "journal_entries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "journal_entries_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      journal_lines: {
        Row: {
          account_id: string;
          book_id: string;
          branch_id: string | null;
          credit_kes: number;
          debit_kes: number;
          entry_id: string;
          id: string;
          learner_user_id: string | null;
          memo: string | null;
          payment_id: string | null;
          school_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          book_id: string;
          branch_id?: string | null;
          credit_kes?: number;
          debit_kes?: number;
          entry_id: string;
          id?: string;
          learner_user_id?: string | null;
          memo?: string | null;
          payment_id?: string | null;
          school_id?: string | null;
        };
        Update: {
          account_id?: string;
          book_id?: string;
          branch_id?: string | null;
          credit_kes?: number;
          debit_kes?: number;
          entry_id?: string;
          id?: string;
          learner_user_id?: string | null;
          memo?: string | null;
          payment_id?: string | null;
          school_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "journal_lines_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "ledger_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "journal_lines_book_id_fkey";
            columns: ["book_id"];
            isOneToOne: false;
            referencedRelation: "ledger_books";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "journal_lines_entry_id_fkey";
            columns: ["entry_id"];
            isOneToOne: false;
            referencedRelation: "journal_entries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "journal_lines_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      learner_acquisition: {
        Row: {
          click_id: string | null;
          first_seen_at: string | null;
          landing_path: string | null;
          recorded_at: string;
          user_id: string;
          utm_campaign: string | null;
          utm_content: string | null;
          utm_medium: string | null;
          utm_source: string | null;
        };
        ComputedFields: never;
        Insert: {
          click_id?: string | null;
          first_seen_at?: string | null;
          landing_path?: string | null;
          recorded_at?: string;
          user_id: string;
          utm_campaign?: string | null;
          utm_content?: string | null;
          utm_medium?: string | null;
          utm_source?: string | null;
        };
        Update: {
          click_id?: string | null;
          first_seen_at?: string | null;
          landing_path?: string | null;
          recorded_at?: string;
          user_id?: string;
          utm_campaign?: string | null;
          utm_content?: string | null;
          utm_medium?: string | null;
          utm_source?: string | null;
        };
        Relationships: [];
      };
      learner_block_progress: {
        Row: {
          answers: number;
          best_hash: string | null;
          best_score: number;
          block_id: string;
          first_at: string | null;
          first_score: number | null;
          last_at: string | null;
          level_id: string;
          revealed: number;
          score_sum: number;
          seconds: number;
          track_id: string;
          tries: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answers?: number;
          best_hash?: string | null;
          best_score?: number;
          block_id: string;
          first_at?: string | null;
          first_score?: number | null;
          last_at?: string | null;
          level_id: string;
          revealed?: number;
          score_sum?: number;
          seconds?: number;
          track_id: string;
          tries?: number;
          user_id: string;
        };
        Update: {
          answers?: number;
          best_hash?: string | null;
          best_score?: number;
          block_id?: string;
          first_at?: string | null;
          first_score?: number | null;
          last_at?: string | null;
          level_id?: string;
          revealed?: number;
          score_sum?: number;
          seconds?: number;
          track_id?: string;
          tries?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_block_progress_level_id_block_id_fkey";
            columns: ["level_id", "block_id"];
            isOneToOne: false;
            referencedRelation: "catalog_blocks";
            referencedColumns: ["level_id", "id"];
          },
          {
            foreignKeyName: "learner_block_progress_track_id_user_id_fkey";
            columns: ["track_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "learner_tracks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      learner_board_standings: {
        Row: {
          points: number;
          prev_points: number | null;
          prev_rank: number | null;
          rank: number;
          ranked_on: string;
          school_key: string;
          scope: string;
          user_id: string;
          week_start: string;
        };
        ComputedFields: never;
        Insert: {
          points: number;
          prev_points?: number | null;
          prev_rank?: number | null;
          rank: number;
          ranked_on: string;
          school_key: string;
          scope: string;
          user_id: string;
          week_start: string;
        };
        Update: {
          points?: number;
          prev_points?: number | null;
          prev_rank?: number | null;
          rank?: number;
          ranked_on?: string;
          school_key?: string;
          scope?: string;
          user_id?: string;
          week_start?: string;
        };
        Relationships: [];
      };
      learner_chapter_progress: {
        Row: {
          completed_at: string | null;
          completed_lessons: number;
          completed_weight: number;
          is_completed: boolean;
          progress_percentage: number;
          road_test_passed: boolean;
          total_lessons: number;
          total_weight: number;
          track_id: string;
          unit_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string | null;
          completed_lessons?: number;
          completed_weight?: number;
          is_completed?: boolean;
          progress_percentage?: number;
          road_test_passed?: boolean;
          total_lessons?: number;
          total_weight?: number;
          track_id: string;
          unit_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          completed_at?: string | null;
          completed_lessons?: number;
          completed_weight?: number;
          is_completed?: boolean;
          progress_percentage?: number;
          road_test_passed?: boolean;
          total_lessons?: number;
          total_weight?: number;
          track_id?: string;
          unit_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_chapter_progress_track_id_user_id_fkey";
            columns: ["track_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "learner_tracks";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "learner_chapter_progress_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "catalog_units";
            referencedColumns: ["id"];
          },
        ];
      };
      learner_course_progress: {
        Row: {
          completed_at: string | null;
          completed_blocks: number;
          completed_chapters: number;
          completed_lessons: number;
          completed_weight: number;
          continue_level_id: string | null;
          course_id: string;
          is_completed: boolean;
          progress_percentage: number;
          road_tests_passed: number;
          road_tests_total: number;
          total_blocks: number;
          total_chapters: number;
          total_lessons: number;
          total_weight: number;
          track_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string | null;
          completed_blocks?: number;
          completed_chapters?: number;
          completed_lessons?: number;
          completed_weight?: number;
          continue_level_id?: string | null;
          course_id: string;
          is_completed?: boolean;
          progress_percentage?: number;
          road_tests_passed?: number;
          road_tests_total?: number;
          total_blocks?: number;
          total_chapters?: number;
          total_lessons?: number;
          total_weight?: number;
          track_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          completed_at?: string | null;
          completed_blocks?: number;
          completed_chapters?: number;
          completed_lessons?: number;
          completed_weight?: number;
          continue_level_id?: string | null;
          course_id?: string;
          is_completed?: boolean;
          progress_percentage?: number;
          road_tests_passed?: number;
          road_tests_total?: number;
          total_blocks?: number;
          total_chapters?: number;
          total_lessons?: number;
          total_weight?: number;
          track_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_course_progress_continue_level_id_fkey";
            columns: ["continue_level_id"];
            isOneToOne: false;
            referencedRelation: "catalog_levels";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "learner_course_progress_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "catalog_courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "learner_course_progress_track_id_user_id_fkey";
            columns: ["track_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "learner_tracks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      learner_daily_activity: {
        Row: {
          attempts: number;
          board_seconds: number;
          day: string;
          drill_answered: number;
          drill_seconds: number;
          first_at: string | null;
          last_at: string | null;
          levels_done: number;
          mocks: number;
          passes: number;
          sign_seconds: number;
          signs_graded: number;
          theory_seconds: number;
          track_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          board_seconds?: number;
          day: string;
          drill_answered?: number;
          drill_seconds?: number;
          first_at?: string | null;
          last_at?: string | null;
          levels_done?: number;
          mocks?: number;
          passes?: number;
          sign_seconds?: number;
          signs_graded?: number;
          theory_seconds?: number;
          track_id: string;
          user_id: string;
        };
        Update: {
          attempts?: number;
          board_seconds?: number;
          day?: string;
          drill_answered?: number;
          drill_seconds?: number;
          first_at?: string | null;
          last_at?: string | null;
          levels_done?: number;
          mocks?: number;
          passes?: number;
          sign_seconds?: number;
          signs_graded?: number;
          theory_seconds?: number;
          track_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_daily_activity_track_id_user_id_fkey";
            columns: ["track_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "learner_tracks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      learner_events: {
        Row: {
          app_version: string | null;
          challenge_id: string | null;
          client_occurred_at: string;
          derived: boolean;
          device_id: string | null;
          from_guest: boolean;
          id: string;
          kind: Database["public"]["Enums"]["learner_event_kind"];
          level_id: string | null;
          level_revision: number | null;
          occurred_at: string;
          payload: NonNullable<Json>;
          received_at: string;
          session_id: string | null;
          sign_code: string | null;
          track_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          app_version?: string | null;
          challenge_id?: string | null;
          client_occurred_at: string;
          derived?: boolean;
          device_id?: string | null;
          from_guest?: boolean;
          id: string;
          kind: Database["public"]["Enums"]["learner_event_kind"];
          level_id?: string | null;
          level_revision?: number | null;
          occurred_at: string;
          payload?: NonNullable<Json>;
          received_at?: string;
          session_id?: string | null;
          sign_code?: string | null;
          track_id: string;
          user_id: string;
        };
        Update: {
          app_version?: string | null;
          challenge_id?: string | null;
          client_occurred_at?: string;
          derived?: boolean;
          device_id?: string | null;
          from_guest?: boolean;
          id?: string;
          kind?: Database["public"]["Enums"]["learner_event_kind"];
          level_id?: string | null;
          level_revision?: number | null;
          occurred_at?: string;
          payload?: NonNullable<Json>;
          received_at?: string;
          session_id?: string | null;
          sign_code?: string | null;
          track_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_events_track_id_user_id_fkey";
            columns: ["track_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "learner_tracks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      learner_lesson_attempts: {
        Row: {
          attempt_id: string;
          blocks_answered: number;
          finished_at: string | null;
          last_at: string;
          level_id: string;
          revealed: number;
          score: number | null;
          seconds: number;
          stars: number | null;
          started_at: string;
          track_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempt_id: string;
          blocks_answered?: number;
          finished_at?: string | null;
          last_at: string;
          level_id: string;
          revealed?: number;
          score?: number | null;
          seconds?: number;
          stars?: number | null;
          started_at: string;
          track_id: string;
          user_id: string;
        };
        Update: {
          attempt_id?: string;
          blocks_answered?: number;
          finished_at?: string | null;
          last_at?: string;
          level_id?: string;
          revealed?: number;
          score?: number | null;
          seconds?: number;
          stars?: number | null;
          started_at?: string;
          track_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_lesson_attempts_level_id_fkey";
            columns: ["level_id"];
            isOneToOne: false;
            referencedRelation: "catalog_levels";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "learner_lesson_attempts_track_id_user_id_fkey";
            columns: ["track_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "learner_tracks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      learner_lesson_progress: {
        Row: {
          attempts: number;
          average_score: number | null;
          best_score: number | null;
          completed_at: string | null;
          completed_blocks: number;
          completed_weight: number;
          finished_attempts: number;
          first_score: number | null;
          is_completed: boolean;
          last_at: string | null;
          last_score: number | null;
          level_id: string;
          progress_percentage: number;
          score: number | null;
          total_blocks: number;
          total_weight: number;
          track_id: string;
          unit_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          average_score?: number | null;
          best_score?: number | null;
          completed_at?: string | null;
          completed_blocks?: number;
          completed_weight?: number;
          finished_attempts?: number;
          first_score?: number | null;
          is_completed?: boolean;
          last_at?: string | null;
          last_score?: number | null;
          level_id: string;
          progress_percentage?: number;
          score?: number | null;
          total_blocks?: number;
          total_weight?: number;
          track_id: string;
          unit_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          attempts?: number;
          average_score?: number | null;
          best_score?: number | null;
          completed_at?: string | null;
          completed_blocks?: number;
          completed_weight?: number;
          finished_attempts?: number;
          first_score?: number | null;
          is_completed?: boolean;
          last_at?: string | null;
          last_score?: number | null;
          level_id?: string;
          progress_percentage?: number;
          score?: number | null;
          total_blocks?: number;
          total_weight?: number;
          track_id?: string;
          unit_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_lesson_progress_level_id_fkey";
            columns: ["level_id"];
            isOneToOne: false;
            referencedRelation: "catalog_levels";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "learner_lesson_progress_track_id_user_id_fkey";
            columns: ["track_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "learner_tracks";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "learner_lesson_progress_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "catalog_units";
            referencedColumns: ["id"];
          },
        ];
      };
      learner_level_progress: {
        Row: {
          completed_revision: number | null;
          completions: number;
          first_completed_at: string | null;
          first_started_at: string | null;
          last_at: string | null;
          last_completed_at: string | null;
          last_revision: number | null;
          level_id: string;
          opens: number;
          reset_at: string | null;
          seconds: number;
          source: string;
          status: string;
          track_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed_revision?: number | null;
          completions?: number;
          first_completed_at?: string | null;
          first_started_at?: string | null;
          last_at?: string | null;
          last_completed_at?: string | null;
          last_revision?: number | null;
          level_id: string;
          opens?: number;
          reset_at?: string | null;
          seconds?: number;
          source?: string;
          status?: string;
          track_id: string;
          user_id: string;
        };
        Update: {
          completed_revision?: number | null;
          completions?: number;
          first_completed_at?: string | null;
          first_started_at?: string | null;
          last_at?: string | null;
          last_completed_at?: string | null;
          last_revision?: number | null;
          level_id?: string;
          opens?: number;
          reset_at?: string | null;
          seconds?: number;
          source?: string;
          status?: string;
          track_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_level_progress_level_id_fkey";
            columns: ["level_id"];
            isOneToOne: false;
            referencedRelation: "catalog_levels";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "learner_level_progress_track_id_user_id_fkey";
            columns: ["track_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "learner_tracks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      learner_mock_results: {
        Row: {
          challenges: string[];
          clean: number;
          fault_count: number;
          id: string;
          occurred_at: string;
          passed: boolean;
          total: number;
          track_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          challenges?: string[];
          clean: number;
          fault_count?: number;
          id: string;
          occurred_at: string;
          passed: boolean;
          total: number;
          track_id: string;
          user_id: string;
        };
        Update: {
          challenges?: string[];
          clean?: number;
          fault_count?: number;
          id?: string;
          occurred_at?: string;
          passed?: boolean;
          total?: number;
          track_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_mock_results_track_id_user_id_fkey";
            columns: ["track_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "learner_tracks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      learner_point_items: {
        Row: {
          best: number;
          best_at: string | null;
          item_id: string;
          kind: string;
          updated_at: string;
          user_id: string;
          week_base: number;
          week_start: string;
        };
        ComputedFields: never;
        Insert: {
          best?: number;
          best_at?: string | null;
          item_id: string;
          kind: string;
          updated_at?: string;
          user_id: string;
          week_base?: number;
          week_start: string;
        };
        Update: {
          best?: number;
          best_at?: string | null;
          item_id?: string;
          kind?: string;
          updated_at?: string;
          user_id?: string;
          week_base?: number;
          week_start?: string;
        };
        Relationships: [];
      };
      learner_points: {
        Row: {
          board_points: number;
          changed_at: string;
          practice_points: number;
          theory_points: number;
          total_points: number | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          board_points?: number;
          changed_at?: string;
          practice_points?: number;
          theory_points?: number;
          total_points?: never;
          user_id: string;
        };
        Update: {
          board_points?: number;
          changed_at?: string;
          practice_points?: number;
          theory_points?: number;
          total_points?: never;
          user_id?: string;
        };
        Relationships: [];
      };
      learner_points_week: {
        Row: {
          board_gain: number;
          changed_at: string;
          practice_gain: number;
          theory_gain: number;
          total_gain: number | null;
          user_id: string;
          week_start: string;
        };
        ComputedFields: never;
        Insert: {
          board_gain?: number;
          changed_at?: string;
          practice_gain?: number;
          theory_gain?: number;
          total_gain?: never;
          user_id: string;
          week_start: string;
        };
        Update: {
          board_gain?: number;
          changed_at?: string;
          practice_gain?: number;
          theory_gain?: number;
          total_gain?: never;
          user_id?: string;
          week_start?: string;
        };
        Relationships: [];
      };
      learner_progress: {
        Row: {
          data: NonNullable<Json>;
          store: string;
          track_id: string;
          updated_at: string;
          user_id: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          data: NonNullable<Json>;
          store: string;
          track_id: string;
          updated_at?: string;
          user_id?: string;
          version?: number;
        };
        Update: {
          data?: NonNullable<Json>;
          store?: string;
          track_id?: string;
          updated_at?: string;
          user_id?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "learner_progress_track_id_user_id_fkey";
            columns: ["track_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "learner_tracks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      learner_rule_faults: {
        Row: {
          challenge_id: string;
          count: number;
          first_at: string | null;
          last_at: string | null;
          rule: string;
          serious_count: number;
          track_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          challenge_id: string;
          count?: number;
          first_at?: string | null;
          last_at?: string | null;
          rule: string;
          serious_count?: number;
          track_id: string;
          user_id: string;
        };
        Update: {
          challenge_id?: string;
          count?: number;
          first_at?: string | null;
          last_at?: string | null;
          rule?: string;
          serious_count?: number;
          track_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_rule_faults_challenge_id_fkey";
            columns: ["challenge_id"];
            isOneToOne: false;
            referencedRelation: "catalog_challenges";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "learner_rule_faults_track_id_user_id_fkey";
            columns: ["track_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "learner_tracks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      learner_sign_progress: {
        Row: {
          first_seen_at: string | null;
          knew: number;
          last_at: string | null;
          mastered: boolean | null;
          mastered_at: string | null;
          missed: number;
          pelican_at: string | null;
          pelican_box: number | null;
          seen: number;
          sign_code: string;
          signs3d_at: string | null;
          signs3d_box: number | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          first_seen_at?: string | null;
          knew?: number;
          last_at?: string | null;
          mastered?: never;
          mastered_at?: string | null;
          missed?: number;
          pelican_at?: string | null;
          pelican_box?: number | null;
          seen?: number;
          sign_code: string;
          signs3d_at?: string | null;
          signs3d_box?: number | null;
          user_id: string;
        };
        Update: {
          first_seen_at?: string | null;
          knew?: number;
          last_at?: string | null;
          mastered?: never;
          mastered_at?: string | null;
          missed?: number;
          pelican_at?: string | null;
          pelican_box?: number | null;
          seen?: number;
          sign_code?: string;
          signs3d_at?: string | null;
          signs3d_box?: number | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_sign_progress_sign_code_fkey";
            columns: ["sign_code"];
            isOneToOne: false;
            referencedRelation: "catalog_signs";
            referencedColumns: ["code"];
          },
        ];
      };
      learner_skill_progress: {
        Row: {
          answers: number;
          box: number;
          box_at: string | null;
          first_at: string | null;
          last_at: string | null;
          right_first: number;
          skill_id: string;
          strong: boolean | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answers?: number;
          box?: number;
          box_at?: string | null;
          first_at?: string | null;
          last_at?: string | null;
          right_first?: number;
          skill_id: string;
          strong?: never;
          user_id: string;
        };
        Update: {
          answers?: number;
          box?: number;
          box_at?: string | null;
          first_at?: string | null;
          last_at?: string | null;
          right_first?: number;
          skill_id?: string;
          strong?: never;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_skill_progress_skill_id_fkey";
            columns: ["skill_id"];
            isOneToOne: false;
            referencedRelation: "catalog_skills";
            referencedColumns: ["id"];
          },
        ];
      };
      learner_subscriptions: {
        Row: {
          created_at: string;
          ends_at: string;
          id: string;
          payment_id: string | null;
          plan_id: string;
          source: string;
          starts_at: string;
          status: Database["public"]["Enums"]["subscription_status"];
          track_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ends_at: string;
          id?: string;
          payment_id?: string | null;
          plan_id: string;
          source?: string;
          starts_at?: string;
          status?: Database["public"]["Enums"]["subscription_status"];
          track_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          ends_at?: string;
          id?: string;
          payment_id?: string | null;
          plan_id?: string;
          source?: string;
          starts_at?: string;
          status?: Database["public"]["Enums"]["subscription_status"];
          track_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_subscriptions_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: true;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "learner_subscriptions_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "learner_subscriptions_track_id_user_id_fkey";
            columns: ["track_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "learner_tracks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      learner_task_progress: {
        Row: {
          abandoned: number;
          attempts: number;
          best_ms: number | null;
          best_score: number;
          best_stars: number;
          challenge_id: string;
          clean_passes: number;
          fails_since_pass: number;
          faults: number;
          first_passed_at: string | null;
          hints: number;
          last_at: string | null;
          missed: number;
          passes: number;
          reset_at: string | null;
          serious_faults: number;
          stopped: number;
          track_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          abandoned?: number;
          attempts?: number;
          best_ms?: number | null;
          best_score?: number;
          best_stars?: number;
          challenge_id: string;
          clean_passes?: number;
          fails_since_pass?: number;
          faults?: number;
          first_passed_at?: string | null;
          hints?: number;
          last_at?: string | null;
          missed?: number;
          passes?: number;
          reset_at?: string | null;
          serious_faults?: number;
          stopped?: number;
          track_id: string;
          user_id: string;
        };
        Update: {
          abandoned?: number;
          attempts?: number;
          best_ms?: number | null;
          best_score?: number;
          best_stars?: number;
          challenge_id?: string;
          clean_passes?: number;
          fails_since_pass?: number;
          faults?: number;
          first_passed_at?: string | null;
          hints?: number;
          last_at?: string | null;
          missed?: number;
          passes?: number;
          reset_at?: string | null;
          serious_faults?: number;
          stopped?: number;
          track_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_task_progress_challenge_id_fkey";
            columns: ["challenge_id"];
            isOneToOne: false;
            referencedRelation: "catalog_challenges";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "learner_task_progress_track_id_user_id_fkey";
            columns: ["track_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "learner_tracks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      learner_track_summary: {
        Row: {
          attempts: number;
          best_streak: number;
          blob_best_streak: number | null;
          blob_mock_best_clean: number | null;
          blob_mock_best_total: number | null;
          blob_streak_days: number | null;
          blob_streak_freezes: number | null;
          blob_streak_last_day: string | null;
          board_seconds: number;
          broadcast_at: string | null;
          drill_answered: number | null;
          drill_seconds: number;
          first_active_at: string | null;
          last_active_at: string | null;
          last_mock_at: string | null;
          levels_done: number;
          levels_total: number;
          mock_best_clean: number | null;
          mock_best_total: number | null;
          mock_count: number;
          mock_passes: number;
          next_level_id: string | null;
          next_level_since: string | null;
          passes: number;
          practice_days: number;
          readiness: number;
          ready_at: string | null;
          refreshed_at: string | null;
          resets: number;
          road_tests_passed: number | null;
          road_tests_total: number | null;
          school_id: string | null;
          sign_seconds: number;
          signs_graded: number | null;
          signs_mastered: number | null;
          skills_strong: number | null;
          skills_total: number | null;
          streak_days: number;
          streak_last_day: string | null;
          stuck_level_id: string | null;
          stuck_since: string | null;
          test_date: string | null;
          test_result: string | null;
          test_result_day: string | null;
          theory_done: number | null;
          theory_score: number | null;
          theory_seconds: number;
          theory_total: number | null;
          total_seconds: number;
          track_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          best_streak?: number;
          blob_best_streak?: number | null;
          blob_mock_best_clean?: number | null;
          blob_mock_best_total?: number | null;
          blob_streak_days?: number | null;
          blob_streak_freezes?: number | null;
          blob_streak_last_day?: string | null;
          board_seconds?: number;
          broadcast_at?: string | null;
          drill_answered?: number | null;
          drill_seconds?: number;
          first_active_at?: string | null;
          last_active_at?: string | null;
          last_mock_at?: string | null;
          levels_done?: number;
          levels_total?: number;
          mock_best_clean?: number | null;
          mock_best_total?: number | null;
          mock_count?: number;
          mock_passes?: number;
          next_level_id?: string | null;
          next_level_since?: string | null;
          passes?: number;
          practice_days?: number;
          readiness?: number;
          ready_at?: string | null;
          refreshed_at?: string | null;
          resets?: number;
          road_tests_passed?: number | null;
          road_tests_total?: number | null;
          school_id?: string | null;
          sign_seconds?: number;
          signs_graded?: number | null;
          signs_mastered?: number | null;
          skills_strong?: number | null;
          skills_total?: number | null;
          streak_days?: number;
          streak_last_day?: string | null;
          stuck_level_id?: string | null;
          stuck_since?: string | null;
          test_date?: string | null;
          test_result?: string | null;
          test_result_day?: string | null;
          theory_done?: number | null;
          theory_score?: number | null;
          theory_seconds?: number;
          theory_total?: number | null;
          total_seconds?: number;
          track_id: string;
          user_id: string;
        };
        Update: {
          attempts?: number;
          best_streak?: number;
          blob_best_streak?: number | null;
          blob_mock_best_clean?: number | null;
          blob_mock_best_total?: number | null;
          blob_streak_days?: number | null;
          blob_streak_freezes?: number | null;
          blob_streak_last_day?: string | null;
          board_seconds?: number;
          broadcast_at?: string | null;
          drill_answered?: number | null;
          drill_seconds?: number;
          first_active_at?: string | null;
          last_active_at?: string | null;
          last_mock_at?: string | null;
          levels_done?: number;
          levels_total?: number;
          mock_best_clean?: number | null;
          mock_best_total?: number | null;
          mock_count?: number;
          mock_passes?: number;
          next_level_id?: string | null;
          next_level_since?: string | null;
          passes?: number;
          practice_days?: number;
          readiness?: number;
          ready_at?: string | null;
          refreshed_at?: string | null;
          resets?: number;
          road_tests_passed?: number | null;
          road_tests_total?: number | null;
          school_id?: string | null;
          sign_seconds?: number;
          signs_graded?: number | null;
          signs_mastered?: number | null;
          skills_strong?: number | null;
          skills_total?: number | null;
          streak_days?: number;
          streak_last_day?: string | null;
          stuck_level_id?: string | null;
          stuck_since?: string | null;
          test_date?: string | null;
          test_result?: string | null;
          test_result_day?: string | null;
          theory_done?: number | null;
          theory_score?: number | null;
          theory_seconds?: number;
          theory_total?: number | null;
          total_seconds?: number;
          track_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_track_summary_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "learner_track_summary_track_id_user_id_fkey";
            columns: ["track_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "learner_tracks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      learner_tracks: {
        Row: {
          chosen_at: string;
          copied_from: string | null;
          created_at: string;
          id: string;
          school_id: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          chosen_at?: string;
          copied_from?: string | null;
          created_at?: string;
          id?: string;
          school_id?: string | null;
          user_id: string;
        };
        Update: {
          chosen_at?: string;
          copied_from?: string | null;
          created_at?: string;
          id?: string;
          school_id?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_tracks_copied_from_fkey";
            columns: ["copied_from"];
            isOneToOne: false;
            referencedRelation: "learner_tracks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "learner_tracks_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      ledger_accounts: {
        Row: {
          book_id: string;
          code: string;
          id: string;
          is_active: boolean;
          name: string;
          normal_side: Database["public"]["Enums"]["ledger_side"];
          type: Database["public"]["Enums"]["ledger_account_type"];
        };
        ComputedFields: never;
        Insert: {
          book_id: string;
          code: string;
          id?: string;
          is_active?: boolean;
          name: string;
          normal_side: Database["public"]["Enums"]["ledger_side"];
          type: Database["public"]["Enums"]["ledger_account_type"];
        };
        Update: {
          book_id?: string;
          code?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          normal_side?: Database["public"]["Enums"]["ledger_side"];
          type?: Database["public"]["Enums"]["ledger_account_type"];
        };
        Relationships: [
          {
            foreignKeyName: "ledger_accounts_book_id_fkey";
            columns: ["book_id"];
            isOneToOne: false;
            referencedRelation: "ledger_books";
            referencedColumns: ["id"];
          },
        ];
      };
      ledger_books: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          school_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          school_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          school_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ledger_books_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: true;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      ledger_periods: {
        Row: {
          close_reason: string | null;
          closed_at: string | null;
          closed_by: string | null;
          month: string;
          reopen_reason: string | null;
          reopened_at: string | null;
          reopened_by: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          close_reason?: string | null;
          closed_at?: string | null;
          closed_by?: string | null;
          month: string;
          reopen_reason?: string | null;
          reopened_at?: string | null;
          reopened_by?: string | null;
          updated_at?: string;
        };
        Update: {
          close_reason?: string | null;
          closed_at?: string | null;
          closed_by?: string | null;
          month?: string;
          reopen_reason?: string | null;
          reopened_at?: string | null;
          reopened_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      live_settings: {
        Row: {
          first_month_weeks: number;
          id: boolean;
          learner_hour_kes: number;
          live_percent_default: number;
          live_percent_max: number;
          live_percent_min: number;
          max_learners: number;
          min_weekly_class_hours: number;
          recording_days: number;
          spend_share: number;
          total_percent_max: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          first_month_weeks?: number;
          id?: boolean;
          learner_hour_kes?: number;
          live_percent_default?: number;
          live_percent_max?: number;
          live_percent_min?: number;
          max_learners?: number;
          min_weekly_class_hours?: number;
          recording_days?: number;
          spend_share?: number;
          total_percent_max?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          first_month_weeks?: number;
          id?: boolean;
          learner_hour_kes?: number;
          live_percent_default?: number;
          live_percent_max?: number;
          live_percent_min?: number;
          max_learners?: number;
          min_weekly_class_hours?: number;
          recording_days?: number;
          spend_share?: number;
          total_percent_max?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      notification_kinds: {
        Row: {
          audience: string;
          category: string;
          default_email: boolean;
          default_in_app: boolean;
          default_push: boolean;
          description: string;
          key: string;
          label: string;
          retired_at: string | null;
          roles: Database["public"]["Enums"]["school_role"][];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          audience: string;
          category: string;
          default_email: boolean;
          default_in_app: boolean;
          default_push?: boolean;
          description: string;
          key: string;
          label: string;
          retired_at?: string | null;
          roles?: Database["public"]["Enums"]["school_role"][];
          updated_at?: string;
        };
        Update: {
          audience?: string;
          category?: string;
          default_email?: boolean;
          default_in_app?: boolean;
          default_push?: boolean;
          description?: string;
          key?: string;
          label?: string;
          retired_at?: string | null;
          roles?: Database["public"]["Enums"]["school_role"][];
          updated_at?: string;
        };
        Relationships: [];
      };
      notification_preferences: {
        Row: {
          email: boolean;
          id: string;
          in_app: boolean;
          kind: string;
          push: boolean | null;
          school_id: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          email: boolean;
          id?: string;
          in_app: boolean;
          kind: string;
          push?: boolean | null;
          school_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          email?: boolean;
          id?: string;
          in_app?: boolean;
          kind?: string;
          push?: boolean | null;
          school_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_preferences_kind_fkey";
            columns: ["kind"];
            isOneToOne: false;
            referencedRelation: "notification_kinds";
            referencedColumns: ["key"];
          },
          {
            foreignKeyName: "notification_preferences_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_scopes: {
        Row: {
          school_id: string;
          scope: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          school_id: string;
          scope: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          school_id?: string;
          scope?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_scopes_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          actor_id: string | null;
          archived_at: string | null;
          audit_event_id: string | null;
          created_at: string;
          dedupe_key: string;
          email_state: string;
          id: string;
          kind: string;
          params: NonNullable<Json>;
          path: string | null;
          push_state: string;
          read_at: string | null;
          recipient_id: string;
          school_id: string | null;
          student_link_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          archived_at?: string | null;
          audit_event_id?: string | null;
          created_at?: string;
          dedupe_key: string;
          email_state?: string;
          id?: string;
          kind: string;
          params?: NonNullable<Json>;
          path?: string | null;
          push_state?: string;
          read_at?: string | null;
          recipient_id: string;
          school_id?: string | null;
          student_link_id?: string | null;
        };
        Update: {
          actor_id?: string | null;
          archived_at?: string | null;
          audit_event_id?: string | null;
          created_at?: string;
          dedupe_key?: string;
          email_state?: string;
          id?: string;
          kind?: string;
          params?: NonNullable<Json>;
          path?: string | null;
          push_state?: string;
          read_at?: string | null;
          recipient_id?: string;
          school_id?: string | null;
          student_link_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_audit_event_id_fkey";
            columns: ["audit_event_id"];
            isOneToOne: false;
            referencedRelation: "school_audit_events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_kind_fkey";
            columns: ["kind"];
            isOneToOne: false;
            referencedRelation: "notification_kinds";
            referencedColumns: ["key"];
          },
          {
            foreignKeyName: "notifications_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_student_link_id_fkey";
            columns: ["student_link_id"];
            isOneToOne: false;
            referencedRelation: "school_student_links";
            referencedColumns: ["id"];
          },
        ];
      };
      nudge_outcomes: {
        Row: {
          day: string;
          kind: string;
          refreshed_at: string;
          returned: number;
          sent: number;
        };
        ComputedFields: never;
        Insert: {
          day: string;
          kind: string;
          refreshed_at?: string;
          returned: number;
          sent: number;
        };
        Update: {
          day?: string;
          kind?: string;
          refreshed_at?: string;
          returned?: number;
          sent?: number;
        };
        Relationships: [];
      };
      outbound_emails: {
        Row: {
          created_at: string;
          dedupe_key: string | null;
          id: string;
          kind: string;
          params: NonNullable<Json>;
          school_id: string | null;
          sent_at: string | null;
          state: string;
          to_email: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          dedupe_key?: string | null;
          id?: string;
          kind: string;
          params?: NonNullable<Json>;
          school_id?: string | null;
          sent_at?: string | null;
          state?: string;
          to_email: string;
        };
        Update: {
          created_at?: string;
          dedupe_key?: string | null;
          id?: string;
          kind?: string;
          params?: NonNullable<Json>;
          school_id?: string | null;
          sent_at?: string | null;
          state?: string;
          to_email?: string;
        };
        Relationships: [
          {
            foreignKeyName: "outbound_emails_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: {
          amount_kes: number;
          branch_id: string | null;
          branch_picked: boolean;
          checkout_url: string | null;
          checks: number;
          created_at: string;
          deal_percent: number | null;
          driverush_share_kes: number;
          fee_kes: number | null;
          id: string;
          list_price_kes: number | null;
          live_percent: number | null;
          live_share_kes: number;
          next_check_at: string | null;
          payer_user_id: string | null;
          period: string | null;
          plan_id: string | null;
          price_offer_id: string | null;
          provider: string;
          provider_ref: string | null;
          raw: Json | null;
          school_id: string | null;
          school_share_kes: number;
          self_enrol_cover_kes: number;
          self_enrol_fee_kes: number;
          settled_at: string | null;
          status: Database["public"]["Enums"]["payment_status"];
        };
        ComputedFields: never;
        Insert: {
          amount_kes: number;
          branch_id?: string | null;
          branch_picked?: boolean;
          checkout_url?: string | null;
          checks?: number;
          created_at?: string;
          deal_percent?: number | null;
          driverush_share_kes: number;
          fee_kes?: number | null;
          id?: string;
          list_price_kes?: number | null;
          live_percent?: number | null;
          live_share_kes?: number;
          next_check_at?: string | null;
          payer_user_id?: string | null;
          period?: string | null;
          plan_id?: string | null;
          price_offer_id?: string | null;
          provider: string;
          provider_ref?: string | null;
          raw?: Json | null;
          school_id?: string | null;
          school_share_kes?: number;
          self_enrol_cover_kes?: number;
          self_enrol_fee_kes?: number;
          settled_at?: string | null;
          status?: Database["public"]["Enums"]["payment_status"];
        };
        Update: {
          amount_kes?: number;
          branch_id?: string | null;
          branch_picked?: boolean;
          checkout_url?: string | null;
          checks?: number;
          created_at?: string;
          deal_percent?: number | null;
          driverush_share_kes?: number;
          fee_kes?: number | null;
          id?: string;
          list_price_kes?: number | null;
          live_percent?: number | null;
          live_share_kes?: number;
          next_check_at?: string | null;
          payer_user_id?: string | null;
          period?: string | null;
          plan_id?: string | null;
          price_offer_id?: string | null;
          provider?: string;
          provider_ref?: string | null;
          raw?: Json | null;
          school_id?: string | null;
          school_share_kes?: number;
          self_enrol_cover_kes?: number;
          self_enrol_fee_kes?: number;
          settled_at?: string | null;
          status?: Database["public"]["Enums"]["payment_status"];
        };
        Relationships: [
          {
            foreignKeyName: "payments_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "school_branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_price_offer_id_fkey";
            columns: ["price_offer_id"];
            isOneToOne: false;
            referencedRelation: "price_offers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      paystack_banks: {
        Row: {
          code: string;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      paystack_businesses: {
        Row: {
          id: string;
          label: string;
          since: string;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          label: string;
          since: string;
        };
        Update: {
          id?: string;
          label?: string;
          since?: string;
        };
        Relationships: [];
      };
      paystack_checks: {
        Row: {
          books_at_paystack_kes: number | null;
          checked_at: string;
          id: string;
          issues: NonNullable<Json>;
          notified: boolean;
          ok: boolean | null;
          paystack_balance_kes: number | null;
          paystack_payments: number | null;
          window_from: string;
          window_to: string;
        };
        ComputedFields: never;
        Insert: {
          books_at_paystack_kes?: number | null;
          checked_at?: string;
          id?: string;
          issues?: NonNullable<Json>;
          notified?: boolean;
          ok?: never;
          paystack_balance_kes?: number | null;
          paystack_payments?: number | null;
          window_from: string;
          window_to: string;
        };
        Update: {
          books_at_paystack_kes?: number | null;
          checked_at?: string;
          id?: string;
          issues?: NonNullable<Json>;
          notified?: boolean;
          ok?: never;
          paystack_balance_kes?: number | null;
          paystack_payments?: number | null;
          window_from?: string;
          window_to?: string;
        };
        Relationships: [];
      };
      paystack_runs: {
        Row: {
          check_id: string | null;
          finished_at: string | null;
          id: string;
          issues: NonNullable<Json>;
          kind: string;
          payments_unread: boolean;
          paystack_balance_kes: number | null;
          paystack_payments: number;
          schools: number;
          started_at: string;
          units_left: number;
          units_total: number;
          window_from: string;
          window_to: string;
        };
        ComputedFields: never;
        Insert: {
          check_id?: string | null;
          finished_at?: string | null;
          id?: string;
          issues?: NonNullable<Json>;
          kind: string;
          payments_unread?: boolean;
          paystack_balance_kes?: number | null;
          paystack_payments?: number;
          schools?: number;
          started_at?: string;
          units_left: number;
          units_total: number;
          window_from: string;
          window_to: string;
        };
        Update: {
          check_id?: string | null;
          finished_at?: string | null;
          id?: string;
          issues?: NonNullable<Json>;
          kind?: string;
          payments_unread?: boolean;
          paystack_balance_kes?: number | null;
          paystack_payments?: number;
          schools?: number;
          started_at?: string;
          units_left?: number;
          units_total?: number;
          window_from?: string;
          window_to?: string;
        };
        Relationships: [
          {
            foreignKeyName: "paystack_runs_check_id_fkey";
            columns: ["check_id"];
            isOneToOne: false;
            referencedRelation: "paystack_checks";
            referencedColumns: ["id"];
          },
        ];
      };
      paystack_settlements: {
        Row: {
          amount_kes: number;
          entry_id: string | null;
          expected_kes: number | null;
          fees_kes: number;
          id: string;
          imported_at: string;
          payment_refs: string[];
          paystack_id: string;
          raw: Json | null;
          school_id: string | null;
          settled_on: string;
          status: string;
          subaccount_code: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_kes: number;
          entry_id?: string | null;
          expected_kes?: number | null;
          fees_kes?: number;
          id?: string;
          imported_at?: string;
          payment_refs?: string[];
          paystack_id: string;
          raw?: Json | null;
          school_id?: string | null;
          settled_on: string;
          status: string;
          subaccount_code?: string | null;
        };
        Update: {
          amount_kes?: number;
          entry_id?: string | null;
          expected_kes?: number | null;
          fees_kes?: number;
          id?: string;
          imported_at?: string;
          payment_refs?: string[];
          paystack_id?: string;
          raw?: Json | null;
          school_id?: string | null;
          settled_on?: string;
          status?: string;
          subaccount_code?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "paystack_settlements_entry_id_fkey";
            columns: ["entry_id"];
            isOneToOne: false;
            referencedRelation: "journal_entries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "paystack_settlements_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      plans: {
        Row: {
          audience: Database["public"]["Enums"]["plan_audience"];
          code: string;
          created_at: string;
          id: string;
          is_active: boolean;
          limits: NonNullable<Json>;
          name: string;
          period: string;
          price_kes: number;
        };
        ComputedFields: never;
        Insert: {
          audience: Database["public"]["Enums"]["plan_audience"];
          code: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          limits?: NonNullable<Json>;
          name: string;
          period: string;
          price_kes: number;
        };
        Update: {
          audience?: Database["public"]["Enums"]["plan_audience"];
          code?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          limits?: NonNullable<Json>;
          name?: string;
          period?: string;
          price_kes?: number;
        };
        Relationships: [];
      };
      platform_audit_events: {
        Row: {
          action: string;
          actor_id: string | null;
          detail: NonNullable<Json>;
          id: string;
          occurred_at: string;
          subject_user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          detail?: NonNullable<Json>;
          id?: string;
          occurred_at?: string;
          subject_user_id?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          detail?: NonNullable<Json>;
          id?: string;
          occurred_at?: string;
          subject_user_id?: string | null;
        };
        Relationships: [];
      };
      platform_daily_stats: {
        Row: {
          active_learners: number;
          attempts: number;
          day: string;
          levels_done: number;
          minutes: number;
          paying_learners: number;
          ready_learners: number;
          signups: number;
          taken_at: string;
        };
        ComputedFields: never;
        Insert: {
          active_learners?: number;
          attempts?: number;
          day: string;
          levels_done?: number;
          minutes?: number;
          paying_learners?: number;
          ready_learners?: number;
          signups?: number;
          taken_at?: string;
        };
        Update: {
          active_learners?: number;
          attempts?: number;
          day?: string;
          levels_done?: number;
          minutes?: number;
          paying_learners?: number;
          ready_learners?: number;
          signups?: number;
          taken_at?: string;
        };
        Relationships: [];
      };
      price_offers: {
        Row: {
          created_at: string;
          created_by: string | null;
          ends_at: string | null;
          id: string;
          label: string;
          plan_id: string;
          price_kes: number;
          starts_at: string;
          stopped_at: string | null;
          stopped_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          ends_at?: string | null;
          id?: string;
          label: string;
          plan_id: string;
          price_kes: number;
          starts_at: string;
          stopped_at?: string | null;
          stopped_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          ends_at?: string | null;
          id?: string;
          label?: string;
          plan_id?: string;
          price_kes?: number;
          starts_at?: string;
          stopped_at?: string | null;
          stopped_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "price_offers_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          created_at: string;
          email: string | null;
          full_name: string | null;
          id: string;
          invite_code: string;
          is_private: boolean;
          onboarded_at: string | null;
          referred_at: string | null;
          referred_by: string | null;
          updated_at: string;
          username: string | null;
          username_changed_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id: string;
          invite_code?: string;
          is_private?: boolean;
          onboarded_at?: string | null;
          referred_at?: string | null;
          referred_by?: string | null;
          updated_at?: string;
          username?: string | null;
          username_changed_at?: string | null;
        };
        Update: {
          avatar_url?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id?: string;
          invite_code?: string;
          is_private?: boolean;
          onboarded_at?: string | null;
          referred_at?: string | null;
          referred_by?: string | null;
          updated_at?: string;
          username?: string | null;
          username_changed_at?: string | null;
        };
        Relationships: [];
      };
      promo_audit_events: {
        Row: {
          action: Database["public"]["Enums"]["promo_audit_action"];
          actor_id: string | null;
          advertiser_id: string | null;
          from_values: NonNullable<Json>;
          id: string;
          occurred_at: string;
          promo_id: string | null;
          to_values: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          action: Database["public"]["Enums"]["promo_audit_action"];
          actor_id?: string | null;
          advertiser_id?: string | null;
          from_values?: NonNullable<Json>;
          id?: string;
          occurred_at?: string;
          promo_id?: string | null;
          to_values?: NonNullable<Json>;
        };
        Update: {
          action?: Database["public"]["Enums"]["promo_audit_action"];
          actor_id?: string | null;
          advertiser_id?: string | null;
          from_values?: NonNullable<Json>;
          id?: string;
          occurred_at?: string;
          promo_id?: string | null;
          to_values?: NonNullable<Json>;
        };
        Relationships: [];
      };
      promo_placements: {
        Row: {
          active: boolean;
          promo_id: string;
          slot: Database["public"]["Enums"]["promo_slot"];
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          promo_id: string;
          slot: Database["public"]["Enums"]["promo_slot"];
        };
        Update: {
          active?: boolean;
          promo_id?: string;
          slot?: Database["public"]["Enums"]["promo_slot"];
        };
        Relationships: [
          {
            foreignKeyName: "promo_placements_promo_id_fkey";
            columns: ["promo_id"];
            isOneToOne: false;
            referencedRelation: "promos";
            referencedColumns: ["id"];
          },
        ];
      };
      promos: {
        Row: {
          active: boolean;
          advertiser_id: string;
          amount_kes: number | null;
          archived_at: string | null;
          created_at: string;
          created_by: string | null;
          ends_at: string | null;
          first_active_at: string | null;
          id: string;
          ink: string;
          kind: Database["public"]["Enums"]["promo_kind"];
          media: NonNullable<Json>;
          paid_until: string | null;
          paint: string;
          slug: string;
          starts_at: string;
          title: string;
          updated_at: string;
          use_school_livery: boolean;
          weight: number;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          advertiser_id: string;
          amount_kes?: number | null;
          archived_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          ends_at?: string | null;
          first_active_at?: string | null;
          id?: string;
          ink?: string;
          kind: Database["public"]["Enums"]["promo_kind"];
          media?: NonNullable<Json>;
          paid_until?: string | null;
          paint?: string;
          slug: string;
          starts_at?: string;
          title: string;
          updated_at?: string;
          use_school_livery?: boolean;
          weight?: number;
        };
        Update: {
          active?: boolean;
          advertiser_id?: string;
          amount_kes?: number | null;
          archived_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          ends_at?: string | null;
          first_active_at?: string | null;
          id?: string;
          ink?: string;
          kind?: Database["public"]["Enums"]["promo_kind"];
          media?: NonNullable<Json>;
          paid_until?: string | null;
          paint?: string;
          slug?: string;
          starts_at?: string;
          title?: string;
          updated_at?: string;
          use_school_livery?: boolean;
          weight?: number;
        };
        Relationships: [
          {
            foreignKeyName: "promos_advertiser_id_fkey";
            columns: ["advertiser_id"];
            isOneToOne: false;
            referencedRelation: "advertisers";
            referencedColumns: ["id"];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          failures: number;
          id: string;
          last_ok_at: string | null;
          p256dh: string;
          seen_at: string;
          user_agent: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          failures?: number;
          id?: string;
          last_ok_at?: string | null;
          p256dh: string;
          seen_at?: string;
          user_agent?: string | null;
          user_id: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          endpoint?: string;
          failures?: number;
          id?: string;
          last_ok_at?: string | null;
          p256dh?: string;
          seen_at?: string;
          user_agent?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      referral_rewards: {
        Row: {
          days: number;
          friend_id: string | null;
          granted_at: string;
          id: string;
          inviter_id: string;
          payment_id: string | null;
          reason: string | null;
          reversed_at: string | null;
          subscription_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          days: number;
          friend_id?: string | null;
          granted_at?: string;
          id?: string;
          inviter_id: string;
          payment_id?: string | null;
          reason?: string | null;
          reversed_at?: string | null;
          subscription_id?: string | null;
        };
        Update: {
          days?: number;
          friend_id?: string | null;
          granted_at?: string;
          id?: string;
          inviter_id?: string;
          payment_id?: string | null;
          reason?: string | null;
          reversed_at?: string | null;
          subscription_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "referral_rewards_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "referral_rewards_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "learner_subscriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      revenue_schedules: {
        Row: {
          amount_kes: number;
          created_at: string;
          ends_at: string;
          id: string;
          payment_id: string;
          recognised_kes: number;
          revenue_code: string;
          starts_at: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_kes: number;
          created_at?: string;
          ends_at: string;
          id?: string;
          payment_id: string;
          recognised_kes?: number;
          revenue_code: string;
          starts_at: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          amount_kes?: number;
          created_at?: string;
          ends_at?: string;
          id?: string;
          payment_id?: string;
          recognised_kes?: number;
          revenue_code?: string;
          starts_at?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "revenue_schedules_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: true;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
        ];
      };
      school_audit_events: {
        Row: {
          action: Database["public"]["Enums"]["school_audit_action"];
          actor_id: string | null;
          actor_role: Database["public"]["Enums"]["audit_actor_role"];
          branch_id: string | null;
          detail: NonNullable<Json>;
          id: string;
          member_id: string | null;
          occurred_at: string;
          school_id: string;
          student_link_id: string | null;
          subject_user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: Database["public"]["Enums"]["school_audit_action"];
          actor_id?: string | null;
          actor_role: Database["public"]["Enums"]["audit_actor_role"];
          branch_id?: string | null;
          detail?: NonNullable<Json>;
          id?: string;
          member_id?: string | null;
          occurred_at?: string;
          school_id: string;
          student_link_id?: string | null;
          subject_user_id?: string | null;
        };
        Update: {
          action?: Database["public"]["Enums"]["school_audit_action"];
          actor_id?: string | null;
          actor_role?: Database["public"]["Enums"]["audit_actor_role"];
          branch_id?: string | null;
          detail?: NonNullable<Json>;
          id?: string;
          member_id?: string | null;
          occurred_at?: string;
          school_id?: string;
          student_link_id?: string | null;
          subject_user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "school_audit_events_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "school_branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "school_audit_events_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "school_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "school_audit_events_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "school_audit_events_student_link_id_fkey";
            columns: ["student_link_id"];
            isOneToOne: false;
            referencedRelation: "school_student_links";
            referencedColumns: ["id"];
          },
        ];
      };
      school_branches: {
        Row: {
          address: string | null;
          created_at: string;
          hours: Json | null;
          id: string;
          is_active: boolean;
          lat: number | null;
          lng: number | null;
          name: string;
          phone: string | null;
          school_id: string;
          town: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          created_at?: string;
          hours?: Json | null;
          id?: string;
          is_active?: boolean;
          lat?: number | null;
          lng?: number | null;
          name: string;
          phone?: string | null;
          school_id: string;
          town?: string | null;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          created_at?: string;
          hours?: Json | null;
          id?: string;
          is_active?: boolean;
          lat?: number | null;
          lng?: number | null;
          name?: string;
          phone?: string | null;
          school_id?: string;
          town?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "school_branches_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      school_deals: {
        Row: {
          acknowledged_at: string | null;
          acknowledged_by: string | null;
          created_at: string;
          created_by: string | null;
          driverush_percent: number;
          ends_on: string;
          id: string;
          live_percent: number | null;
          note: string | null;
          notified_at: string | null;
          school_id: string;
          starts_on: string;
        };
        ComputedFields: never;
        Insert: {
          acknowledged_at?: string | null;
          acknowledged_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          driverush_percent: number;
          ends_on: string;
          id?: string;
          live_percent?: number | null;
          note?: string | null;
          notified_at?: string | null;
          school_id: string;
          starts_on: string;
        };
        Update: {
          acknowledged_at?: string | null;
          acknowledged_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          driverush_percent?: number;
          ends_on?: string;
          id?: string;
          live_percent?: number | null;
          note?: string | null;
          notified_at?: string | null;
          school_id?: string;
          starts_on?: string;
        };
        Relationships: [
          {
            foreignKeyName: "school_deals_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      school_invite_declines: {
        Row: {
          declined_at: string;
          link_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          declined_at?: string;
          link_id: string;
          user_id: string;
        };
        Update: {
          declined_at?: string;
          link_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "school_invite_declines_link_id_fkey";
            columns: ["link_id"];
            isOneToOne: true;
            referencedRelation: "school_student_links";
            referencedColumns: ["id"];
          },
        ];
      };
      school_liveries: {
        Row: {
          banner: Json | null;
          base_color: string;
          created_at: string;
          created_by: string | null;
          id: string;
          label: string;
          marks: NonNullable<Json>;
          paint: NonNullable<Json>;
          posters: Json | null;
          published_at: string | null;
          rail: NonNullable<Json>;
          school_id: string;
          status: Database["public"]["Enums"]["livery_status"];
          thumbs: NonNullable<Json>;
          top_board: Json | null;
        };
        ComputedFields: never;
        Insert: {
          banner?: Json | null;
          base_color: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          label: string;
          marks: NonNullable<Json>;
          paint: NonNullable<Json>;
          posters?: Json | null;
          published_at?: string | null;
          rail: NonNullable<Json>;
          school_id: string;
          status?: Database["public"]["Enums"]["livery_status"];
          thumbs?: NonNullable<Json>;
          top_board?: Json | null;
        };
        Update: {
          banner?: Json | null;
          base_color?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          label?: string;
          marks?: NonNullable<Json>;
          paint?: NonNullable<Json>;
          posters?: Json | null;
          published_at?: string | null;
          rail?: NonNullable<Json>;
          school_id?: string;
          status?: Database["public"]["Enums"]["livery_status"];
          thumbs?: NonNullable<Json>;
          top_board?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "school_liveries_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      school_member_branches: {
        Row: {
          branch_id: string;
          member_id: string;
          school_id: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          member_id: string;
          school_id: string;
        };
        Update: {
          branch_id?: string;
          member_id?: string;
          school_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "school_member_branches_branch_id_school_id_fkey";
            columns: ["branch_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "school_branches";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "school_member_branches_member_id_school_id_fkey";
            columns: ["member_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "school_members";
            referencedColumns: ["id", "school_id"];
          },
        ];
      };
      school_member_invites: {
        Row: {
          branch_ids: string[];
          closed_at: string | null;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          invited_by: string | null;
          keep_previous_owner: boolean;
          last_sent_at: string;
          role: Database["public"]["Enums"]["school_role"];
          school_id: string;
          sent_count: number;
          status: Database["public"]["Enums"]["invite_status"];
        };
        ComputedFields: never;
        Insert: {
          branch_ids?: string[];
          closed_at?: string | null;
          created_at?: string;
          email: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          keep_previous_owner?: boolean;
          last_sent_at?: string;
          role: Database["public"]["Enums"]["school_role"];
          school_id: string;
          sent_count?: number;
          status?: Database["public"]["Enums"]["invite_status"];
        };
        Update: {
          branch_ids?: string[];
          closed_at?: string | null;
          created_at?: string;
          email?: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          keep_previous_owner?: boolean;
          last_sent_at?: string;
          role?: Database["public"]["Enums"]["school_role"];
          school_id?: string;
          sent_count?: number;
          status?: Database["public"]["Enums"]["invite_status"];
        };
        Relationships: [
          {
            foreignKeyName: "school_member_invites_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      school_members: {
        Row: {
          added_by: string | null;
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["school_role"];
          school_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          added_by?: string | null;
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["school_role"];
          school_id: string;
          user_id: string;
        };
        Update: {
          added_by?: string | null;
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["school_role"];
          school_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "school_members_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      school_payment_settings: {
        Row: {
          account_name: string | null;
          bank_change_allowed_by: string | null;
          bank_change_allowed_until: string | null;
          bank_label: string | null;
          bank_live_since: string | null;
          code: string;
          created_at: string;
          is_active: boolean;
          paystack_subaccount_code: string | null;
          paystack_sync_requested_at: string | null;
          pending_account_name: string | null;
          pending_bank_label: string | null;
          pending_subaccount_code: string | null;
          price_kes: number;
          requested_at: string | null;
          requested_by: string | null;
          review_note: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          school_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_name?: string | null;
          bank_change_allowed_by?: string | null;
          bank_change_allowed_until?: string | null;
          bank_label?: string | null;
          bank_live_since?: string | null;
          code: string;
          created_at?: string;
          is_active?: boolean;
          paystack_subaccount_code?: string | null;
          paystack_sync_requested_at?: string | null;
          pending_account_name?: string | null;
          pending_bank_label?: string | null;
          pending_subaccount_code?: string | null;
          price_kes?: number;
          requested_at?: string | null;
          requested_by?: string | null;
          review_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          school_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          account_name?: string | null;
          bank_change_allowed_by?: string | null;
          bank_change_allowed_until?: string | null;
          bank_label?: string | null;
          bank_live_since?: string | null;
          code?: string;
          created_at?: string;
          is_active?: boolean;
          paystack_subaccount_code?: string | null;
          paystack_sync_requested_at?: string | null;
          pending_account_name?: string | null;
          pending_bank_label?: string | null;
          pending_subaccount_code?: string | null;
          price_kes?: number;
          requested_at?: string | null;
          requested_by?: string | null;
          review_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          school_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "school_payment_settings_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: true;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      school_profiles: {
        Row: {
          about: string | null;
          brand_ink: string | null;
          brand_paint: string | null;
          email: string | null;
          logo: Json | null;
          logo_mono: Json | null;
          phone: string | null;
          school_id: string;
          socials: NonNullable<Json>;
          tagline: string | null;
          updated_at: string;
          updated_by: string | null;
          website_url: string | null;
          whatsapp: string | null;
        };
        ComputedFields: never;
        Insert: {
          about?: string | null;
          brand_ink?: string | null;
          brand_paint?: string | null;
          email?: string | null;
          logo?: Json | null;
          logo_mono?: Json | null;
          phone?: string | null;
          school_id: string;
          socials?: NonNullable<Json>;
          tagline?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          website_url?: string | null;
          whatsapp?: string | null;
        };
        Update: {
          about?: string | null;
          brand_ink?: string | null;
          brand_paint?: string | null;
          email?: string | null;
          logo?: Json | null;
          logo_mono?: Json | null;
          phone?: string | null;
          school_id?: string;
          socials?: NonNullable<Json>;
          tagline?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          website_url?: string | null;
          whatsapp?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "school_profiles_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: true;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      school_sponsorships: {
        Row: {
          created_at: string;
          created_by: string | null;
          ends_on: string | null;
          id: string;
          note: string | null;
          school_id: string;
          starts_on: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          ends_on?: string | null;
          id?: string;
          note?: string | null;
          school_id: string;
          starts_on: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          ends_on?: string | null;
          id?: string;
          note?: string | null;
          school_id?: string;
          starts_on?: string;
        };
        Relationships: [
          {
            foreignKeyName: "school_sponsorships_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      school_student_links: {
        Row: {
          added_at: string;
          added_by: string | null;
          branch_choice: Database["public"]["Enums"]["branch_choice"] | null;
          branch_id: string;
          email: string;
          end_reason: Database["public"]["Enums"]["link_end_reason"] | null;
          ended_at: string | null;
          expires_at: string;
          id: string;
          last_sent_at: string;
          pass_ends_at: string | null;
          school_enrolled_at: string | null;
          school_enrolled_by: string | null;
          school_id: string;
          sent_count: number;
          source: Database["public"]["Enums"]["enrolment_source"];
          starts_at: string | null;
          status: Database["public"]["Enums"]["student_link_status"];
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          added_at?: string;
          added_by?: string | null;
          branch_choice?: Database["public"]["Enums"]["branch_choice"] | null;
          branch_id: string;
          email: string;
          end_reason?: Database["public"]["Enums"]["link_end_reason"] | null;
          ended_at?: string | null;
          expires_at?: string;
          id?: string;
          last_sent_at?: string;
          pass_ends_at?: string | null;
          school_enrolled_at?: string | null;
          school_enrolled_by?: string | null;
          school_id: string;
          sent_count?: number;
          source?: Database["public"]["Enums"]["enrolment_source"];
          starts_at?: string | null;
          status?: Database["public"]["Enums"]["student_link_status"];
          user_id?: string | null;
        };
        Update: {
          added_at?: string;
          added_by?: string | null;
          branch_choice?: Database["public"]["Enums"]["branch_choice"] | null;
          branch_id?: string;
          email?: string;
          end_reason?: Database["public"]["Enums"]["link_end_reason"] | null;
          ended_at?: string | null;
          expires_at?: string;
          id?: string;
          last_sent_at?: string;
          pass_ends_at?: string | null;
          school_enrolled_at?: string | null;
          school_enrolled_by?: string | null;
          school_id?: string;
          sent_count?: number;
          source?: Database["public"]["Enums"]["enrolment_source"];
          starts_at?: string | null;
          status?: Database["public"]["Enums"]["student_link_status"];
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "school_student_links_branch_id_school_id_fkey";
            columns: ["branch_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "school_branches";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "school_student_links_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      school_subaccounts: {
        Row: {
          active: boolean | null;
          applied_hash: string | null;
          checked_at: string | null;
          code: string;
          fixed: string[] | null;
          fixed_at: string | null;
          is_verified: boolean | null;
          last_error: string | null;
          made_at: string;
          made_by: string | null;
          paystack_number: string | null;
          school_id: string;
          source: string;
          split_percent: number | null;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean | null;
          applied_hash?: string | null;
          checked_at?: string | null;
          code: string;
          fixed?: string[] | null;
          fixed_at?: string | null;
          is_verified?: boolean | null;
          last_error?: string | null;
          made_at?: string;
          made_by?: string | null;
          paystack_number?: string | null;
          school_id: string;
          source: string;
          split_percent?: number | null;
        };
        Update: {
          active?: boolean | null;
          applied_hash?: string | null;
          checked_at?: string | null;
          code?: string;
          fixed?: string[] | null;
          fixed_at?: string | null;
          is_verified?: boolean | null;
          last_error?: string | null;
          made_at?: string;
          made_by?: string | null;
          paystack_number?: string | null;
          school_id?: string;
          source?: string;
          split_percent?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "school_subaccounts_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      school_subscriptions: {
        Row: {
          created_at: string;
          ends_at: string;
          id: string;
          plan_id: string;
          school_id: string;
          starts_at: string;
          status: Database["public"]["Enums"]["subscription_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ends_at: string;
          id?: string;
          plan_id: string;
          school_id: string;
          starts_at?: string;
          status?: Database["public"]["Enums"]["subscription_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          ends_at?: string;
          id?: string;
          plan_id?: string;
          school_id?: string;
          starts_at?: string;
          status?: Database["public"]["Enums"]["subscription_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "school_subscriptions_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "school_subscriptions_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      schools: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          slug: string;
          status: Database["public"]["Enums"]["school_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          slug: string;
          status?: Database["public"]["Enums"]["school_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          slug?: string;
          status?: Database["public"]["Enums"]["school_status"];
          updated_at?: string;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          created_at: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_free_pass: {
        Args: { p_invite_id: string };
        Returns: {
          ends_at: string;
          starts_at: string;
          subscription_id: string;
        }[];
      };
      ack_notification_email: {
        Args: { p_msg_id: number; p_notification_id: string; p_state: string };
        Returns: undefined;
      };
      ack_notification_push: {
        Args: {
          p_failed?: string[];
          p_gone?: string[];
          p_msg_id: number;
          p_notification_id: string;
          p_ok?: string[];
          p_state: string;
        };
        Returns: undefined;
      };
      ack_outbound_email: {
        Args: { p_email_id: string; p_msg_id: number; p_state: string };
        Returns: undefined;
      };
      active_promos: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_allow_bank_change: {
        Args: { p_note: string; p_school_id: string };
        Returns: string;
      };
      admin_close_period: {
        Args: { p_month: string; p_reason: string };
        Returns: undefined;
      };
      admin_conversion: { Args: { p_days?: number }; Returns: Json };
      admin_create_price_offer: {
        Args: {
          p_ends_at?: string;
          p_label: string;
          p_plan_code: string;
          p_price_kes: number;
          p_starts_at?: string;
        };
        Returns: string;
      };
      admin_create_school: {
        Args: {
          p_months?: number;
          p_name: string;
          p_owner_email: string;
          p_percent?: number;
          p_slug: string;
        };
        Returns: string;
      };
      admin_end_sponsorship: {
        Args: { p_sponsorship_id: string };
        Returns: undefined;
      };
      admin_free_passes: {
        Args: Record<PropertyKey, never>;
        Returns: {
          accepted_by: string;
          accepted_by_name: string;
          closed_at: string;
          created_at: string;
          email: string;
          expires_at: string;
          full_name: string;
          invite_id: string;
          invited_by_name: string;
          last_sent_at: string;
          months: number;
          note: string;
          pass_ends_at: string;
          sent_count: number;
          state: string;
        }[];
      };
      admin_grant_time: {
        Args: {
          p_days: number;
          p_months: number;
          p_note: string;
          p_user_id: string;
        };
        Returns: string;
      };
      admin_hand_over_school: {
        Args: {
          p_keep_previous_owner?: boolean;
          p_owner_email: string;
          p_school_id: string;
        };
        Returns: string;
      };
      admin_learner_detail: { Args: { p_user_id: string }; Returns: Json };
      admin_learning_metrics: { Args: { p_days?: number }; Returns: Json };
      admin_list_bank_requests: {
        Args: Record<PropertyKey, never>;
        Returns: {
          live_bank_label: string;
          pending_account_name: string;
          pending_bank_label: string;
          requested_at: string;
          requested_by_email: string;
          school_id: string;
          school_name: string;
        }[];
      };
      admin_list_learners: {
        Args: {
          p_activity?: string;
          p_limit?: number;
          p_offset?: number;
          p_paid?: string;
          p_school?: string;
          p_scope?: string;
          p_search?: string;
          p_sort?: string;
        };
        Returns: {
          email: string;
          full_name: string;
          joined_at: string;
          last_active_at: string;
          levels_done: number;
          levels_total: number;
          paying: boolean;
          readiness: number;
          ready: boolean;
          schools: string[];
          signs_mastered: number;
          streak_days: number;
          total_count: number;
          total_seconds: number;
          user_id: string;
        }[];
      };
      admin_list_payments: {
        Args: {
          p_limit: number;
          p_offset: number;
          p_school_id?: string;
          p_search: string;
          p_status: string;
        };
        Returns: {
          amount_kes: number;
          created_at: string;
          driverush_share_kes: number;
          fee_kes: number;
          id: string;
          payer_email: string;
          plan_code: string;
          provider_ref: string;
          school_id: string;
          school_name: string;
          school_share_kes: number;
          self_enrol_fee_kes: number;
          settled_at: string;
          status: Database["public"]["Enums"]["payment_status"];
          total: number;
        }[];
      };
      admin_list_schools: {
        Args: {
          p_limit: number;
          p_livery: string;
          p_offset: number;
          p_search: string;
          p_sponsoring: string;
          p_status: string;
        };
        Returns: {
          admins: number;
          branches: number;
          created_at: string;
          drafts: number;
          id: string;
          invited_owner_email: string;
          livery: string;
          name: string;
          owner_email: string;
          slug: string;
          sponsoring: boolean;
          status: Database["public"]["Enums"]["school_status"];
          students: number;
          total: number;
        }[];
      };
      admin_live_schools: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active_students: number;
          class_hours_shown: number;
          deal_percent: number;
          first_month: boolean;
          live_kes_this_month: number;
          live_money_week_kes: number;
          live_on: boolean;
          live_percent: number;
          live_since: string;
          name: string;
          pending_acceptance: boolean;
          school_id: string;
          status: Database["public"]["Enums"]["school_status"];
          takes_payments: boolean;
        }[];
      };
      admin_livery_draft_get: { Args: { p_livery_id: string }; Returns: Json };
      admin_mark_deal_notified: {
        Args: { p_deal_id: string };
        Returns: undefined;
      };
      admin_older_payouts_due: {
        Args: Record<PropertyKey, never>;
        Returns: {
          due_kes: number;
          paid_at: string;
          payee: string;
          reference: string;
          school: string;
          school_id: string;
        }[];
      };
      admin_payment_totals: {
        Args: Record<PropertyKey, never>;
        Returns: {
          driverush_fees_kes: number;
          driverush_kes: number;
          fees_kes: number;
          month: string;
          paid_kes: number;
          payments: number;
          refunded: number;
          school_fees_kes: number;
          schools_kes: number;
          self_enrol_kes: number;
        }[];
      };
      admin_paystack_check: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_post_adjustment: {
        Args: {
          p_book_id: string;
          p_entry_date: string;
          p_lines: Json;
          p_memo: string;
        };
        Returns: string;
      };
      admin_publish_livery: {
        Args: { p_livery_id: string };
        Returns: undefined;
      };
      admin_record_payout: {
        Args: {
          p_amount_kes: number;
          p_business: string;
          p_payment_refs: string[];
          p_paystack_id: string;
          p_school_id: string;
          p_settled_on: string;
        };
        Returns: string;
      };
      admin_referral_stats: {
        Args: { p_days?: number };
        Returns: {
          days_granted: number;
          inviters: number;
          joined: number;
          paid: number;
          reversed: number;
        }[];
      };
      admin_refund_reference: {
        Args: { p_payment_id: string };
        Returns: string;
      };
      admin_reopen_period: {
        Args: { p_month: string; p_reason: string };
        Returns: undefined;
      };
      admin_resend_free_pass: {
        Args: { p_invite_id: string };
        Returns: undefined;
      };
      admin_retire_livery: {
        Args: { p_livery_id: string };
        Returns: undefined;
      };
      admin_revenue_months: {
        Args: { p_months?: number };
        Returns: {
          avg_school_cut: number;
          driverush_kes: number;
          month: string;
          own_passes: number;
          revenue_kes: number;
          school_passes: number;
          schools_kes: number;
        }[];
      };
      admin_reverse_entry: {
        Args: { p_entry_id: string; p_memo: string };
        Returns: string;
      };
      admin_review_bank: {
        Args: { p_approve: boolean; p_note: string; p_school_id: string };
        Returns: string;
      };
      admin_run_paystack_check: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      admin_school_counts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active: number;
          setup: number;
          sponsoring: number;
          total: number;
        }[];
      };
      admin_school_subaccounts: {
        Args: { p_school_id: string };
        Returns: {
          active: boolean;
          checked_at: string;
          code: string;
          fixed: string[];
          fixed_at: string;
          is_verified: boolean;
          last_error: string;
          made_at: string;
          percent: number;
          role: string;
          source: string;
          split_percent: number;
          sync_requested_at: string;
          want_active: boolean;
        }[];
      };
      admin_send_free_pass: {
        Args: {
          p_email: string;
          p_full_name: string;
          p_months: number;
          p_note: string;
        };
        Returns: string;
      };
      admin_set_live_settings: {
        Args: {
          p_first_month_weeks: number;
          p_learner_hour_kes: number;
          p_live_percent_default: number;
          p_live_percent_max: number;
          p_live_percent_min: number;
          p_max_learners: number;
          p_min_weekly_class_hours: number;
          p_recording_days: number;
          p_spend_share: number;
          p_total_percent_max: number;
        };
        Returns: undefined;
      };
      admin_set_plan_price: {
        Args: { p_code: string; p_price_kes: number };
        Returns: undefined;
      };
      admin_set_school_deal: {
        Args: {
          p_months?: number;
          p_note?: string;
          p_percent: number;
          p_school_id: string;
          p_starts_on?: string;
        };
        Returns: string;
      };
      admin_set_school_live: {
        Args: { p_live_percent: number; p_note?: string; p_school_id: string };
        Returns: string;
      };
      admin_set_school_pass_terms: {
        Args: {
          p_deal_months: number;
          p_default_percent: number;
          p_min_school_price_kes: number;
          p_self_enrol_cover_kes: number;
          p_self_enrol_fee_kes: number;
        };
        Returns: undefined;
      };
      admin_set_school_payments: {
        Args: {
          p_account_name: string;
          p_bank_label: string;
          p_code: string;
          p_is_active: boolean;
          p_school_id: string;
          p_subaccount_code: string;
        };
        Returns: string;
      };
      admin_set_school_status: {
        Args: {
          p_school_id: string;
          p_status: Database["public"]["Enums"]["school_status"];
        };
        Returns: undefined;
      };
      admin_set_sponsorship: {
        Args: {
          p_ends_on: string;
          p_note: string;
          p_school_id: string;
          p_starts_on: string;
        };
        Returns: string;
      };
      admin_stop_price_offer: {
        Args: { p_offer_id: string };
        Returns: undefined;
      };
      admin_subaccounts_to_verify: {
        Args: Record<PropertyKey, never>;
        Returns: {
          bank_label: string;
          checked_at: string;
          code: string;
          made_at: string;
          role: string;
          school_id: string;
          school_name: string;
        }[];
      };
      admin_withdraw_free_pass: {
        Args: { p_invite_id: string };
        Returns: undefined;
      };
      board_schools: { Args: Record<PropertyKey, never>; Returns: Json };
      choose_track: { Args: { p_track_id: string }; Returns: undefined };
      claim_notification_emails: {
        Args: { p_batch?: number };
        Returns: {
          channel: string;
          email: string;
          kind: string;
          msg_id: number;
          name: string;
          notification_id: string;
          params: Json;
          path: string;
          recipient_id: string;
          school_name: string;
          subscriptions: Json;
        }[];
      };
      claim_outbound_emails: {
        Args: { p_batch?: number };
        Returns: {
          email_id: string;
          kind: string;
          msg_id: number;
          params: Json;
          to_email: string;
        }[];
      };
      claim_payment_checks: { Args: { p_limit?: number }; Returns: string[] };
      claim_paystack_jobs: {
        Args: { p_batch?: number };
        Returns: {
          msg_id: number;
          run_id: string;
          school_id: string;
          subaccount: string;
          subaccount_number: string;
          unit: string;
          window_from: string;
          window_to: string;
        }[];
      };
      claim_referral: { Args: { p_code: string }; Returns: string };
      complete_onboarding: {
        Args: {
          p_full_name: string;
          p_is_private: boolean;
          p_username: string;
        };
        Returns: undefined;
      };
      continue_paystack_queue: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      custom_access_token_hook: { Args: { event: Json }; Returns: Json };
      fail_payment: {
        Args: { p_raw: Json; p_reference: string };
        Returns: undefined;
      };
      finance_overview: { Args: { p_month: string }; Returns: Json };
      finish_paystack_job: {
        Args: {
          p_from?: string;
          p_msg_id: number;
          p_outcome: Json;
          p_run_id: string;
          p_to?: string;
          p_unit: string;
        };
        Returns: undefined;
      };
      free_pass_for_me: {
        Args: { p_invite_id: string };
        Returns: {
          email_hint: string;
          expires_at: string;
          for_me: boolean;
          full_name: string;
          months: number;
          pass_ends_at: string;
          state: string;
        }[];
      };
      grant_platform_role: {
        Args: {
          p_role: Database["public"]["Enums"]["app_role"];
          p_user_id: string;
        };
        Returns: undefined;
      };
      leaderboard: {
        Args: {
          p_board: string;
          p_limit?: number;
          p_period: string;
          p_school_id?: string;
        };
        Returns: {
          full_name: string;
          is_me: boolean;
          is_private: boolean;
          masked: boolean;
          points: number;
          rank: number;
          school_name: string;
          username: string;
        }[];
      };
      learner_accept_school_link: {
        Args: { p_link_id: string };
        Returns: undefined;
      };
      learner_decline_school_link: {
        Args: { p_link_id: string };
        Returns: undefined;
      };
      learner_leave_school: { Args: { p_link_id: string }; Returns: undefined };
      ledger_monthly: {
        Args: { p_book_id: string; p_from: string; p_to: string };
        Returns: {
          code: string;
          credit_kes: number;
          debit_kes: number;
          month: string;
          name: string;
          type: Database["public"]["Enums"]["ledger_account_type"];
        }[];
      };
      ledger_record_settlement: {
        Args: {
          p_amount_kes: number;
          p_fees_kes: number;
          p_payment_refs: string[];
          p_paystack_id: string;
          p_raw: Json;
          p_settled_on: string;
          p_status: string;
          p_subaccount_code: string;
        };
        Returns: string;
      };
      ledger_trial_balance: {
        Args: { p_as_of: string; p_book_id: string };
        Returns: {
          balance_kes: number;
          code: string;
          credit_kes: number;
          debit_kes: number;
          name: string;
          normal_side: Database["public"]["Enums"]["ledger_side"];
          type: Database["public"]["Enums"]["ledger_account_type"];
        }[];
      };
      link_emails_off: {
        Args: { p_mail: string; p_user: string };
        Returns: boolean;
      };
      live_settings_read: {
        Args: Record<PropertyKey, never>;
        Returns: {
          first_month_weeks: number;
          id: boolean;
          learner_hour_kes: number;
          live_percent_default: number;
          live_percent_max: number;
          live_percent_min: number;
          max_learners: number;
          min_weekly_class_hours: number;
          recording_days: number;
          spend_share: number;
          total_percent_max: number;
          updated_at: string;
          updated_by: string | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "live_settings";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      mark_notifications_read: {
        Args: { p_ids?: string[]; p_school_id?: string };
        Returns: number;
      };
      money_now: { Args: { p_school_id: string }; Returns: Json };
      my_emails_off: { Args: Record<PropertyKey, never>; Returns: boolean };
      my_entitlement: {
        Args: Record<PropertyKey, never>;
        Returns: {
          branch_id: string;
          chosen_track_id: string;
          ends_at: string;
          full_access: boolean;
          other_running: boolean;
          own_track_id: string;
          pass_ends_at: string;
          pass_starts_at: string;
          pending_invites: number;
          school_id: string;
          school_name: string;
          school_slug: string;
          tier: string;
          writable: boolean;
        }[];
      };
      my_leaderboard_rank: {
        Args: { p_board: string; p_period: string; p_school_id?: string };
        Returns: {
          entrants: number;
          listed: boolean;
          next_rank: number;
          points: number;
          points_to_next: number;
          rank: number;
        }[];
      };
      my_leaderboard_school: {
        Args: Record<PropertyKey, never>;
        Returns: {
          school_id: string;
          school_name: string;
        }[];
      };
      my_member_invites: {
        Args: Record<PropertyKey, never>;
        Returns: {
          branch_names: string[];
          expires_at: string;
          invite_id: string;
          invited_by_name: string;
          logo_path: string;
          role: Database["public"]["Enums"]["school_role"];
          school_id: string;
          school_name: string;
        }[];
      };
      my_notification_settings: {
        Args: Record<PropertyKey, never>;
        Returns: {
          audience: string;
          category: string;
          description: string;
          email: boolean;
          in_app: boolean;
          kind: string;
          label: string;
          push: boolean;
          school_id: string;
        }[];
      };
      my_notifications: {
        Args: {
          p_before?: string;
          p_before_id?: string;
          p_limit?: number;
          p_school_id?: string;
          p_unread_only?: boolean;
        };
        Returns: {
          created_at: string;
          id: string;
          kind: string;
          params: Json;
          path: string;
          read_at: string;
          school_id: string;
          school_name: string;
        }[];
      };
      my_pass_offers: {
        Args: Record<PropertyKey, never>;
        Returns: {
          branch_id: string;
          branch_name: string;
          code: string;
          driverush_percent: number;
          link_id: string;
          linked: boolean;
          price_kes: number;
          school_id: string;
          school_name: string;
          self_enrol_fee_kes: number;
          track_ends_at: string;
          track_id: string;
        }[];
      };
      my_profile: {
        Args: Record<PropertyKey, never>;
        Returns: {
          avatar_url: string;
          created_at: string;
          email: string;
          full_name: string;
          id: string;
          is_private: boolean;
          onboarded_at: string;
          username: string;
          username_changed_at: string;
        }[];
      };
      my_referrals: {
        Args: Record<PropertyKey, never>;
        Returns: {
          days_earned: number;
          friends: Json;
          friends_joined: number;
          friends_paid: number;
          invite_code: string;
        }[];
      };
      my_school_invites: {
        Args: Record<PropertyKey, never>;
        Returns: {
          added_at: string;
          branch_name: string;
          expires_at: string;
          link_id: string;
          school_name: string;
        }[];
      };
      my_schools: {
        Args: Record<PropertyKey, never>;
        Returns: {
          branch_ids: string[];
          logo_path: string;
          name: string;
          notify_scope: string;
          role: Database["public"]["Enums"]["school_role"];
          school_id: string;
          slug: string;
          status: Database["public"]["Enums"]["school_status"];
          unread: number;
        }[];
      };
      my_theory_progress: {
        Args: Record<PropertyKey, never>;
        Returns: {
          attempts: number;
          average_score: number;
          best_score: number;
          completed_at: string;
          completed_weight: number;
          finished_attempts: number;
          first_score: number;
          is_completed: boolean;
          last_at: string;
          last_score: number;
          level_id: string;
          progress_percentage: number;
          score: number;
          total_weight: number;
          unit_id: string;
        }[];
      };
      my_tracks: {
        Args: Record<PropertyKey, never>;
        Returns: {
          branch_name: string;
          chosen: boolean;
          enrolled: boolean;
          pass_ends_at: string;
          running: boolean;
          school_id: string;
          school_name: string;
          school_slug: string;
          track_id: string;
          writable: boolean;
        }[];
      };
      my_unread_counts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          school_id: string;
          unread: number;
        }[];
      };
      pass_prices: {
        Args: Record<PropertyKey, never>;
        Returns: {
          code: string;
          list_price_kes: number;
          months: number;
          name: string;
          offer_ends_at: string;
          offer_id: string;
          offer_label: string;
          offer_starts_at: string;
          price_kes: number;
        }[];
      };
      pass_school_by_code: {
        Args: { p_code: string };
        Returns: {
          branches: Json;
          driverush_percent: number;
          logo: string;
          price_kes: number;
          school_id: string;
          school_name: string;
          school_slug: string;
          self_enrol_fee_kes: number;
        }[];
      };
      pass_school_search: {
        Args: { p_query: string };
        Returns: {
          code: string;
          logo: string;
          school_id: string;
          school_name: string;
          towns: string[];
        }[];
      };
      paystack_expected: {
        Args: { p_school_id?: string };
        Returns: {
          active: boolean;
          applied_hash: string;
          business_name: string;
          checked_at: string;
          code: string;
          contact_email: string;
          contact_name: string;
          contact_phone: string;
          is_verified: boolean;
          made_at: string;
          percent: number;
          role: string;
          school_code: string;
          school_id: string;
          split_percent: number;
          want_active: boolean;
        }[];
      };
      paystack_school_details: {
        Args: { p_school_id: string };
        Returns: {
          business_name: string;
          contact_email: string;
          contact_name: string;
          contact_phone: string;
          percent: number;
          school_code: string;
        }[];
      };
      paystack_sync_done: {
        Args: { p_requested_at: string; p_school_id: string };
        Returns: boolean;
      };
      paystack_sync_requested: {
        Args: Record<PropertyKey, never>;
        Returns: {
          requested_at: string;
          school_id: string;
        }[];
      };
      profile_by_username: {
        Args: { p_username: string };
        Returns: {
          avatar_url: string;
          drill_answered: number;
          full_name: string;
          is_me: boolean;
          is_private: boolean;
          member_since: string;
          points: number;
          practice_minutes: number;
          rank: number;
          school_name: string;
          signs_graded: number;
          username: string;
          visible: boolean;
          week_points: number;
          week_rank: number;
        }[];
      };
      record_acquisition: {
        Args: {
          p_campaign?: string;
          p_click_id?: string;
          p_content?: string;
          p_first_seen_at?: string;
          p_landing_path?: string;
          p_medium?: string;
          p_source: string;
        };
        Returns: undefined;
      };
      record_learner_events: {
        Args: { p_events: Json; p_sent_at: string };
        Returns: Json;
      };
      record_paystack_state: {
        Args: {
          p_active?: boolean;
          p_applied_hash?: string;
          p_code: string;
          p_error?: string;
          p_fixed?: string[];
          p_percent?: number;
          p_verified?: boolean;
        };
        Returns: boolean;
      };
      record_school_subaccount: {
        Args: {
          p_by?: string;
          p_code: string;
          p_school_id: string;
          p_source: string;
        };
        Returns: boolean;
      };
      recorded_settlements: { Args: { p_ids: string[] }; Returns: string[] };
      refund_payment: {
        Args: { p_raw: Json; p_reference: string };
        Returns: undefined;
      };
      remember_subaccount_number: {
        Args: { p_code: string; p_number: string };
        Returns: undefined;
      };
      remove_push_subscription: {
        Args: { p_endpoint: string };
        Returns: undefined;
      };
      replace_paystack_banks: { Args: { p_banks: Json }; Returns: number };
      revoke_platform_role: {
        Args: {
          p_role: Database["public"]["Enums"]["app_role"];
          p_user_id: string;
        };
        Returns: undefined;
      };
      save_push_subscription: {
        Args: {
          p_auth: string;
          p_endpoint: string;
          p_p256dh: string;
          p_user_agent?: string;
        };
        Returns: undefined;
      };
      school_accept_member_invite: {
        Args: { p_invite_id: string };
        Returns: string;
      };
      school_acknowledge_deal: {
        Args: { p_deal_id: string };
        Returns: undefined;
      };
      school_activity: {
        Args: {
          p_action?: string;
          p_actor_id?: string;
          p_branch_id?: string;
          p_limit?: number;
          p_offset?: number;
          p_school_id: string;
        };
        Returns: {
          action: Database["public"]["Enums"]["school_audit_action"];
          actor_id: string;
          actor_name: string;
          actor_role: Database["public"]["Enums"]["audit_actor_role"];
          branch_name: string;
          detail: Json;
          event_id: string;
          member_name: string;
          occurred_at: string;
          student_email: string;
          student_link_id: string;
          total_count: number;
        }[];
      };
      school_add_admin: {
        Args: { p_branch_ids: string[]; p_email: string; p_school_id: string };
        Returns: string;
      };
      school_add_student: {
        Args: { p_branch_id: string; p_email: string };
        Returns: string;
      };
      school_add_students: {
        Args: { p_branch_id: string; p_emails: string[] };
        Returns: {
          email: string;
          link_id: string;
          outcome: string;
        }[];
      };
      school_bank_rules: {
        Args: { p_school_id: string };
        Returns: {
          allowed_until: string;
          bank_live_since: string;
          blocked: string;
          keep_days: number;
          keep_until: string;
          max_sends: number;
          next_send_at: string;
          sends_in_window: number;
          sends_left: number;
        }[];
      };
      school_bank_send_blocked: {
        Args: { p_school_id: string };
        Returns: string;
      };
      school_branch_compare: {
        Args: { p_school_id: string; p_when?: string };
        Returns: {
          active_week: number;
          avg_readiness: number;
          branch_id: string;
          earned_kes: number;
          is_active: boolean;
          name: string;
          passes: number;
          ready: number;
          sold_kes: number;
          students: number;
          theory_score: number;
        }[];
      };
      school_cancel_member_invite: {
        Args: { p_invite_id: string };
        Returns: undefined;
      };
      school_cancel_student_invite: {
        Args: { p_link_id: string };
        Returns: undefined;
      };
      school_class_overview: {
        Args: { p_branch_id?: string; p_school_id: string };
        Returns: Json;
      };
      school_create_branch: {
        Args: { p_name: string; p_school_id: string; p_town: string };
        Returns: string;
      };
      school_decline_member_invite: {
        Args: { p_invite_id: string };
        Returns: undefined;
      };
      school_earnings: {
        Args: {
          p_branch_id?: string;
          p_from?: string;
          p_school_id: string;
          p_to?: string;
        };
        Returns: {
          branch_id: string;
          branch_name: string;
          driverush_share_kes: number;
          fee_kes: number;
          learner_email: string;
          net_kes: number;
          paid_at: string;
          payment_id: string;
          price_kes: number;
          school_share_kes: number;
          self_enrol_fee_kes: number;
          status: Database["public"]["Enums"]["payment_status"];
        }[];
      };
      school_earnings_totals: {
        Args: { p_school_id: string };
        Returns: {
          last_month_kes: number;
          last_month_learners: number;
          this_month_kes: number;
          this_month_learners: number;
        }[];
      };
      school_enrol_self_joined: {
        Args: { p_link_id: string };
        Returns: undefined;
      };
      school_enrolment_weeks: {
        Args: { p_branch_id?: string; p_school_id: string; p_weeks?: number };
        Returns: {
          ended: number;
          joined: number;
          week: string;
        }[];
      };
      school_invite_counts: {
        Args: { p_school_id: string };
        Returns: {
          invites: number;
          status: string;
        }[];
      };
      school_invites: {
        Args: {
          p_kind?: string;
          p_limit?: number;
          p_offset?: number;
          p_school_id: string;
          p_search?: string;
          p_status?: string;
        };
        Returns: {
          answered_at: string;
          branch_ids: string[];
          email: string;
          expires_at: string;
          first_sent_at: string;
          id: string;
          invited_by_name: string;
          kind: string;
          last_sent_at: string;
          sent_count: number;
          status: string;
          total_count: number;
        }[];
      };
      school_leave_as_admin: {
        Args: { p_school_id: string };
        Returns: undefined;
      };
      school_live_status: {
        Args: { p_school_id: string };
        Returns: {
          active_students: number;
          blocked: string;
          class_hours: number;
          class_hours_shown: number;
          deal_percent: number;
          default_live_percent: number;
          first_month_until: string;
          left_learner_hours: number;
          live_on: boolean;
          live_percent: number;
          live_percent_max: number;
          live_percent_min: number;
          live_share_kes: number;
          live_since: string;
          locked_until: string;
          next_week_class_hours_shown: number;
          owner_blocked: string;
          paid_until: string;
          paused: string;
          pending_acceptance: boolean;
          price_kes: number;
          total_percent_max: number;
          week_start: string;
        }[];
      };
      school_members_list: {
        Args: { p_school_id: string };
        Returns: {
          branch_ids: string[];
          created_at: string;
          email: string;
          full_name: string;
          member_id: string;
          role: Database["public"]["Enums"]["school_role"];
          user_id: string;
        }[];
      };
      school_move_student_branch: {
        Args: { p_branch_id: string; p_link_id: string };
        Returns: undefined;
      };
      school_pass_info: {
        Args: { p_school_id: string };
        Returns: {
          account_name: string;
          bank_label: string;
          code: string;
          deal_accepted: boolean;
          driverush_percent: number;
          driverush_share_kes: number;
          live_percent: number;
          live_share_kes: number;
          min_price_kes: number;
          pending_account_name: string;
          pending_bank_label: string;
          price_below_min: boolean;
          price_kes: number;
          ready: boolean;
          requested_at: string;
          review_note: string;
          reviewed_at: string;
          takes_students: boolean;
        }[];
      };
      school_release_student: {
        Args: { p_link_id: string };
        Returns: undefined;
      };
      school_remove_admin: {
        Args: { p_member_id: string };
        Returns: undefined;
      };
      school_report: {
        Args: { p_month: string; p_school_id: string };
        Returns: Json;
      };
      school_request_bank: {
        Args: {
          p_account_name: string;
          p_actor: string;
          p_bank_label: string;
          p_school_id: string;
          p_subaccount_code: string;
        };
        Returns: string;
      };
      school_resend_member_invite: {
        Args: { p_invite_id: string };
        Returns: {
          branch_ids: string[];
          email: string;
          role: Database["public"]["Enums"]["school_role"];
          school_name: string;
        }[];
      };
      school_resend_student_invite: {
        Args: { p_link_id: string };
        Returns: {
          branch_name: string;
          email: string;
          school_name: string;
        }[];
      };
      school_revenue_months: {
        Args: { p_months?: number; p_school_id: string };
        Returns: {
          earned_kes: number;
          fees_kes: number;
          month: string;
          paid_kes: number;
          passes: number;
        }[];
      };
      school_roster: {
        Args: {
          p_branch_id?: string;
          p_filter?: string;
          p_limit?: number;
          p_offset?: number;
          p_school_id: string;
          p_search?: string;
          p_sort?: string;
          p_when?: string;
        };
        Returns: {
          added_by_name: string;
          branch_choice: Database["public"]["Enums"]["branch_choice"];
          branch_id: string;
          email: string;
          full_name: string;
          joined_at: string;
          last_active_at: string;
          levels_done: number;
          levels_total: number;
          link_id: string;
          mock_best_clean: number;
          mock_best_total: number;
          next_level_title: string;
          pass_ends_at: string;
          pass_running: boolean;
          practice_days: number;
          readiness: number;
          ready: boolean;
          school_enrolled_at: string;
          signs_mastered: number;
          source: Database["public"]["Enums"]["enrolment_source"];
          streak_days: number;
          stuck_level_title: string;
          test_date: string;
          test_result: string;
          total_count: number;
          total_seconds: number;
        }[];
      };
      school_set_admin_branches: {
        Args: { p_branch_ids: string[]; p_member_id: string };
        Returns: undefined;
      };
      school_set_live: {
        Args: { p_on: boolean; p_school_id: string };
        Returns: string;
      };
      school_set_logo: {
        Args: {
          p_actor: string;
          p_kind: string;
          p_ref: Json;
          p_school_id: string;
        };
        Returns: string;
      };
      school_set_pass_price: {
        Args: { p_price_kes: number; p_school_id: string };
        Returns: undefined;
      };
      school_statement: {
        Args: { p_month: string; p_school_id: string };
        Returns: Json;
      };
      school_student_detail: {
        Args: { p_link_id: string; p_school_id: string };
        Returns: Json;
      };
      school_student_history: {
        Args: { p_link_id: string; p_school_id: string };
        Returns: {
          action: Database["public"]["Enums"]["school_audit_action"];
          actor_name: string;
          actor_role: Database["public"]["Enums"]["audit_actor_role"];
          branch_name: string;
          detail: Json;
          event_id: string;
          occurred_at: string;
        }[];
      };
      school_student_progress: {
        Args: { p_branch_id?: string; p_school_id: string; p_when?: string };
        Returns: {
          branch_id: string;
          email: string;
          full_name: string;
          last_active_at: string;
          levels_done: number;
          levels_total: number;
          link_id: string;
          pass_ends_at: string;
          pass_running: boolean;
          readiness: number;
          ready: boolean;
          signs_mastered: number;
          starts_at: string;
          streak_days: number;
          stuck: boolean;
          test_date: string;
          test_result: string;
          total_seconds: number;
          track_id: string;
          user_id: string;
        }[];
      };
      school_theory_lesson: {
        Args: { p_branch_id?: string; p_level_id: string; p_school_id: string };
        Returns: {
          avg_best_score: number;
          avg_first_score: number;
          avg_tries: number;
          block_id: string;
          learners_answered: number;
          position: number;
          revealed_count: number;
        }[];
      };
      school_theory_overview: {
        Args: { p_branch_id?: string; p_school_id: string };
        Returns: {
          avg_attempts: number;
          avg_best_score: number;
          avg_first_score: number;
          hardest: Json;
          learners_finished: number;
          learners_started: number;
          level_id: string;
          title: string;
          unit_id: string;
          unit_title: string;
        }[];
      };
      school_update_branch: {
        Args: {
          p_branch_id: string;
          p_is_active: boolean;
          p_name: string;
          p_town: string;
        };
        Returns: undefined;
      };
      school_update_branch_details: {
        Args: {
          p_address: string;
          p_branch_id: string;
          p_hours: Json;
          p_lat: number;
          p_lng: number;
          p_phone: string;
        };
        Returns: undefined;
      };
      school_update_profile: {
        Args: {
          p_about: string;
          p_brand_ink: string;
          p_brand_paint: string;
          p_email: string;
          p_phone: string;
          p_school_id: string;
          p_socials: Json;
          p_tagline: string;
          p_website_url: string;
          p_whatsapp: string;
        };
        Returns: undefined;
      };
      school_withdraw_bank: {
        Args: { p_school_id: string };
        Returns: undefined;
      };
      set_job_secret: {
        Args: { p_name: string; p_value: string };
        Returns: undefined;
      };
      set_link_emails: {
        Args: {
          p_mail: string;
          p_off: boolean;
          p_source: string;
          p_user: string;
        };
        Returns: boolean;
      };
      set_my_emails: { Args: { p_on: boolean }; Returns: undefined };
      set_notification_preference: {
        Args: {
          p_email: boolean;
          p_in_app: boolean;
          p_kind: string;
          p_school_id: string;
        };
        Returns: undefined;
      };
      set_notification_push: {
        Args: { p_kind: string; p_on: boolean; p_school_id: string };
        Returns: undefined;
      };
      set_notification_scope: {
        Args: { p_school_id: string; p_scope: string };
        Returns: undefined;
      };
      settle_payment: {
        Args: {
          p_amount_kes: number;
          p_fee_kes: number;
          p_raw: Json;
          p_reference: string;
        };
        Returns: string;
      };
      settlements_elsewhere: {
        Args: { p_ids: string[]; p_school_id?: string };
        Returns: string[];
      };
      setup_jobs: { Args: Record<PropertyKey, never>; Returns: undefined };
      start_pass_checkout: {
        Args: {
          p_branch_id?: string;
          p_link_id?: string;
          p_plan_code: string;
          p_school_code?: string;
        };
        Returns: {
          amount_kes: number;
          checkout_url: string;
          email: string;
          payment_id: string;
          reference: string;
          school_id: string;
          school_name: string;
        }[];
      };
      start_paystack_run: { Args: Record<PropertyKey, never>; Returns: string };
      stop_notification_email: {
        Args: { p_kind: string; p_user: string };
        Returns: undefined;
      };
      su_archive_cost_category: {
        Args: { p_archived: boolean; p_id: string };
        Returns: undefined;
      };
      su_cost_categories: {
        Args: Record<PropertyKey, never>;
        Returns: {
          archived_at: string;
          channel: string;
          entries: number;
          id: string;
          kind: string;
          name: string;
          segment: string;
        }[];
      };
      su_cost_entries: {
        Args: { p_from: string; p_to: string };
        Returns: {
          amount_kes: number;
          category: string;
          category_id: string;
          ends_on: string;
          id: string;
          in_window_kes: number;
          kind: string;
          note: string;
          segment: string;
          starts_on: string;
          updated_at: string;
          updated_by_name: string;
          utm_campaign: string;
        }[];
      };
      su_customer_personas: {
        Args: {
          p_channel?: string;
          p_from: string;
          p_pricing?: string;
          p_to: string;
        };
        Returns: Json;
      };
      su_delete_cost_entry: { Args: { p_id: string }; Returns: undefined };
      su_economics_targets: {
        Args: Record<PropertyKey, never>;
        Returns: {
          direction: string;
          floor: number;
          low: number;
          metric: string;
          segment: string;
          target: number;
          updated_at: string;
        }[];
      };
      su_save_cost_category: {
        Args: {
          p_channel?: string;
          p_id: string;
          p_kind: string;
          p_name: string;
          p_segment: string;
        };
        Returns: string;
      };
      su_save_cost_entry: {
        Args: {
          p_amount_kes: number;
          p_category_id: string;
          p_ends_on: string;
          p_id: string;
          p_note?: string;
          p_starts_on: string;
          p_utm_campaign?: string;
        };
        Returns: string;
      };
      su_save_economics_target: {
        Args: {
          p_floor: number;
          p_low?: number;
          p_metric: string;
          p_segment: string;
          p_target: number;
        };
        Returns: undefined;
      };
      su_unit_economics: {
        Args: {
          p_alloc?: string;
          p_channel?: string;
          p_from: string;
          p_grace?: number;
          p_pricing?: string;
          p_school?: string;
          p_to: string;
        };
        Returns: Json;
      };
      su_unit_economics_breakdown: {
        Args: {
          p_from: string;
          p_grace?: number;
          p_pricing?: string;
          p_school?: string;
          p_to: string;
        };
        Returns: Json;
      };
      update_my_profile: {
        Args: {
          p_full_name?: string;
          p_is_private?: boolean;
          p_username?: string;
        };
        Returns: undefined;
      };
      username_available: { Args: { p_username: string }; Returns: string };
    };
    Enums: {
      advertiser_kind: "school" | "company";
      app_role: "driverush_su" | "driverush_admin" | "user";
      audit_actor_role: "owner" | "admin" | "staff" | "learner" | "system";
      branch_choice: "picked" | "assigned";
      enrolment_source: "invite" | "bulk" | "school_code";
      invite_status: "pending" | "accepted" | "cancelled" | "declined";
      journal_kind:
        | "sale"
        | "recognition"
        | "payout"
        | "refund"
        | "chargeback"
        | "adjustment"
        | "reversal";
      learner_event_kind:
        | "level_started"
        | "level_completed"
        | "task_attempt"
        | "mock_finished"
        | "sign_graded"
        | "practice_time"
        | "paywall_seen"
        | "progress_reset"
        | "block_answered"
        | "offer_shown"
        | "drill_graded";
      ledger_account_type:
        "asset" | "liability" | "equity" | "revenue" | "expense";
      ledger_side: "debit" | "credit";
      level_kind:
        | "warmup"
        | "slides"
        | "lanes"
        | "watch"
        | "drive"
        | "mock"
        | "lesson"
        | "road_test";
      link_end_reason: "released" | "left";
      livery_status: "draft" | "live" | "retired";
      payment_status: "pending" | "succeeded" | "failed" | "refunded";
      plan_audience: "learner" | "school";
      promo_audit_action:
        | "advertiser_created"
        | "advertiser_edited"
        | "advertiser_archived"
        | "advertiser_restored"
        | "promo_created"
        | "promo_edited"
        | "promo_media_changed"
        | "promo_activated"
        | "promo_deactivated"
        | "promo_archived"
        | "promo_restored"
        | "promo_deleted"
        | "placement_on"
        | "placement_off";
      promo_kind: "livery" | "ad";
      promo_slot:
        | "billboard"
        | "shop_board"
        | "roof_board"
        | "board_room_banner"
        | "lesson_card";
      school_audit_action:
        | "student_invited"
        | "invite_resent"
        | "invite_withdrawn"
        | "student_moved"
        | "student_released"
        | "student_enrolled"
        | "learner_joined"
        | "pass_renewed"
        | "learner_left"
        | "learner_rejoined"
        | "admin_invited"
        | "admin_invite_withdrawn"
        | "admin_joined"
        | "admin_declined"
        | "admin_branches_changed"
        | "admin_removed"
        | "admin_left"
        | "owner_changed"
        | "branch_created"
        | "branch_updated"
        | "profile_updated"
        | "logo_changed"
        | "price_changed"
        | "bank_sent"
        | "bank_reviewed"
        | "bank_withdrawn"
        | "deal_set"
        | "deal_acknowledged"
        | "livery_published"
        | "school_status_changed"
        | "live_set"
        | "bank_change_allowed";
      school_role: "owner" | "admin";
      school_status: "setup" | "active" | "suspended" | "archived";
      student_link_status: "pending" | "active" | "ended" | "cancelled";
      subscription_status: "active" | "cancelled";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      advertiser_kind: ["school", "company"],
      app_role: ["driverush_su", "driverush_admin", "user"],
      audit_actor_role: ["owner", "admin", "staff", "learner", "system"],
      branch_choice: ["picked", "assigned"],
      enrolment_source: ["invite", "bulk", "school_code"],
      invite_status: ["pending", "accepted", "cancelled", "declined"],
      journal_kind: [
        "sale",
        "recognition",
        "payout",
        "refund",
        "chargeback",
        "adjustment",
        "reversal",
      ],
      learner_event_kind: [
        "level_started",
        "level_completed",
        "task_attempt",
        "mock_finished",
        "sign_graded",
        "practice_time",
        "paywall_seen",
        "progress_reset",
        "block_answered",
        "offer_shown",
        "drill_graded",
      ],
      ledger_account_type: [
        "asset",
        "liability",
        "equity",
        "revenue",
        "expense",
      ],
      ledger_side: ["debit", "credit"],
      level_kind: [
        "warmup",
        "slides",
        "lanes",
        "watch",
        "drive",
        "mock",
        "lesson",
        "road_test",
      ],
      link_end_reason: ["released", "left"],
      livery_status: ["draft", "live", "retired"],
      payment_status: ["pending", "succeeded", "failed", "refunded"],
      plan_audience: ["learner", "school"],
      promo_audit_action: [
        "advertiser_created",
        "advertiser_edited",
        "advertiser_archived",
        "advertiser_restored",
        "promo_created",
        "promo_edited",
        "promo_media_changed",
        "promo_activated",
        "promo_deactivated",
        "promo_archived",
        "promo_restored",
        "promo_deleted",
        "placement_on",
        "placement_off",
      ],
      promo_kind: ["livery", "ad"],
      promo_slot: [
        "billboard",
        "shop_board",
        "roof_board",
        "board_room_banner",
        "lesson_card",
      ],
      school_audit_action: [
        "student_invited",
        "invite_resent",
        "invite_withdrawn",
        "student_moved",
        "student_released",
        "student_enrolled",
        "learner_joined",
        "pass_renewed",
        "learner_left",
        "learner_rejoined",
        "admin_invited",
        "admin_invite_withdrawn",
        "admin_joined",
        "admin_declined",
        "admin_branches_changed",
        "admin_removed",
        "admin_left",
        "owner_changed",
        "branch_created",
        "branch_updated",
        "profile_updated",
        "logo_changed",
        "price_changed",
        "bank_sent",
        "bank_reviewed",
        "bank_withdrawn",
        "deal_set",
        "deal_acknowledged",
        "livery_published",
        "school_status_changed",
        "live_set",
        "bank_change_allowed",
      ],
      school_role: ["owner", "admin"],
      school_status: ["setup", "active", "suspended", "archived"],
      student_link_status: ["pending", "active", "ended", "cancelled"],
      subscription_status: ["active", "cancelled"],
    },
  },
} as const;
