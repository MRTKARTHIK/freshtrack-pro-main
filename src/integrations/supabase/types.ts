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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      alerts: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          created_at: string
          id: string
          message: string
          resolved_at: string | null
          severity: string
          shipment_id: string
          status: string
          type: string
        }
        Insert: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          created_at?: string
          id?: string
          message: string
          resolved_at?: string | null
          severity?: string
          shipment_id: string
          status?: string
          type: string
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          created_at?: string
          id?: string
          message?: string
          resolved_at?: string | null
          severity?: string
          shipment_id?: string
          status?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "alerts_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_events: {
        Row: {
          actor_user_id: string | null
          created_at: string
          details: Json | null
          event_time: string
          event_type: string
          id: string
          shipment_id: string | null
        }
        Insert: {
          actor_user_id?: string | null
          created_at?: string
          details?: Json | null
          event_time?: string
          event_type: string
          id?: string
          shipment_id?: string | null
        }
        Update: {
          actor_user_id?: string | null
          created_at?: string
          details?: Json | null
          event_time?: string
          event_type?: string
          id?: string
          shipment_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_events_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
        ]
      }
      freshness_snapshots: {
        Row: {
          created_at: string
          effective_time_consumed_hours: number
          freshness_score: number
          id: string
          last_humidity_percent: number
          last_temp_c: number
          remaining_shelf_life_hours: number
          risk_level: string
          shipment_id: string
          timestamp: string
        }
        Insert: {
          created_at?: string
          effective_time_consumed_hours: number
          freshness_score: number
          id?: string
          last_humidity_percent: number
          last_temp_c: number
          remaining_shelf_life_hours: number
          risk_level?: string
          shipment_id: string
          timestamp: string
        }
        Update: {
          created_at?: string
          effective_time_consumed_hours?: number
          freshness_score?: number
          id?: string
          last_humidity_percent?: number
          last_temp_c?: number
          remaining_shelf_life_hours?: number
          risk_level?: string
          shipment_id?: string
          timestamp?: string
        }
        Relationships: [
          {
            foreignKeyName: "freshness_snapshots_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
        ]
      }
      product_types: {
        Row: {
          base_shelf_life_hours: number
          created_at: string
          id: string
          name: string
          recommended_humidity_max: number | null
          recommended_humidity_min: number | null
          recommended_temp_max: number
          recommended_temp_min: number
        }
        Insert: {
          base_shelf_life_hours: number
          created_at?: string
          id?: string
          name: string
          recommended_humidity_max?: number | null
          recommended_humidity_min?: number | null
          recommended_temp_max: number
          recommended_temp_min: number
        }
        Update: {
          base_shelf_life_hours?: number
          created_at?: string
          id?: string
          name?: string
          recommended_humidity_max?: number | null
          recommended_humidity_min?: number | null
          recommended_temp_max?: number
          recommended_temp_min?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          id: string
          name: string | null
        }
        Insert: {
          created_at?: string
          id: string
          name?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string | null
        }
        Relationships: []
      }
      sensor_readings: {
        Row: {
          battery_percent: number | null
          created_at: string
          door_status: string
          gps_lat: number | null
          gps_lng: number | null
          humidity_percent: number
          id: string
          notes: string | null
          shipment_id: string
          temperature_c: number
          timestamp: string
        }
        Insert: {
          battery_percent?: number | null
          created_at?: string
          door_status?: string
          gps_lat?: number | null
          gps_lng?: number | null
          humidity_percent: number
          id?: string
          notes?: string | null
          shipment_id: string
          temperature_c: number
          timestamp: string
        }
        Update: {
          battery_percent?: number | null
          created_at?: string
          door_status?: string
          gps_lat?: number | null
          gps_lng?: number | null
          humidity_percent?: number
          id?: string
          notes?: string | null
          shipment_id?: string
          temperature_c?: number
          timestamp?: string
        }
        Relationships: [
          {
            foreignKeyName: "sensor_readings_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
        ]
      }
      settings: {
        Row: {
          key: string
          value: Json
        }
        Insert: {
          key: string
          value: Json
        }
        Update: {
          key?: string
          value?: Json
        }
        Relationships: []
      }
      shipments: {
        Row: {
          created_at: string
          created_by: string
          destination: string
          driver_name: string | null
          expected_delivery_time: string
          id: string
          origin: string
          product_type_id: string
          quantity_kg: number
          shipment_code: string
          start_time: string
          status: string
          vehicle_id: string | null
          vendor_name: string
        }
        Insert: {
          created_at?: string
          created_by?: string
          destination: string
          driver_name?: string | null
          expected_delivery_time: string
          id?: string
          origin: string
          product_type_id: string
          quantity_kg: number
          shipment_code: string
          start_time: string
          status?: string
          vehicle_id?: string | null
          vendor_name: string
        }
        Update: {
          created_at?: string
          created_by?: string
          destination?: string
          driver_name?: string | null
          expected_delivery_time?: string
          id?: string
          origin?: string
          product_type_id?: string
          quantity_kg?: number
          shipment_code?: string
          start_time?: string
          status?: string
          vehicle_id?: string | null
          vendor_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipments_product_type_id_fkey"
            columns: ["product_type_id"]
            isOneToOne: false
            referencedRelation: "product_types"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin_or_manager: { Args: { _user_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "manager" | "viewer"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "manager", "viewer"],
    },
  },
} as const
