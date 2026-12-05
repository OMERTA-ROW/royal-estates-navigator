export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      autopilot_activity_log: {
        Row: {
          county_key: string
          created_at: string
          details: NonNullable<Json>
          event_type: string
          id: string
          summary: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          county_key?: string
          created_at?: string
          details?: NonNullable<Json>
          event_type: string
          id?: string
          summary: string
          user_id: string
        }
        Update: {
          county_key?: string
          created_at?: string
          details?: NonNullable<Json>
          event_type?: string
          id?: string
          summary?: string
          user_id?: string
        }
        Relationships: []
      }
      autopilot_review_queue: {
        Row: {
          attachment_name: string | null
          county_key: string
          created_at: string
          extracted_address: string | null
          extracted_parcel_id: string | null
          gmail_message_id: string | null
          id: string
          raw_snippet: string | null
          reason: string
          request_id: string | null
          sender_email: string | null
          status: string
          subject: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          county_key: string
          created_at?: string
          extracted_address?: string | null
          extracted_parcel_id?: string | null
          gmail_message_id?: string | null
          id?: string
          raw_snippet?: string | null
          reason: string
          request_id?: string | null
          sender_email?: string | null
          status?: string
          subject?: string | null
          user_id: string
        }
        Update: {
          attachment_name?: string | null
          county_key?: string
          created_at?: string
          extracted_address?: string | null
          extracted_parcel_id?: string | null
          gmail_message_id?: string | null
          id?: string
          raw_snippet?: string | null
          reason?: string
          request_id?: string | null
          sender_email?: string | null
          status?: string
          subject?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "autopilot_review_queue_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "records_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          metadata: NonNullable<Json>
          role: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          role: string
          session_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          role?: string
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_sessions: {
        Row: {
          created_at: string
          id: string
          model_id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          model_id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          model_id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      county_autopilot_schedules: {
        Row: {
          cadence: string
          county_key: string
          county_label: string
          created_at: string
          enabled: boolean
          id: string
          last_requested_at: string | null
          next_request_due_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cadence?: string
          county_key: string
          county_label: string
          created_at?: string
          enabled?: boolean
          id?: string
          last_requested_at?: string | null
          next_request_due_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          cadence?: string
          county_key?: string
          county_label?: string
          created_at?: string
          enabled?: boolean
          id?: string
          last_requested_at?: string | null
          next_request_due_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      county_registry: {
        Row: {
          active: boolean
          county_key: string
          created_at: string
          label: string
          state: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          county_key: string
          created_at?: string
          label: string
          state: string
        }
        Update: {
          active?: boolean
          county_key?: string
          created_at?: string
          label?: string
          state?: string
        }
        Relationships: []
      }
      county_settings_audit: {
        Row: {
          action: string
          actor: string | null
          county_key: string
          created_at: string
          id: string
          new_value: Json | null
          old_value: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          county_key: string
          created_at?: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          user_id: string
        }
        Update: {
          action?: string
          actor?: string | null
          county_key?: string
          created_at?: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          user_id?: string
        }
        Relationships: []
      }
      county_sync_runs: {
        Row: {
          completed_at: string | null
          error_message: string | null
          id: string
          imported_count: number
          sources_summary: NonNullable<Json>
          started_at: string
          status: string
          trigger_type: string
          updated_count: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          error_message?: string | null
          id?: string
          imported_count?: number
          sources_summary?: NonNullable<Json>
          started_at?: string
          status?: string
          trigger_type?: string
          updated_count?: number
          user_id: string
        }
        Update: {
          completed_at?: string | null
          error_message?: string | null
          id?: string
          imported_count?: number
          sources_summary?: NonNullable<Json>
          started_at?: string
          status?: string
          trigger_type?: string
          updated_count?: number
          user_id?: string
        }
        Relationships: []
      }
      due_diligence_items: {
        Row: {
          category: string
          created_at: string
          id: string
          label: string
          notes: string | null
          property_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          id?: string
          label: string
          notes?: string | null
          property_id: string
          status?: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          label?: string
          notes?: string | null
          property_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "due_diligence_items_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      import_batches: {
        Row: {
          county_key: string
          environment: string
          finished_at: string | null
          id: string
          idempotency_key: string
          payload_hash: string
          source_key: string
          started_at: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          county_key: string
          environment?: string
          finished_at?: string | null
          id?: string
          idempotency_key: string
          payload_hash: string
          source_key: string
          started_at?: string
          status?: string
          user_id: string
        }
        Update: {
          county_key?: string
          environment?: string
          finished_at?: string | null
          id?: string
          idempotency_key?: string
          payload_hash?: string
          source_key?: string
          started_at?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "import_batches_county_key_fkey"
            columns: ["county_key"]
            isOneToOne: false
            referencedRelation: "county_registry"
            referencedColumns: ["county_key"]
          },
        ]
      }
      import_parcel_review: {
        Row: {
          batch_id: string | null
          county_key: string
          created_at: string
          id: string
          normalized_parcel_id: string
          raw: NonNullable<Json>
          reason: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          county_key: string
          created_at?: string
          id?: string
          normalized_parcel_id: string
          raw?: NonNullable<Json>
          reason: string
          status?: string
          user_id: string
        }
        Update: {
          batch_id?: string | null
          county_key?: string
          created_at?: string
          id?: string
          normalized_parcel_id?: string
          raw?: NonNullable<Json>
          reason?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "import_parcel_review_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_parcel_review_county_key_fkey"
            columns: ["county_key"]
            isOneToOne: false
            referencedRelation: "county_registry"
            referencedColumns: ["county_key"]
          },
        ]
      }
      owner_county_settings: {
        Row: {
          county_key: string
          coverage_status: string
          discovery_enabled: boolean
          enabled: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          county_key: string
          coverage_status?: string
          discovery_enabled?: boolean
          enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          county_key?: string
          coverage_status?: string
          discovery_enabled?: boolean
          enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "owner_county_settings_county_key_fkey"
            columns: ["county_key"]
            isOneToOne: false
            referencedRelation: "county_registry"
            referencedColumns: ["county_key"]
          },
        ]
      }
      parcel_source_observations: {
        Row: {
          batch_id: string
          county_key: string
          created_at: string
          id: string
          normalized_parcel_id: string
          observation_hash: string
          property_id: string | null
          raw: NonNullable<Json>
          retrieved_at: string
          source_url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          county_key: string
          created_at?: string
          id?: string
          normalized_parcel_id: string
          observation_hash: string
          property_id?: string | null
          raw?: NonNullable<Json>
          retrieved_at: string
          source_url: string
          user_id: string
        }
        Update: {
          batch_id?: string
          county_key?: string
          created_at?: string
          id?: string
          normalized_parcel_id?: string
          observation_hash?: string
          property_id?: string | null
          raw?: NonNullable<Json>
          retrieved_at?: string
          source_url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "parcel_source_observations_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parcel_source_observations_county_key_fkey"
            columns: ["county_key"]
            isOneToOne: false
            referencedRelation: "county_registry"
            referencedColumns: ["county_key"]
          },
          {
            foreignKeyName: "parcel_source_observations_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      prime_county_evidence: {
        Row: {
          county: string
          direct_purchase_status: string
          expires_at: string | null
          id: string
          parcel_id: string
          property_id: string
          recorded_at: string
          road_access_source_url: string | null
          source_name: string
          source_url: string
          user_id: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          county: string
          direct_purchase_status: string
          expires_at?: string | null
          id?: string
          parcel_id: string
          property_id: string
          recorded_at?: string
          road_access_source_url?: string | null
          source_name: string
          source_url: string
          user_id: string
          verified_at: string
        }
        Update: {
          county?: string
          direct_purchase_status?: string
          expires_at?: string | null
          id?: string
          parcel_id?: string
          property_id?: string
          recorded_at?: string
          road_access_source_url?: string | null
          source_name?: string
          source_url?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "prime_county_evidence_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      prime_owner_criteria: {
        Row: {
          configured: boolean
          eligible_areas: string[]
          max_total_cost: number | null
          recheck_days: number
          require_road_access: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          configured?: boolean
          eligible_areas?: string[]
          max_total_cost?: number | null
          recheck_days?: number
          require_road_access?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          configured?: boolean
          eligible_areas?: string[]
          max_total_cost?: number | null
          recheck_days?: number
          require_road_access?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      properties: {
        Row: {
          acquisition_mode: string
          additional_tax_liens: number | null
          address: string
          asking_price: number | null
          assessed_value: number | null
          back_taxes: number | null
          city: string
          closing_costs: number | null
          county: string
          county_key: string | null
          created_at: string
          estimated_rehab: number | null
          geocoded_at: string | null
          id: string
          is_post_auction_leftover: boolean
          is_saved: boolean
          latitude: number | null
          longitude: number | null
          normalized_parcel_id: string
          notes: string | null
          other_liens_note: string | null
          parcel_id: string
          price_retrieved_at: string | null
          price_source: string | null
          price_source_url: string | null
          price_status: string
          property_type: string
          readiness_bucket: string
          redemption_deadline: string | null
          redemption_status: string
          redemption_status_source: string | null
          retrieved_at: string | null
          scheduled_for_auction: boolean
          source_name: string | null
          source_url: string | null
          state: string
          tax_sale_date: string | null
          tax_sale_date_status: string
          tax_sale_source_url: string | null
          title_instrument: string
          updated_at: string
          user_id: string
          verification_status: string
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          acquisition_mode?: string
          additional_tax_liens?: number | null
          address: string
          asking_price?: number | null
          assessed_value?: number | null
          back_taxes?: number | null
          city?: string
          closing_costs?: number | null
          county?: string
          county_key?: string | null
          created_at?: string
          estimated_rehab?: number | null
          geocoded_at?: string | null
          id?: string
          is_post_auction_leftover?: boolean
          is_saved?: boolean
          latitude?: number | null
          longitude?: number | null
          normalized_parcel_id: string
          notes?: string | null
          other_liens_note?: string | null
          parcel_id: string
          price_retrieved_at?: string | null
          price_source?: string | null
          price_source_url?: string | null
          price_status?: string
          property_type?: string
          readiness_bucket?: string
          redemption_deadline?: string | null
          redemption_status?: string
          redemption_status_source?: string | null
          retrieved_at?: string | null
          scheduled_for_auction?: boolean
          source_name?: string | null
          source_url?: string | null
          state?: string
          tax_sale_date?: string | null
          tax_sale_date_status?: string
          tax_sale_source_url?: string | null
          title_instrument?: string
          updated_at?: string
          user_id: string
          verification_status?: string
          zip?: string | null
        }
        Update: {
          acquisition_mode?: string
          additional_tax_liens?: number | null
          address?: string
          asking_price?: number | null
          assessed_value?: number | null
          back_taxes?: number | null
          city?: string
          closing_costs?: number | null
          county?: string
          county_key?: string | null
          created_at?: string
          estimated_rehab?: number | null
          geocoded_at?: string | null
          id?: string
          is_post_auction_leftover?: boolean
          is_saved?: boolean
          latitude?: number | null
          longitude?: number | null
          normalized_parcel_id?: string
          notes?: string | null
          other_liens_note?: string | null
          parcel_id?: string
          price_retrieved_at?: string | null
          price_source?: string | null
          price_source_url?: string | null
          price_status?: string
          property_type?: string
          readiness_bucket?: string
          redemption_deadline?: string | null
          redemption_status?: string
          redemption_status_source?: string | null
          retrieved_at?: string | null
          scheduled_for_auction?: boolean
          source_name?: string | null
          source_url?: string | null
          state?: string
          tax_sale_date?: string | null
          tax_sale_date_status?: string
          tax_sale_source_url?: string | null
          title_instrument?: string
          updated_at?: string
          user_id?: string
          verification_status?: string
          zip?: string | null
        }
        Relationships: []
      }
      property_documents: {
        Row: {
          created_at: string
          doc_type: string
          evaluation_summary: string | null
          extracted_address: string | null
          extracted_parcel_id: string | null
          file_name: string
          id: string
          property_id: string | null
          raw_text: string
          retrieved_at: string
          source_url: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          doc_type?: string
          evaluation_summary?: string | null
          extracted_address?: string | null
          extracted_parcel_id?: string | null
          file_name: string
          id?: string
          property_id?: string | null
          raw_text: string
          retrieved_at?: string
          source_url?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          doc_type?: string
          evaluation_summary?: string | null
          extracted_address?: string | null
          extracted_parcel_id?: string | null
          file_name?: string
          id?: string
          property_id?: string | null
          raw_text?: string
          retrieved_at?: string
          source_url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_documents_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_watchlist: {
        Row: {
          address: string
          asking_price: number | null
          back_taxes: number | null
          city: string
          county_key: string
          created_at: string
          id: string
          last_checked_at: string | null
          normalized_parcel_id: string
          notes: string | null
          parcel_id: string
          promoted_at: string | null
          promoted_property_id: string | null
          redemption_deadline: string | null
          source_name: string | null
          source_url: string | null
          state: string
          status: string
          tax_sale_date: string | null
          updated_at: string
          user_id: string
          watch_reason: string
        }
        ComputedFields: never
        Insert: {
          address: string
          asking_price?: number | null
          back_taxes?: number | null
          city?: string
          county_key: string
          created_at?: string
          id?: string
          last_checked_at?: string | null
          normalized_parcel_id: string
          notes?: string | null
          parcel_id: string
          promoted_at?: string | null
          promoted_property_id?: string | null
          redemption_deadline?: string | null
          source_name?: string | null
          source_url?: string | null
          state?: string
          status?: string
          tax_sale_date?: string | null
          updated_at?: string
          user_id: string
          watch_reason: string
        }
        Update: {
          address?: string
          asking_price?: number | null
          back_taxes?: number | null
          city?: string
          county_key?: string
          created_at?: string
          id?: string
          last_checked_at?: string | null
          normalized_parcel_id?: string
          notes?: string | null
          parcel_id?: string
          promoted_at?: string | null
          promoted_property_id?: string | null
          redemption_deadline?: string | null
          source_name?: string | null
          source_url?: string | null
          state?: string
          status?: string
          tax_sale_date?: string | null
          updated_at?: string
          user_id?: string
          watch_reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_watchlist_promoted_property_id_fkey"
            columns: ["promoted_property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      records_requests: {
        Row: {
          body: string
          county_key: string
          created_at: string
          gmail_message_id: string | null
          gmail_thread_id: string | null
          id: string
          last_error: string | null
          office_key: string
          office_name: string
          recipient_email: string
          replied_at: string | null
          reply_due_at: string | null
          sent_at: string | null
          status: string
          subject: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          county_key: string
          created_at?: string
          gmail_message_id?: string | null
          gmail_thread_id?: string | null
          id?: string
          last_error?: string | null
          office_key: string
          office_name: string
          recipient_email: string
          replied_at?: string | null
          reply_due_at?: string | null
          sent_at?: string | null
          status?: string
          subject: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          county_key?: string
          created_at?: string
          gmail_message_id?: string | null
          gmail_thread_id?: string | null
          id?: string
          last_error?: string | null
          office_key?: string
          office_name?: string
          recipient_email?: string
          replied_at?: string | null
          reply_due_at?: string | null
          sent_at?: string | null
          status?: string
          subject?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_parcel_import: { Args: { _batch: Json }; Returns: Json }
      record_staging_validation: {
        Args: { _batch_id: string; _county_key: string }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
