export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '14.15';
  };
  public: {
    Tables: {
      board_ops: {
        Row: {
          actor_id: string;
          created_at: string;
          kind: string;
          payload: Json;
          room_id: string;
          seq: number;
        };
        Insert: {
          actor_id: string;
          created_at?: string;
          kind: string;
          payload: Json;
          room_id: string;
          seq: number;
        };
        Update: {
          actor_id?: string;
          created_at?: string;
          kind?: string;
          payload?: Json;
          room_id?: string;
          seq?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'board_ops_room_id_fkey';
            columns: ['room_id'];
            isOneToOne: false;
            referencedRelation: 'rooms';
            referencedColumns: ['id'];
          },
        ];
      };
      consult_requests: {
        Row: {
          available_time: string;
          created_at: string;
          id: string;
          lesson: string;
          name: string;
          phone: string;
          rank: string;
          wish: string;
        };
        Insert: {
          available_time?: string;
          created_at?: string;
          id?: string;
          lesson?: string;
          name: string;
          phone: string;
          rank?: string;
          wish?: string;
        };
        Update: {
          available_time?: string;
          created_at?: string;
          id?: string;
          lesson?: string;
          name?: string;
          phone?: string;
          rank?: string;
          wish?: string;
        };
        Relationships: [];
      };
      lesson_requests: {
        Row: {
          created_at: string;
          detail: string;
          id: string;
          kind: string;
          lesson: string;
          name: string;
          phone: string;
        };
        Insert: {
          created_at?: string;
          detail?: string;
          id?: string;
          kind: string;
          lesson: string;
          name: string;
          phone: string;
        };
        Update: {
          created_at?: string;
          detail?: string;
          id?: string;
          kind?: string;
          lesson?: string;
          name?: string;
          phone?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          id: string;
          is_guest: boolean;
          nickname: string;
          updated_at: string;
        };
        Insert: {
          avatar_url?: string | null;
          id: string;
          is_guest?: boolean;
          nickname?: string;
          updated_at?: string;
        };
        Update: {
          avatar_url?: string | null;
          id?: string;
          is_guest?: boolean;
          nickname?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      report_drafts: {
        Row: {
          content: Json;
          player_black: string;
          player_white: string;
          report_id: string;
          result: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          content: Json;
          player_black: string;
          player_white: string;
          report_id: string;
          result: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          content?: Json;
          player_black?: string;
          player_white?: string;
          report_id?: string;
          result?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'report_drafts_report_id_fkey';
            columns: ['report_id'];
            isOneToOne: true;
            referencedRelation: 'reports';
            referencedColumns: ['id'];
          },
        ];
      };
      reports: {
        Row: {
          content: Json;
          created_at: string;
          id: string;
          is_published: boolean;
          player_black: string;
          player_white: string;
          result: string;
          sgf: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          content?: Json;
          created_at?: string;
          id?: string;
          is_published?: boolean;
          player_black?: string;
          player_white?: string;
          result?: string;
          sgf: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          content?: Json;
          created_at?: string;
          id?: string;
          is_published?: boolean;
          player_black?: string;
          player_white?: string;
          result?: string;
          sgf?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      room_invites: {
        Row: {
          created_at: string;
          created_by: string;
          room_id: string;
          token: string;
        };
        Insert: {
          created_at?: string;
          created_by: string;
          room_id: string;
          token?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          room_id?: string;
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'room_invites_room_id_fkey';
            columns: ['room_id'];
            isOneToOne: false;
            referencedRelation: 'rooms';
            referencedColumns: ['id'];
          },
        ];
      };
      room_join_requests: {
        Row: {
          created_at: string;
          id: string;
          resolved_at: string | null;
          room_id: string;
          status: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          resolved_at?: string | null;
          room_id: string;
          status?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          resolved_at?: string | null;
          room_id?: string;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'room_join_requests_room_id_fkey';
            columns: ['room_id'];
            isOneToOne: false;
            referencedRelation: 'rooms';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'room_join_requests_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      room_members: {
        Row: {
          color: string;
          joined_at: string;
          role: string;
          room_id: string;
          user_id: string;
        };
        Insert: {
          color: string;
          joined_at?: string;
          role?: string;
          room_id: string;
          user_id: string;
        };
        Update: {
          color?: string;
          joined_at?: string;
          role?: string;
          room_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'room_members_room_id_fkey';
            columns: ['room_id'];
            isOneToOne: false;
            referencedRelation: 'rooms';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'room_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      room_snapshots: {
        Row: {
          board: Json;
          created_at: string;
          room_id: string;
          seq: number;
        };
        Insert: {
          board: Json;
          created_at?: string;
          room_id: string;
          seq: number;
        };
        Update: {
          board?: Json;
          created_at?: string;
          room_id?: string;
          seq?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'room_snapshots_room_id_fkey';
            columns: ['room_id'];
            isOneToOne: false;
            referencedRelation: 'rooms';
            referencedColumns: ['id'];
          },
        ];
      };
      room_upload_requests: {
        Row: {
          created_at: string;
          file_name: string;
          id: string;
          requester_id: string;
          resolved_at: string | null;
          room_id: string;
          sgf_content: string;
          status: string;
        };
        Insert: {
          created_at?: string;
          file_name: string;
          id?: string;
          requester_id: string;
          resolved_at?: string | null;
          room_id: string;
          sgf_content: string;
          status?: string;
        };
        Update: {
          created_at?: string;
          file_name?: string;
          id?: string;
          requester_id?: string;
          resolved_at?: string | null;
          room_id?: string;
          sgf_content?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'room_upload_requests_requester_id_fkey';
            columns: ['requester_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'room_upload_requests_room_id_fkey';
            columns: ['room_id'];
            isOneToOne: false;
            referencedRelation: 'rooms';
            referencedColumns: ['id'];
          },
        ];
      };
      rooms: {
        Row: {
          board_size: number;
          created_at: string;
          edit_mode: boolean;
          id: string;
          locked: boolean;
          owner_id: string;
          sgf_meta: Json | null;
          title: string;
          variation_session_id: string | null;
          variation_started_by: string | null;
          variation_view_index: number;
          view_index: number;
        };
        Insert: {
          board_size?: number;
          created_at?: string;
          edit_mode?: boolean;
          id?: string;
          locked?: boolean;
          owner_id: string;
          sgf_meta?: Json | null;
          title?: string;
          variation_session_id?: string | null;
          variation_started_by?: string | null;
          variation_view_index?: number;
          view_index?: number;
        };
        Update: {
          board_size?: number;
          created_at?: string;
          edit_mode?: boolean;
          id?: string;
          locked?: boolean;
          owner_id?: string;
          sgf_meta?: Json | null;
          title?: string;
          variation_session_id?: string | null;
          variation_started_by?: string | null;
          variation_view_index?: number;
          view_index?: number;
        };
        Relationships: [];
      };
      user_board_preferences: {
        Row: {
          main_sequence_numbers: boolean;
          updated_at: string;
          user_id: string;
          variation_actor_colors: boolean;
          variation_sequence_numbers: boolean;
        };
        Insert: {
          main_sequence_numbers?: boolean;
          updated_at?: string;
          user_id: string;
          variation_actor_colors?: boolean;
          variation_sequence_numbers?: boolean;
        };
        Update: {
          main_sequence_numbers?: boolean;
          updated_at?: string;
          user_id?: string;
          variation_actor_colors?: boolean;
          variation_sequence_numbers?: boolean;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          created_at: string;
          role: Database['public']['Enums']['app_role'];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          role: Database['public']['Enums']['app_role'];
          user_id: string;
        };
        Update: {
          created_at?: string;
          role?: Database['public']['Enums']['app_role'];
          user_id?: string;
        };
        Relationships: [];
      };
      variation_ops: {
        Row: {
          actor_id: string;
          created_at: string;
          kind: string;
          payload: Json;
          room_id: string;
          seq: number;
          session_id: string;
        };
        Insert: {
          actor_id: string;
          created_at?: string;
          kind: string;
          payload: Json;
          room_id: string;
          seq: number;
          session_id: string;
        };
        Update: {
          actor_id?: string;
          created_at?: string;
          kind?: string;
          payload?: Json;
          room_id?: string;
          seq?: number;
          session_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'variation_ops_room_id_fkey';
            columns: ['room_id'];
            isOneToOne: false;
            referencedRelation: 'rooms';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      admin_delete_room: { Args: { p_room_id: string }; Returns: boolean };
      admin_list_rooms: {
        Args: never;
        Returns: {
          board_size: number;
          created_at: string;
          id: string;
          is_member: boolean;
          last_active_at: string;
          member_count: number;
          owner_nickname: string;
        }[];
      };
      create_room: {
        Args: { p_board_size?: number; p_title?: string };
        Returns: string;
      };
      approve_join_request: { Args: { p_request_id: string }; Returns: boolean };
      enter_variation: { Args: { p_room_id: string }; Returns: string };
      exit_variation: { Args: { p_room_id: string }; Returns: undefined };
      is_expired_room_member: { Args: { p_room_id: string }; Returns: boolean };
      join_room_by_invite: { Args: { p_token: string }; Returns: Json };
      leave_room: {
        Args: { p_new_owner?: string; p_room_id: string };
        Returns: string;
      };
      reject_join_request: { Args: { p_request_id: string }; Returns: boolean };
      report_save_failure: { Args: { p_kind: string; p_code: string }; Returns: undefined };
      request_report_launch_alert: {
        Args: { p_phone: string; p_plan_id: string; p_reports: number; p_sgf: string; p_is_internal?: boolean };
        Returns: undefined;
      };
      request_room_rejoin: { Args: { p_room_id: string }; Returns: Json };
      load_sgf_game: {
        Args: {
          p_meta: Json;
          p_ops: Json;
          p_request_id: string;
          p_room_id: string;
        };
        Returns: Json;
      };
      play_variation_move: {
        Args: {
          p_expected_index: number;
          p_kind: string;
          p_payload: Json;
          p_room_id: string;
          p_session_id: string;
        };
        Returns: Json;
      };
      play_main_move: {
        Args: {
          p_expected_index: number;
          p_kind: string;
          p_payload: Json;
          p_room_id: string;
        };
        Returns: Json;
      };
      publish_report: {
        Args: { p_draft_updated_at?: string; p_report_id: string };
        Returns: boolean;
      };
      record_room_snapshot: {
        Args: { p_board: Json; p_room_id: string; p_seq: number };
        Returns: undefined;
      };
      room_topic: { Args: { p_room_id: string }; Returns: string };
      touch_room: { Args: { p_room_id: string }; Returns: boolean };
      transfer_room_ownership: {
        Args: { p_new_owner: string; p_room_id: string };
        Returns: boolean;
      };
    };
    Enums: {
      app_role: 'admin';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ['admin'],
    },
  },
} as const;
