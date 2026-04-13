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
      accounts: {
        Row: {
          id: string;
          company_id: string | null;
          name: string | null;
          email: string | null;
          provider: string | null;
          external_id: string | null;
          role: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          company_id?: string | null;
          name?: string | null;
          email?: string | null;
          provider?: string | null;
          external_id?: string | null;
          role?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string | null;
          name?: string | null;
          email?: string | null;
          provider?: string | null;
          external_id?: string | null;
          role?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      companies: {
        Row: {
          id: string;
          name: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          name: string;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          name?: string;
          created_at?: string | null;
        };
        Relationships: [];
      };
      company_members: {
        Row: {
          id: string;
          company_id: string;
          user_id: string | null;
          email: string;
          role: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          user_id?: string | null;
          email: string;
          role?: string;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string;
          user_id?: string | null;
          email?: string;
          role?: string;
          created_at?: string | null;
        };
        Relationships: [];
      };
      day_offs: {
        Row: {
          id: string;
          account_id: string;
          employee_id: string;
          date: string;
          status_id: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          account_id: string;
          employee_id: string;
          date: string;
          status_id?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          account_id?: string;
          employee_id?: string;
          date?: string;
          status_id?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      days_off: {
        Row: {
          id: string;
          company_id: string;
          employee_id: string;
          date: string;
          status_id: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          employee_id: string;
          date: string;
          status_id?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string;
          employee_id?: string;
          date?: string;
          status_id?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      employee_order: {
        Row: {
          id: string;
          account_id: string;
          employee_id: string;
          sort_index: number;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          account_id: string;
          employee_id: string;
          sort_index: number;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          account_id?: string;
          employee_id?: string;
          sort_index?: number;
          created_at?: string | null;
        };
        Relationships: [];
      };
      employee_tags: {
        Row: {
          id: string;
          company_id: string | null;
          employee_id: string;
          tag_id: string;
          tag_type_id: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          company_id?: string | null;
          employee_id: string;
          tag_id: string;
          tag_type_id: string;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string | null;
          employee_id?: string;
          tag_id?: string;
          tag_type_id?: string;
          created_at?: string | null;
        };
        Relationships: [];
      };
      employees: {
        Row: {
          id: string;
          account_id: string | null;
          company_id: string | null;
          name: string;
          birthday: string | null;
          first_day: string | null;
          created_at: string | null;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          account_id?: string | null;
          company_id?: string | null;
          name: string;
          birthday?: string | null;
          first_day?: string | null;
          created_at?: string | null;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          account_id?: string | null;
          company_id?: string | null;
          name?: string;
          birthday?: string | null;
          first_day?: string | null;
          created_at?: string | null;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      statuses: {
        Row: {
          id: string;
          account_id: string | null;
          company_id: string | null;
          name: string;
          color: string;
          emoji: string | null;
          is_builtin: boolean | null;
          created_at: string | null;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          account_id?: string | null;
          company_id?: string | null;
          name: string;
          color: string;
          emoji?: string | null;
          is_builtin?: boolean | null;
          created_at?: string | null;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          account_id?: string | null;
          company_id?: string | null;
          name?: string;
          color?: string;
          emoji?: string | null;
          is_builtin?: boolean | null;
          created_at?: string | null;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      tag_types: {
        Row: {
          id: string;
          company_id: string | null;
          name: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          company_id?: string | null;
          name: string;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string | null;
          name?: string;
          created_at?: string | null;
        };
        Relationships: [];
      };
      tags: {
        Row: {
          id: string;
          company_id: string | null;
          tag_type_id: string;
          name: string;
          color: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          company_id?: string | null;
          tag_type_id: string;
          name: string;
          color: string;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string | null;
          tag_type_id?: string;
          name?: string;
          color?: string;
          created_at?: string | null;
        };
        Relationships: [];
      };
      channel_bindings: {
        Row: {
          id: string;
          company_id: string;
          provider: "webchat" | "telegram" | "slack" | "teams";
          external_channel_id: string;
          binding_scope: string;
          status: "active" | "paused" | "disabled";
          metadata: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          provider: "webchat" | "telegram" | "slack" | "teams";
          external_channel_id: string;
          binding_scope?: string;
          status?: "active" | "paused" | "disabled";
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          provider?: "webchat" | "telegram" | "slack" | "teams";
          external_channel_id?: string;
          binding_scope?: string;
          status?: "active" | "paused" | "disabled";
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      bot_profiles: {
        Row: {
          id: string;
          company_id: string;
          channel_binding_id: string;
          mode: "bot" | "assistant" | "hybrid";
          assistant_handle: string;
          bot_enabled: boolean;
          assistant_enabled: boolean;
          settings: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          channel_binding_id: string;
          mode?: "bot" | "assistant" | "hybrid";
          assistant_handle?: string;
          bot_enabled?: boolean;
          assistant_enabled?: boolean;
          settings?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          channel_binding_id?: string;
          mode?: "bot" | "assistant" | "hybrid";
          assistant_handle?: string;
          bot_enabled?: boolean;
          assistant_enabled?: boolean;
          settings?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      bot_schedules: {
        Row: {
          id: string;
          company_id: string;
          channel_binding_id: string;
          profile_id: string | null;
          name: string;
          cron_expr: string;
          timezone: string;
          next_run_at: string | null;
          is_active: boolean;
          payload: Json;
          last_run_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          channel_binding_id: string;
          profile_id?: string | null;
          name: string;
          cron_expr: string;
          timezone?: string;
          next_run_at?: string | null;
          is_active?: boolean;
          payload?: Json;
          last_run_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          channel_binding_id?: string;
          profile_id?: string | null;
          name?: string;
          cron_expr?: string;
          timezone?: string;
          next_run_at?: string | null;
          is_active?: boolean;
          payload?: Json;
          last_run_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      conversations: {
        Row: {
          id: string;
          company_id: string;
          channel_binding_id: string;
          external_thread_id: string;
          topic: string | null;
          metadata: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          channel_binding_id: string;
          external_thread_id: string;
          topic?: string | null;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          channel_binding_id?: string;
          external_thread_id?: string;
          topic?: string | null;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          id: string;
          company_id: string;
          conversation_id: string;
          channel_binding_id: string;
          direction: "inbound" | "outbound" | "system";
          external_message_id: string | null;
          actor_id: string | null;
          actor_name: string | null;
          body: string;
          raw_payload: Json;
          correlation_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          conversation_id: string;
          channel_binding_id: string;
          direction: "inbound" | "outbound" | "system";
          external_message_id?: string | null;
          actor_id?: string | null;
          actor_name?: string | null;
          body: string;
          raw_payload?: Json;
          correlation_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          conversation_id?: string;
          channel_binding_id?: string;
          direction?: "inbound" | "outbound" | "system";
          external_message_id?: string | null;
          actor_id?: string | null;
          actor_name?: string | null;
          body?: string;
          raw_payload?: Json;
          correlation_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      integration_secrets: {
        Row: {
          id: string;
          company_id: string;
          provider: "telegram" | "slack";
          channel_binding_id: string;
          secret_kind: "bot_token";
          ciphertext: string;
          iv: string;
          auth_tag: string;
          key_version: number;
          rotated_at: string;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          provider: "telegram" | "slack";
          channel_binding_id: string;
          secret_kind?: "bot_token";
          ciphertext: string;
          iv: string;
          auth_tag: string;
          key_version?: number;
          rotated_at?: string;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          provider?: "telegram" | "slack";
          channel_binding_id?: string;
          secret_kind?: "bot_token";
          ciphertext?: string;
          iv?: string;
          auth_tag?: string;
          key_version?: number;
          rotated_at?: string;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      api_clients: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          scopes: string[];
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          scopes?: string[];
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          name?: string;
          scopes?: string[];
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      api_tokens: {
        Row: {
          id: string;
          company_id: string;
          api_client_id: string;
          label: string;
          token_hash: string;
          token_prefix: string;
          scopes: string[];
          created_by: string;
          last_used_at: string | null;
          revoked_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          api_client_id: string;
          label: string;
          token_hash: string;
          token_prefix: string;
          scopes?: string[];
          created_by: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          api_client_id?: string;
          label?: string;
          token_hash?: string;
          token_prefix?: string;
          scopes?: string[];
          created_by?: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      oauth_states: {
        Row: {
          id: string;
          provider: "slack";
          company_id: string;
          actor_id: string;
          state: string;
          nonce: string;
          status: "pending" | "used" | "expired";
          expires_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          provider?: "slack";
          company_id: string;
          actor_id: string;
          state: string;
          nonce: string;
          status?: "pending" | "used" | "expired";
          expires_at: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          provider?: "slack";
          company_id?: string;
          actor_id?: string;
          state?: string;
          nonce?: string;
          status?: "pending" | "used" | "expired";
          expires_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
