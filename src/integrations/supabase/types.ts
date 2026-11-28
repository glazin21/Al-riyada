export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      admin_notifications: {
        Row: {
          created_at: string;
          id: string;
          message_ar: string;
          message_en: string;
          read: boolean;
        };
        Insert: {
          created_at?: string;
          id?: string;
          message_ar?: string;
          message_en?: string;
          read?: boolean;
        };
        Update: {
          created_at?: string;
          id?: string;
          message_ar?: string;
          message_en?: string;
          read?: boolean;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          actor_label: string;
          created_at: string;
          entity: string;
          entity_id: string | null;
          id: string;
          new_value: Json | null;
          old_value: Json | null;
          summary: string;
        };
        Insert: {
          action: string;
          actor_id?: string | null;
          actor_label?: string;
          created_at?: string;
          entity: string;
          entity_id?: string | null;
          id?: string;
          new_value?: Json | null;
          old_value?: Json | null;
          summary?: string;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          actor_label?: string;
          created_at?: string;
          entity?: string;
          entity_id?: string | null;
          id?: string;
          new_value?: Json | null;
          old_value?: Json | null;
          summary?: string;
        };
        Relationships: [];
      };
      blocked_words: {
        Row: {
          match_mode: string;
          word: string;
        };
        Insert: {
          match_mode?: string;
          word: string;
        };
        Update: {
          match_mode?: string;
          word?: string;
        };
        Relationships: [];
      };
      classes: {
        Row: {
          approved: boolean;
          branch: string | null;
          created_at: string;
          description_ar: string;
          description_en: string;
          grade_id: string;
          id: string;
          name_ar: string;
          name_en: string;
          owner_id: string | null;
          slug: string;
          sort: number;
          supervisor_staff_id: string | null;
        };
        Insert: {
          approved?: boolean;
          branch?: string | null;
          created_at?: string;
          description_ar?: string;
          description_en?: string;
          grade_id: string;
          id?: string;
          name_ar?: string;
          name_en?: string;
          owner_id?: string | null;
          slug: string;
          sort?: number;
          supervisor_staff_id?: string | null;
        };
        Update: {
          approved?: boolean;
          branch?: string | null;
          created_at?: string;
          description_ar?: string;
          description_en?: string;
          grade_id?: string;
          id?: string;
          name_ar?: string;
          name_en?: string;
          owner_id?: string | null;
          slug?: string;
          sort?: number;
          supervisor_staff_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "classes_grade_id_fkey";
            columns: ["grade_id"];
            isOneToOne: false;
            referencedRelation: "grades";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "classes_supervisor_staff_id_fkey";
            columns: ["supervisor_staff_id"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
        ];
      };
      concerns: {
        Row: {
          category: string;
          contact: string;
          created_at: string;
          id: string;
          message: string;
          status: string;
        };
        Insert: {
          category?: string;
          contact?: string;
          created_at?: string;
          id?: string;
          message: string;
          status?: string;
        };
        Update: {
          category?: string;
          contact?: string;
          created_at?: string;
          id?: string;
          message?: string;
          status?: string;
        };
        Relationships: [];
      };
      contact_messages: {
        Row: {
          created_at: string;
          email: string;
          handled: boolean;
          id: string;
          message: string;
          name: string;
          subject: string;
        };
        Insert: {
          created_at?: string;
          email: string;
          handled?: boolean;
          id?: string;
          message: string;
          name: string;
          subject?: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          handled?: boolean;
          id?: string;
          message?: string;
          name?: string;
          subject?: string;
        };
        Relationships: [];
      };
      events: {
        Row: {
          created_at: string;
          description_ar: string;
          description_en: string;
          ends_on: string | null;
          id: string;
          location_ar: string;
          location_en: string;
          starts_on: string;
          title_ar: string;
          title_en: string;
        };
        Insert: {
          created_at?: string;
          description_ar?: string;
          description_en?: string;
          ends_on?: string | null;
          id?: string;
          location_ar?: string;
          location_en?: string;
          starts_on: string;
          title_ar?: string;
          title_en?: string;
        };
        Update: {
          created_at?: string;
          description_ar?: string;
          description_en?: string;
          ends_on?: string | null;
          id?: string;
          location_ar?: string;
          location_en?: string;
          starts_on?: string;
          title_ar?: string;
          title_en?: string;
        };
        Relationships: [];
      };
      exams: {
        Row: {
          class_id: string | null;
          created_at: string;
          end_time: string | null;
          exam_date: string;
          grade_id: string | null;
          id: string;
          notes_ar: string;
          notes_en: string;
          start_time: string | null;
          subject_ar: string;
          subject_en: string;
        };
        Insert: {
          class_id?: string | null;
          created_at?: string;
          end_time?: string | null;
          exam_date: string;
          grade_id?: string | null;
          id?: string;
          notes_ar?: string;
          notes_en?: string;
          start_time?: string | null;
          subject_ar?: string;
          subject_en?: string;
        };
        Update: {
          class_id?: string | null;
          created_at?: string;
          end_time?: string | null;
          exam_date?: string;
          grade_id?: string | null;
          id?: string;
          notes_ar?: string;
          notes_en?: string;
          start_time?: string | null;
          subject_ar?: string;
          subject_en?: string;
        };
        Relationships: [
          {
            foreignKeyName: "exams_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "exams_grade_id_fkey";
            columns: ["grade_id"];
            isOneToOne: false;
            referencedRelation: "grades";
            referencedColumns: ["id"];
          },
        ];
      };
      forum_categories: {
        Row: {
          description_ar: string;
          description_en: string;
          grade_id: string | null;
          id: string;
          name_ar: string;
          name_en: string;
          slug: string;
          sort: number;
        };
        Insert: {
          description_ar?: string;
          description_en?: string;
          grade_id?: string | null;
          id?: string;
          name_ar?: string;
          name_en?: string;
          slug: string;
          sort?: number;
        };
        Update: {
          description_ar?: string;
          description_en?: string;
          grade_id?: string | null;
          id?: string;
          name_ar?: string;
          name_en?: string;
          slug?: string;
          sort?: number;
        };
        Relationships: [
          {
            foreignKeyName: "forum_categories_grade_id_fkey";
            columns: ["grade_id"];
            isOneToOne: false;
            referencedRelation: "grades";
            referencedColumns: ["id"];
          },
        ];
      };
      forum_posts: {
        Row: {
          author_first_name: string;
          author_grade_id: string | null;
          author_id: string | null;
          author_kind: string;
          body: string;
          created_at: string;
          hidden: boolean;
          id: string;
          thread_id: string;
        };
        Insert: {
          author_first_name?: string;
          author_grade_id?: string | null;
          author_id?: string | null;
          author_kind?: string;
          body: string;
          created_at?: string;
          hidden?: boolean;
          id?: string;
          thread_id: string;
        };
        Update: {
          author_first_name?: string;
          author_grade_id?: string | null;
          author_id?: string | null;
          author_kind?: string;
          body?: string;
          created_at?: string;
          hidden?: boolean;
          id?: string;
          thread_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "forum_posts_author_grade_id_fkey";
            columns: ["author_grade_id"];
            isOneToOne: false;
            referencedRelation: "grades";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "forum_posts_thread_id_fkey";
            columns: ["thread_id"];
            isOneToOne: false;
            referencedRelation: "forum_threads";
            referencedColumns: ["id"];
          },
        ];
      };
      forum_reports: {
        Row: {
          created_at: string;
          id: string;
          post_id: string;
          reason: string;
          reporter_id: string | null;
          resolved_by: string | null;
          status: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          post_id: string;
          reason?: string;
          reporter_id?: string | null;
          resolved_by?: string | null;
          status?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          post_id?: string;
          reason?: string;
          reporter_id?: string | null;
          resolved_by?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "forum_reports_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "forum_posts";
            referencedColumns: ["id"];
          },
        ];
      };
      forum_threads: {
        Row: {
          author_first_name: string;
          author_grade_id: string | null;
          author_id: string | null;
          author_kind: string;
          category_id: string;
          created_at: string;
          hidden: boolean;
          id: string;
          last_post_at: string;
          locked: boolean;
          pinned: boolean;
          post_count: number;
          title: string;
        };
        Insert: {
          author_first_name?: string;
          author_grade_id?: string | null;
          author_id?: string | null;
          author_kind?: string;
          category_id: string;
          created_at?: string;
          hidden?: boolean;
          id?: string;
          last_post_at?: string;
          locked?: boolean;
          pinned?: boolean;
          post_count?: number;
          title: string;
        };
        Update: {
          author_first_name?: string;
          author_grade_id?: string | null;
          author_id?: string | null;
          author_kind?: string;
          category_id?: string;
          created_at?: string;
          hidden?: boolean;
          id?: string;
          last_post_at?: string;
          locked?: boolean;
          pinned?: boolean;
          post_count?: number;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "forum_threads_author_grade_id_fkey";
            columns: ["author_grade_id"];
            isOneToOne: false;
            referencedRelation: "grades";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "forum_threads_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "forum_categories";
            referencedColumns: ["id"];
          },
        ];
      };
      gallery: {
        Row: {
          album_ar: string;
          album_en: string;
          alt_ar: string;
          alt_en: string;
          created_at: string;
          id: string;
          image_url: string;
          sort: number;
        };
        Insert: {
          album_ar?: string;
          album_en?: string;
          alt_ar?: string;
          alt_en?: string;
          created_at?: string;
          id?: string;
          image_url: string;
          sort?: number;
        };
        Update: {
          album_ar?: string;
          album_en?: string;
          alt_ar?: string;
          alt_en?: string;
          created_at?: string;
          id?: string;
          image_url?: string;
          sort?: number;
        };
        Relationships: [];
      };
      grade_teachers: {
        Row: {
          grade_id: string;
          user_id: string;
        };
        Insert: {
          grade_id: string;
          user_id: string;
        };
        Update: {
          grade_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "grade_teachers_grade_id_fkey";
            columns: ["grade_id"];
            isOneToOne: false;
            referencedRelation: "grades";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "grade_teachers_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      grades: {
        Row: {
          created_at: string;
          description_ar: string;
          description_en: string;
          icon: string;
          id: string;
          name_ar: string;
          name_en: string;
          slug: string;
          sort: number;
          stage: string;
        };
        Insert: {
          created_at?: string;
          description_ar?: string;
          description_en?: string;
          icon?: string;
          id?: string;
          name_ar?: string;
          name_en?: string;
          slug: string;
          sort?: number;
          stage?: string;
        };
        Update: {
          created_at?: string;
          description_ar?: string;
          description_en?: string;
          icon?: string;
          id?: string;
          name_ar?: string;
          name_en?: string;
          slug?: string;
          sort?: number;
          stage?: string;
        };
        Relationships: [];
      };
      homework: {
        Row: {
          body_ar: string;
          body_en: string;
          created_at: string;
          created_by: string | null;
          due_date: string | null;
          id: string;
          subject_id: string;
          title_ar: string;
          title_en: string;
        };
        Insert: {
          body_ar?: string;
          body_en?: string;
          created_at?: string;
          created_by?: string | null;
          due_date?: string | null;
          id?: string;
          subject_id: string;
          title_ar?: string;
          title_en?: string;
        };
        Update: {
          body_ar?: string;
          body_en?: string;
          created_at?: string;
          created_by?: string | null;
          due_date?: string | null;
          id?: string;
          subject_id?: string;
          title_ar?: string;
          title_en?: string;
        };
        Relationships: [
          {
            foreignKeyName: "homework_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id"];
          },
        ];
      };
      honor_board: {
        Row: {
          achievement_ar: string;
          achievement_en: string;
          alt_ar: string;
          alt_en: string;
          consent: boolean;
          created_at: string;
          first_name_ar: string;
          first_name_en: string;
          grade_label_ar: string;
          grade_label_en: string;
          id: string;
          photo_url: string | null;
          sort: number;
        };
        Insert: {
          achievement_ar?: string;
          achievement_en?: string;
          alt_ar?: string;
          alt_en?: string;
          consent?: boolean;
          created_at?: string;
          first_name_ar?: string;
          first_name_en?: string;
          grade_label_ar?: string;
          grade_label_en?: string;
          id?: string;
          photo_url?: string | null;
          sort?: number;
        };
        Update: {
          achievement_ar?: string;
          achievement_en?: string;
          alt_ar?: string;
          alt_en?: string;
          consent?: boolean;
          created_at?: string;
          first_name_ar?: string;
          first_name_en?: string;
          grade_label_ar?: string;
          grade_label_en?: string;
          id?: string;
          photo_url?: string | null;
          sort?: number;
        };
        Relationships: [];
      };
      invite_codes: {
        Row: {
          code_hash: string;
          created_at: string;
          created_by: string | null;
          expires_at: string;
          id: string;
          label: string;
          revoked: boolean;
          used_at: string | null;
          used_by: string | null;
        };
        Insert: {
          code_hash: string;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string;
          id?: string;
          label?: string;
          revoked?: boolean;
          used_at?: string | null;
          used_by?: string | null;
        };
        Update: {
          code_hash?: string;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string;
          id?: string;
          label?: string;
          revoked?: boolean;
          used_at?: string | null;
          used_by?: string | null;
        };
        Relationships: [];
      };
      page_versions: {
        Row: {
          body_ar: string;
          body_en: string;
          created_at: string;
          created_by: string | null;
          created_by_name: string;
          id: string;
          slug: string;
          title_ar: string;
          title_en: string;
        };
        Insert: {
          body_ar?: string;
          body_en?: string;
          created_at?: string;
          created_by?: string | null;
          created_by_name?: string;
          id?: string;
          slug: string;
          title_ar?: string;
          title_en?: string;
        };
        Update: {
          body_ar?: string;
          body_en?: string;
          created_at?: string;
          created_by?: string | null;
          created_by_name?: string;
          id?: string;
          slug?: string;
          title_ar?: string;
          title_en?: string;
        };
        Relationships: [
          {
            foreignKeyName: "page_versions_slug_fkey";
            columns: ["slug"];
            isOneToOne: false;
            referencedRelation: "pages";
            referencedColumns: ["slug"];
          },
        ];
      };
      pages: {
        Row: {
          body_ar: string;
          body_en: string;
          slug: string;
          title_ar: string;
          title_en: string;
          updated_at: string;
          updated_by: string | null;
          updated_by_name: string;
        };
        Insert: {
          body_ar?: string;
          body_en?: string;
          slug: string;
          title_ar?: string;
          title_en?: string;
          updated_at?: string;
          updated_by?: string | null;
          updated_by_name?: string;
        };
        Update: {
          body_ar?: string;
          body_en?: string;
          slug?: string;
          title_ar?: string;
          title_en?: string;
          updated_at?: string;
          updated_by?: string | null;
          updated_by_name?: string;
        };
        Relationships: [];
      };
      parent_links: {
        Row: {
          parent_id: string;
          student_id: string;
        };
        Insert: {
          parent_id: string;
          student_id: string;
        };
        Update: {
          parent_id?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "parent_links_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "parent_links_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      periods: {
        Row: {
          end_time: string;
          id: string;
          name_ar: string;
          name_en: string;
          sort: number;
          start_time: string;
        };
        Insert: {
          end_time: string;
          id?: string;
          name_ar?: string;
          name_en?: string;
          sort?: number;
          start_time: string;
        };
        Update: {
          end_time?: string;
          id?: string;
          name_ar?: string;
          name_en?: string;
          sort?: number;
          start_time?: string;
        };
        Relationships: [];
      };
      posts: {
        Row: {
          author_id: string | null;
          body_ar: string;
          body_en: string;
          class_id: string | null;
          created_at: string;
          grade_id: string | null;
          id: string;
          kind: string;
          pinned: boolean;
          published_at: string;
          subject_id: string | null;
          title_ar: string;
          title_en: string;
        };
        Insert: {
          author_id?: string | null;
          body_ar?: string;
          body_en?: string;
          class_id?: string | null;
          created_at?: string;
          grade_id?: string | null;
          id?: string;
          kind?: string;
          pinned?: boolean;
          published_at?: string;
          subject_id?: string | null;
          title_ar?: string;
          title_en?: string;
        };
        Update: {
          author_id?: string | null;
          body_ar?: string;
          body_en?: string;
          class_id?: string | null;
          created_at?: string;
          grade_id?: string | null;
          id?: string;
          kind?: string;
          pinned?: boolean;
          published_at?: string;
          subject_id?: string | null;
          title_ar?: string;
          title_en?: string;
        };
        Relationships: [
          {
            foreignKeyName: "posts_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "posts_grade_id_fkey";
            columns: ["grade_id"];
            isOneToOne: false;
            referencedRelation: "grades";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "posts_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          class_id: string | null;
          created_at: string;
          first_name: string;
          grade_id: string | null;
          id: string;
          last_name: string;
          muted_until: string | null;
          photo_consent: boolean;
          requested_role: Database["public"]["Enums"]["app_role"];
          staff_id: string | null;
          status: Database["public"]["Enums"]["account_status"];
        };
        Insert: {
          class_id?: string | null;
          created_at?: string;
          first_name?: string;
          grade_id?: string | null;
          id: string;
          last_name?: string;
          muted_until?: string | null;
          photo_consent?: boolean;
          requested_role?: Database["public"]["Enums"]["app_role"];
          staff_id?: string | null;
          status?: Database["public"]["Enums"]["account_status"];
        };
        Update: {
          class_id?: string | null;
          created_at?: string;
          first_name?: string;
          grade_id?: string | null;
          id?: string;
          last_name?: string;
          muted_until?: string | null;
          photo_consent?: boolean;
          requested_role?: Database["public"]["Enums"]["app_role"];
          staff_id?: string | null;
          status?: Database["public"]["Enums"]["account_status"];
        };
        Relationships: [
          {
            foreignKeyName: "profiles_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profiles_grade_id_fkey";
            columns: ["grade_id"];
            isOneToOne: false;
            referencedRelation: "grades";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profiles_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
        ];
      };
      resources: {
        Row: {
          class_id: string;
          created_at: string;
          created_by: string | null;
          file_name: string;
          file_path: string;
          id: string;
          mime: string;
          size_bytes: number;
          subject_id: string | null;
          title_ar: string;
          title_en: string;
        };
        Insert: {
          class_id: string;
          created_at?: string;
          created_by?: string | null;
          file_name?: string;
          file_path?: string;
          id?: string;
          mime?: string;
          size_bytes?: number;
          subject_id?: string | null;
          title_ar?: string;
          title_en?: string;
        };
        Update: {
          class_id?: string;
          created_at?: string;
          created_by?: string | null;
          file_name?: string;
          file_path?: string;
          id?: string;
          mime?: string;
          size_bytes?: number;
          subject_id?: string | null;
          title_ar?: string;
          title_en?: string;
        };
        Relationships: [
          {
            foreignKeyName: "resources_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "resources_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id"];
          },
        ];
      };
      results: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          max_score: number;
          notes: string;
          score: number | null;
          student_id: string;
          subject_id: string;
          term_ar: string;
          term_en: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          max_score?: number;
          notes?: string;
          score?: number | null;
          student_id: string;
          subject_id: string;
          term_ar?: string;
          term_en?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          max_score?: number;
          notes?: string;
          score?: number | null;
          student_id?: string;
          subject_id?: string;
          term_ar?: string;
          term_en?: string;
        };
        Relationships: [
          {
            foreignKeyName: "results_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "results_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id"];
          },
        ];
      };
      site_settings: {
        Row: {
          key: string;
          updated_at: string;
          value: Json;
        };
        Insert: {
          key: string;
          updated_at?: string;
          value?: Json;
        };
        Update: {
          key?: string;
          updated_at?: string;
          value?: Json;
        };
        Relationships: [];
      };
      site_versions: {
        Row: {
          created_at: string;
          created_by: string | null;
          created_by_name: string;
          entity: string;
          entity_key: string;
          id: string;
          value: Json | null;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          created_by_name?: string;
          entity: string;
          entity_key: string;
          id?: string;
          value?: Json | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          created_by_name?: string;
          entity?: string;
          entity_key?: string;
          id?: string;
          value?: Json | null;
        };
        Relationships: [];
      };
      staff: {
        Row: {
          bio_ar: string;
          bio_en: string;
          created_at: string;
          email: string;
          id: string;
          in_directory: boolean;
          name_ar: string;
          name_en: string;
          photo_url: string | null;
          sort: number;
          title_ar: string;
          title_en: string;
          user_id: string | null;
        };
        Insert: {
          bio_ar?: string;
          bio_en?: string;
          created_at?: string;
          email?: string;
          id?: string;
          in_directory?: boolean;
          name_ar?: string;
          name_en?: string;
          photo_url?: string | null;
          sort?: number;
          title_ar?: string;
          title_en?: string;
          user_id?: string | null;
        };
        Update: {
          bio_ar?: string;
          bio_en?: string;
          created_at?: string;
          email?: string;
          id?: string;
          in_directory?: boolean;
          name_ar?: string;
          name_en?: string;
          photo_url?: string | null;
          sort?: number;
          title_ar?: string;
          title_en?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      subjects: {
        Row: {
          alt_ar: string;
          alt_en: string;
          approved: boolean;
          class_id: string;
          created_at: string;
          description_ar: string;
          description_en: string;
          icon: string;
          id: string;
          image_url: string | null;
          name_ar: string;
          name_en: string;
          room: string;
          sort: number;
          teacher_name_ar: string;
          teacher_name_en: string;
          teacher_staff_id: string | null;
          weekly_hours: number | null;
        };
        Insert: {
          alt_ar?: string;
          alt_en?: string;
          approved?: boolean;
          class_id: string;
          created_at?: string;
          description_ar?: string;
          description_en?: string;
          icon?: string;
          id?: string;
          image_url?: string | null;
          name_ar?: string;
          name_en?: string;
          room?: string;
          sort?: number;
          teacher_name_ar?: string;
          teacher_name_en?: string;
          teacher_staff_id?: string | null;
          weekly_hours?: number | null;
        };
        Update: {
          alt_ar?: string;
          alt_en?: string;
          approved?: boolean;
          class_id?: string;
          created_at?: string;
          description_ar?: string;
          description_en?: string;
          icon?: string;
          id?: string;
          image_url?: string | null;
          name_ar?: string;
          name_en?: string;
          room?: string;
          sort?: number;
          teacher_name_ar?: string;
          teacher_name_en?: string;
          teacher_staff_id?: string | null;
          weekly_hours?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "subjects_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subjects_teacher_staff_id_fkey";
            columns: ["teacher_staff_id"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
        ];
      };
      super_admin_attempts: {
        Row: {
          action: string;
          created_at: string;
          id: string;
          ip: string;
          success: boolean;
        };
        Insert: {
          action?: string;
          created_at?: string;
          id?: string;
          ip?: string;
          success?: boolean;
        };
        Update: {
          action?: string;
          created_at?: string;
          id?: string;
          ip?: string;
          success?: boolean;
        };
        Relationships: [];
      };
      timetable_entries: {
        Row: {
          class_id: string;
          day: number;
          id: string;
          period_id: string;
          room: string;
          subject_id: string | null;
        };
        Insert: {
          class_id: string;
          day: number;
          id?: string;
          period_id: string;
          room?: string;
          subject_id?: string | null;
        };
        Update: {
          class_id?: string;
          day?: number;
          id?: string;
          period_id?: string;
          room?: string;
          subject_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "timetable_entries_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "timetable_entries_period_id_fkey";
            columns: ["period_id"];
            isOneToOne: false;
            referencedRelation: "periods";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "timetable_entries_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          id?: string;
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
      auth_is_recent: { Args: never; Returns: boolean };
      can_edit_class: { Args: { _class_id: string }; Returns: boolean };
      can_edit_class_path: { Args: { _name: string }; Returns: boolean };
      can_edit_site: { Args: never; Returns: boolean };
      can_edit_subject: { Args: { _subject_id: string }; Returns: boolean };
      can_manage_user: { Args: { p_user: string }; Returns: boolean };
      can_moderate_category: { Args: { _cat: string }; Returns: boolean };
      can_moderate_thread: { Args: { _thread: string }; Returns: boolean };
      can_post: { Args: never; Returns: boolean };
      can_read_class: { Args: { _class_id: string }; Returns: boolean };
      can_read_class_path: { Args: { _name: string }; Returns: boolean };
      can_upload_class_file: { Args: { _path: string }; Returns: boolean };
      can_upload_media: { Args: { _path: string }; Returns: boolean };
      contains_blocked: { Args: { t: string }; Returns: boolean };
      create_invite_code: {
        Args: { p_days?: number; p_label: string };
        Returns: string;
      };
      forum_create_thread: {
        Args: { p_body: string; p_category: string; p_title: string };
        Returns: string;
      };
      get_user_id_by_email: { Args: { p_email: string }; Returns: string };
      has_contact_info: { Args: { t: string }; Returns: boolean };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_admin: { Args: never; Returns: boolean };
      is_approved: { Args: never; Returns: boolean };
      is_developer: { Args: never; Returns: boolean };
      is_my_staff: { Args: { _staff_id: string }; Returns: boolean };
      is_parent_of: { Args: { _student: string }; Returns: boolean };
      is_staff: { Args: never; Returns: boolean };
      is_teacher: { Args: never; Returns: boolean };
      is_vp: { Args: never; Returns: boolean };
      my_tier: { Args: never; Returns: number };
      normalize_text: { Args: { t: string }; Returns: string };
      safe_uuid: { Args: { _t: string }; Returns: string };
      set_user_tier: {
        Args: { p_tier: number; p_user: string };
        Returns: undefined;
      };
      site_apply_edits: { Args: { p_changes: Json }; Returns: number };
      site_restore_version: { Args: { p_id: string }; Returns: number };
      subject_class_unchanged: {
        Args: { _class_id: string; _subject_id: string };
        Returns: boolean;
      };
      teaches_grade: { Args: { _grade_id: string }; Returns: boolean };
      tier_of: { Args: { _uid: string }; Returns: number };
    };
    Enums: {
      account_status: "pending" | "approved" | "banned";
      app_role:
        | "admin"
        | "teacher"
        | "student"
        | "parent"
        | "developer"
        | "principal"
        | "vice_principal"
        | "deputy"
        | "counselor"
        | "homeroom_teacher"
        | "admin_staff";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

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
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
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
      account_status: ["pending", "approved", "banned"],
      app_role: [
        "admin",
        "teacher",
        "student",
        "parent",
        "developer",
        "principal",
        "vice_principal",
        "deputy",
        "counselor",
        "homeroom_teacher",
        "admin_staff",
      ],
    },
  },
} as const;
