export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          metadata: Json
          role: string
          session_id: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          metadata?: Json
          role: string
          session_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          metadata?: Json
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
      county_offering_fees: {
        Row: {
          amount: number
          county_key: string
          description: string
          id: string
          offering_id: string
          source_fee_key: string
          source_url: string
          user_id: string
        }
        Insert: {
          amount: number
          county_key: string
          description: string
          id?: string
          offering_id: string
          source_fee_key: string
          source_url: string
          user_id: string
        }
        Update: {
          amount?: number
          county_key?: string
          description?: string
          id?: string
          offering_id?: string
          source_fee_key?: string
          source_url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "county_offering_fees_user_id_county_key_offering_id_fkey"
            columns: ["user_id", "county_key", "offering_id"]
            isOneToOne: false
            referencedRelation: "county_offerings"
            referencedColumns: ["user_id", "county_key", "id"]
          },
        ]
      }
      county_offering_parcels: {
        Row: {
          county_key: string
          evidence_description: string
          evidence_url: string
          offering_id: string
          property_id: string
          user_id: string
        }
        Insert: {
          county_key: string
          evidence_description: string
          evidence_url: string
          offering_id: string
          property_id: string
          user_id: string
        }
        Update: {
          county_key?: string
          evidence_description?: string
          evidence_url?: string
          offering_id?: string
          property_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "county_offering_parcels_user_id_county_key_offering_id_fkey"
            columns: ["user_id", "county_key", "offering_id"]
            isOneToOne: false
            referencedRelation: "county_offerings"
            referencedColumns: ["user_id", "county_key", "id"]
          },
          {
            foreignKeyName: "county_offering_parcels_user_id_county_key_property_id_fkey"
            columns: ["user_id", "county_key", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["user_id", "county_key", "id"]
          },
        ]
      }
      county_offerings: {
        Row: {
          asking_price: number | null
          asking_price_source_url: string | null
          county: string
          county_key: string | null
          county_offering_id: string | null
          created_at: string
          evidence_description: string
          evidence_url: string
          id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          asking_price?: number | null
          asking_price_source_url?: string | null
          county: string
          county_key?: string | null
          county_offering_id?: string | null
          created_at?: string
          evidence_description: string
          evidence_url: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          asking_price?: number | null
          asking_price_source_url?: string | null
          county?: string
          county_key?: string | null
          county_offering_id?: string | null
          created_at?: string
          evidence_description?: string
          evidence_url?: string
          id?: string
          updated_at?: string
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
          sources_summary: Json
          started_at: string
          status: string
          trigger_type: string
          updated_count: number
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          error_message?: string | null
          id?: string
          imported_count?: number
          sources_summary?: Json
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
          sources_summary?: Json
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
      parcel_market_estimates: {
        Row: {
          amount: number
          county_key: string
          estimated_at: string
          id: string
          property_id: string
          source_url: string
          user_id: string
        }
        Insert: {
          amount: number
          county_key: string
          estimated_at: string
          id?: string
          property_id: string
          source_url: string
          user_id: string
        }
        Update: {
          amount?: number
          county_key?: string
          estimated_at?: string
          id?: string
          property_id?: string
          source_url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "parcel_market_estimates_user_id_county_key_property_id_fkey"
            columns: ["user_id", "county_key", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["user_id", "county_key", "id"]
          },
        ]
      }
      parcel_match_reviews: {
        Row: {
          candidate_property_id: string | null
          county_key: string
          created_at: string
          evidence_description: string
          evidence_url: string | null
          id: string
          property_id: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          candidate_property_id?: string | null
          county_key: string
          created_at?: string
          evidence_description: string
          evidence_url?: string | null
          id?: string
          property_id: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          candidate_property_id?: string | null
          county_key?: string
          created_at?: string
          evidence_description?: string
          evidence_url?: string | null
          id?: string
          property_id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "parcel_match_reviews_user_id_county_key_candidate_property_fkey"
            columns: ["user_id", "county_key", "candidate_property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["user_id", "county_key", "id"]
          },
          {
            foreignKeyName: "parcel_match_reviews_user_id_county_key_property_id_fkey"
            columns: ["user_id", "county_key", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["user_id", "county_key", "id"]
          },
        ]
      }
      parcel_recorded_fees: {
        Row: {
          amount: number
          county_key: string
          description: string
          id: string
          property_id: string
          source_fee_key: string
          source_url: string
          user_id: string
        }
        Insert: {
          amount: number
          county_key: string
          description: string
          id?: string
          property_id: string
          source_fee_key: string
          source_url: string
          user_id: string
        }
        Update: {
          amount?: number
          county_key?: string
          description?: string
          id?: string
          property_id?: string
          source_fee_key?: string
          source_url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "parcel_recorded_fees_user_id_county_key_property_id_fkey"
            columns: ["user_id", "county_key", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["user_id", "county_key", "id"]
          },
        ]
      }
      parcel_source_events: {
        Row: {
          county_key: string
          id: string
          property_id: string
          recorded_at: string
          retrieved_at: string | null
          snapshot: Json
          source_name: string | null
          source_url: string | null
          user_id: string
        }
        Insert: {
          county_key: string
          id?: string
          property_id: string
          recorded_at?: string
          retrieved_at?: string | null
          snapshot: Json
          source_name?: string | null
          source_url?: string | null
          user_id: string
        }
        Update: {
          county_key?: string
          id?: string
          property_id?: string
          recorded_at?: string
          retrieved_at?: string | null
          snapshot?: Json
          source_name?: string | null
          source_url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "parcel_source_events_property_fk"
            columns: ["user_id", "county_key", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["user_id", "county_key", "id"]
          },
        ]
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
          parcel_key: string | null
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
          parcel_key?: string | null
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
          parcel_key?: string | null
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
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

