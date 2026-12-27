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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          ip_address: string | null
          new_value: Json | null
          old_value: Json | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          ip_address?: string | null
          new_value?: Json | null
          old_value?: Json | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          ip_address?: string | null
          new_value?: Json | null
          old_value?: Json | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      backup_snapshots: {
        Row: {
          backup_type: string
          checksum_sha256: string | null
          created_at: string
          created_by: string | null
          error_message: string | null
          file_size_bytes: number | null
          id: string
          snapshot_code: string
          status: string
          storage_bucket: string
          storage_path: string
          tables_included: string[]
          total_records: number
        }
        ComputedFields: never
        Insert: {
          backup_type?: string
          checksum_sha256?: string | null
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          file_size_bytes?: number | null
          id?: string
          snapshot_code: string
          status?: string
          storage_bucket?: string
          storage_path: string
          tables_included?: string[]
          total_records?: number
        }
        Update: {
          backup_type?: string
          checksum_sha256?: string | null
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          file_size_bytes?: number | null
          id?: string
          snapshot_code?: string
          status?: string
          storage_bucket?: string
          storage_path?: string
          tables_included?: string[]
          total_records?: number
        }
        Relationships: [
          {
            foreignKeyName: "backup_snapshots_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_services: {
        Row: {
          activated_at: string | null
          created_at: string
          customer_id: string
          id: string
          ip_address: string | null
          monthly_price: number
          notes: string | null
          package_id: string | null
          pppoe_username: string | null
          service_status: string
          terminated_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          created_at?: string
          customer_id: string
          id?: string
          ip_address?: string | null
          monthly_price?: number
          notes?: string | null
          package_id?: string | null
          pppoe_username?: string | null
          service_status?: string
          terminated_at?: string | null
          updated_at?: string
        }
        Update: {
          activated_at?: string | null
          created_at?: string
          customer_id?: string
          id?: string
          ip_address?: string | null
          monthly_price?: number
          notes?: string | null
          package_id?: string | null
          pppoe_username?: string | null
          service_status?: string
          terminated_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_services_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_services_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "internet_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          area_zone: string | null
          bandwidth_label: string | null
          billing_due_day: number | null
          created_at: string
          customer_code: string
          customer_status: string
          deleted_at: string | null
          device_mac_address: string | null
          device_serial_number: string | null
          full_name: string
          id: string
          installation_address: string
          installation_date: string | null
          installed_by_technician_id: string | null
          ip_address: string | null
          is_demo: boolean
          last_synced_at: string | null
          latitude: number | null
          longitude: number | null
          monthly_price: number
          next_due_date: string | null
          notes: string | null
          odp_odc_code: string | null
          package_id: string | null
          package_name: string | null
          payment_status: string
          source_row_number: number | null
          source_system: string
          source_updated_at: string | null
          sync_checksum: string | null
          updated_at: string
          whatsapp_number: string
          whatsapp_opt_out: boolean
        }
        ComputedFields: never
        Insert: {
          area_zone?: string | null
          bandwidth_label?: string | null
          billing_due_day?: number | null
          created_at?: string
          customer_code: string
          customer_status?: string
          deleted_at?: string | null
          device_mac_address?: string | null
          device_serial_number?: string | null
          full_name: string
          id?: string
          installation_address: string
          installation_date?: string | null
          installed_by_technician_id?: string | null
          ip_address?: string | null
          is_demo?: boolean
          last_synced_at?: string | null
          latitude?: number | null
          longitude?: number | null
          monthly_price?: number
          next_due_date?: string | null
          notes?: string | null
          odp_odc_code?: string | null
          package_id?: string | null
          package_name?: string | null
          payment_status?: string
          source_row_number?: number | null
          source_system?: string
          source_updated_at?: string | null
          sync_checksum?: string | null
          updated_at?: string
          whatsapp_number: string
          whatsapp_opt_out?: boolean
        }
        Update: {
          area_zone?: string | null
          bandwidth_label?: string | null
          billing_due_day?: number | null
          created_at?: string
          customer_code?: string
          customer_status?: string
          deleted_at?: string | null
          device_mac_address?: string | null
          device_serial_number?: string | null
          full_name?: string
          id?: string
          installation_address?: string
          installation_date?: string | null
          installed_by_technician_id?: string | null
          ip_address?: string | null
          is_demo?: boolean
          last_synced_at?: string | null
          latitude?: number | null
          longitude?: number | null
          monthly_price?: number
          next_due_date?: string | null
          notes?: string | null
          odp_odc_code?: string | null
          package_id?: string | null
          package_name?: string | null
          payment_status?: string
          source_row_number?: number | null
          source_system?: string
          source_updated_at?: string | null
          sync_checksum?: string | null
          updated_at?: string
          whatsapp_number?: string
          whatsapp_opt_out?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "customers_installed_by_technician_id_fkey"
            columns: ["installed_by_technician_id"]
            isOneToOne: false
            referencedRelation: "technicians"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "internet_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      internet_packages: {
        Row: {
          bandwidth_down_mbps: number
          bandwidth_up_mbps: number
          code: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          monthly_price: number
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bandwidth_down_mbps: number
          bandwidth_up_mbps: number
          code: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          monthly_price: number
          name: string
          updated_at?: string
        }
        Update: {
          bandwidth_down_mbps?: number
          bandwidth_up_mbps?: number
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          monthly_price?: number
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      invoices: {
        Row: {
          amount_due: number
          amount_paid: number
          billing_period_end: string
          billing_period_start: string
          cancelled_at: string | null
          cancelled_by: string | null
          cancelled_reason: string | null
          created_at: string
          created_by: string | null
          customer_id: string
          deleted_at: string | null
          due_date: string
          id: string
          invoice_number: string
          is_demo: boolean
          issue_date: string
          notes: string | null
          service_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_due: number
          amount_paid?: number
          billing_period_end: string
          billing_period_start: string
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_reason?: string | null
          created_at?: string
          created_by?: string | null
          customer_id: string
          deleted_at?: string | null
          due_date: string
          id?: string
          invoice_number: string
          is_demo?: boolean
          issue_date?: string
          notes?: string | null
          service_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_due?: number
          amount_paid?: number
          billing_period_end?: string
          billing_period_start?: string
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_reason?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string
          deleted_at?: string | null
          due_date?: string
          id?: string
          invoice_number?: string
          is_demo?: boolean
          issue_date?: string
          notes?: string | null
          service_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "customer_services"
            referencedColumns: ["id"]
          },
        ]
      }
      network_devices: {
        Row: {
          brand: string | null
          created_at: string
          deleted_at: string | null
          device_code: string
          device_type: string
          firmware_version: string | null
          hostname: string
          id: string
          ip_address: unknown
          is_demo: boolean
          last_seen_at: string | null
          latitude: number | null
          location: string | null
          longitude: number | null
          mac_address: string | null
          model: string | null
          notes: string | null
          parent_device_id: string | null
          status: string
          updated_at: string
          warehouse_item_id: string | null
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          created_at?: string
          deleted_at?: string | null
          device_code: string
          device_type: string
          firmware_version?: string | null
          hostname: string
          id?: string
          ip_address?: unknown
          is_demo?: boolean
          last_seen_at?: string | null
          latitude?: number | null
          location?: string | null
          longitude?: number | null
          mac_address?: string | null
          model?: string | null
          notes?: string | null
          parent_device_id?: string | null
          status?: string
          updated_at?: string
          warehouse_item_id?: string | null
        }
        Update: {
          brand?: string | null
          created_at?: string
          deleted_at?: string | null
          device_code?: string
          device_type?: string
          firmware_version?: string | null
          hostname?: string
          id?: string
          ip_address?: unknown
          is_demo?: boolean
          last_seen_at?: string | null
          latitude?: number | null
          location?: string | null
          longitude?: number | null
          mac_address?: string | null
          model?: string | null
          notes?: string | null
          parent_device_id?: string | null
          status?: string
          updated_at?: string
          warehouse_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "network_devices_parent_device_id_fkey"
            columns: ["parent_device_id"]
            isOneToOne: false
            referencedRelation: "network_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "network_devices_warehouse_item_id_fkey"
            columns: ["warehouse_item_id"]
            isOneToOne: false
            referencedRelation: "warehouse_items"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_methods: {
        Row: {
          account_holder: string | null
          account_number: string | null
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_holder?: string | null
          account_number?: string | null
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          account_holder?: string | null
          account_number?: string | null
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          customer_id: string
          id: string
          invoice_id: string
          is_demo: boolean
          notes: string | null
          payment_date: string
          payment_method_id: string | null
          payment_number: string
          proof_storage_path: string | null
          reference_number: string | null
          updated_at: string
          verification_status: string
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          customer_id: string
          id?: string
          invoice_id: string
          is_demo?: boolean
          notes?: string | null
          payment_date?: string
          payment_method_id?: string | null
          payment_number: string
          proof_storage_path?: string | null
          reference_number?: string | null
          updated_at?: string
          verification_status?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          customer_id?: string
          id?: string
          invoice_id?: string
          is_demo?: boolean
          notes?: string | null
          payment_date?: string
          payment_method_id?: string | null
          payment_number?: string
          proof_storage_path?: string | null
          reference_number?: string | null
          updated_at?: string
          verification_status?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_overdue_invoices"
            referencedColumns: ["invoice_id"]
          },
          {
            foreignKeyName: "payments_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          module: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          module: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          module?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
          last_login_at: string | null
          phone: string | null
          role_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name: string
          id: string
          is_active?: boolean
          last_login_at?: string | null
          phone?: string | null
          role_id?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          phone?: string | null
          role_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string
          id: string
          permission_id: string
          role_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          permission_id: string
          role_id: string
        }
        Update: {
          created_at?: string
          id?: string
          permission_id?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      suppliers: {
        Row: {
          address: string | null
          contact_person: string | null
          created_at: string
          deleted_at: string | null
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          supplier_code: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact_person?: string | null
          created_at?: string
          deleted_at?: string | null
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          supplier_code: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          contact_person?: string | null
          created_at?: string
          deleted_at?: string | null
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          supplier_code?: string
          updated_at?: string
        }
        Relationships: []
      }
      support_tickets: {
        Row: {
          assigned_technician_id: string | null
          attachments: string[]
          category: string
          created_at: string
          created_by: string | null
          customer_id: string | null
          deleted_at: string | null
          description: string
          id: string
          is_demo: boolean
          priority: string
          reported_at: string
          resolution_notes: string | null
          resolved_at: string | null
          status: string
          subject: string
          ticket_number: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_technician_id?: string | null
          attachments?: string[]
          category: string
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          deleted_at?: string | null
          description: string
          id?: string
          is_demo?: boolean
          priority?: string
          reported_at?: string
          resolution_notes?: string | null
          resolved_at?: string | null
          status?: string
          subject: string
          ticket_number: string
          updated_at?: string
        }
        Update: {
          assigned_technician_id?: string | null
          attachments?: string[]
          category?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          deleted_at?: string | null
          description?: string
          id?: string
          is_demo?: boolean
          priority?: string
          reported_at?: string
          resolution_notes?: string | null
          resolved_at?: string | null
          status?: string
          subject?: string
          ticket_number?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_assigned_technician_id_fkey"
            columns: ["assigned_technician_id"]
            isOneToOne: false
            referencedRelation: "technicians"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      synchronization_failed_records: {
        Row: {
          created_at: string
          error_message: string
          external_record_id: string | null
          id: string
          raw_payload: NonNullable<Json>
          resolved_at: string | null
          retry_count: number
          source_name: string
          source_row_number: number | null
          status: string
          sync_log_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message: string
          external_record_id?: string | null
          id?: string
          raw_payload?: NonNullable<Json>
          resolved_at?: string | null
          retry_count?: number
          source_name?: string
          source_row_number?: number | null
          status?: string
          sync_log_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          error_message?: string
          external_record_id?: string | null
          id?: string
          raw_payload?: NonNullable<Json>
          resolved_at?: string | null
          retry_count?: number
          source_name?: string
          source_row_number?: number | null
          status?: string
          sync_log_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "synchronization_failed_records_sync_log_id_fkey"
            columns: ["sync_log_id"]
            isOneToOne: false
            referencedRelation: "synchronization_logs"
            referencedColumns: ["id"]
          },
        ]
      }
      synchronization_logs: {
        Row: {
          completed_at: string | null
          details: NonNullable<Json>
          duration_ms: number | null
          error_summary: string | null
          id: string
          records_failed: number
          records_inserted: number
          records_skipped: number
          records_updated: number
          source_name: string
          started_at: string
          status: string
          sync_mode: string
          total_spreadsheet_rows: number
          total_supabase_rows: number
          trigger_type: string
          triggered_by: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          details?: NonNullable<Json>
          duration_ms?: number | null
          error_summary?: string | null
          id?: string
          records_failed?: number
          records_inserted?: number
          records_skipped?: number
          records_updated?: number
          source_name?: string
          started_at?: string
          status?: string
          sync_mode: string
          total_spreadsheet_rows?: number
          total_supabase_rows?: number
          trigger_type?: string
          triggered_by?: string | null
        }
        Update: {
          completed_at?: string | null
          details?: NonNullable<Json>
          duration_ms?: number | null
          error_summary?: string | null
          id?: string
          records_failed?: number
          records_inserted?: number
          records_skipped?: number
          records_updated?: number
          source_name?: string
          started_at?: string
          status?: string
          sync_mode?: string
          total_spreadsheet_rows?: number
          total_supabase_rows?: number
          trigger_type?: string
          triggered_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "synchronization_logs_triggered_by_fkey"
            columns: ["triggered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      synchronization_state: {
        Row: {
          connection_status: string
          cursor_updated_at: string | null
          id: string
          last_attempted_sync_at: string | null
          last_changed_count: number
          last_error_message: string | null
          last_failed_count: number
          last_row_count: number
          last_successful_sync_at: string | null
          last_supabase_count: number
          last_sync_mode: string | null
          last_synced_count: number
          sheet_tab_name: string
          source_name: string
          spreadsheet_id_masked: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          connection_status?: string
          cursor_updated_at?: string | null
          id?: string
          last_attempted_sync_at?: string | null
          last_changed_count?: number
          last_error_message?: string | null
          last_failed_count?: number
          last_row_count?: number
          last_successful_sync_at?: string | null
          last_supabase_count?: number
          last_sync_mode?: string | null
          last_synced_count?: number
          sheet_tab_name: string
          source_name: string
          spreadsheet_id_masked?: string | null
          updated_at?: string
        }
        Update: {
          connection_status?: string
          cursor_updated_at?: string | null
          id?: string
          last_attempted_sync_at?: string | null
          last_changed_count?: number
          last_error_message?: string | null
          last_failed_count?: number
          last_row_count?: number
          last_successful_sync_at?: string | null
          last_supabase_count?: number
          last_sync_mode?: string | null
          last_synced_count?: number
          sheet_tab_name?: string
          source_name?: string
          spreadsheet_id_masked?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          is_public: boolean
          setting_key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          description?: string | null
          id?: string
          is_public?: boolean
          setting_key: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_public?: boolean
          setting_key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "system_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      technicians: {
        Row: {
          created_at: string
          deleted_at: string | null
          full_name: string
          id: string
          notes: string | null
          profile_id: string | null
          status: string
          technician_code: string
          updated_at: string
          whatsapp_number: string
          work_area: string | null
          work_schedule: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          full_name: string
          id?: string
          notes?: string | null
          profile_id?: string | null
          status?: string
          technician_code: string
          updated_at?: string
          whatsapp_number: string
          work_area?: string | null
          work_schedule?: string | null
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          full_name?: string
          id?: string
          notes?: string | null
          profile_id?: string | null
          status?: string
          technician_code?: string
          updated_at?: string
          whatsapp_number?: string
          work_area?: string | null
          work_schedule?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "technicians_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouse_categories: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      warehouse_items: {
        Row: {
          brand: string | null
          category_id: string | null
          condition: string
          created_at: string
          deleted_at: string | null
          id: string
          is_demo: boolean
          item_code: string
          mac_address: string | null
          min_stock_threshold: number
          model: string | null
          name: string
          notes: string | null
          purchase_date: string | null
          purchase_price: number
          qr_code_value: string | null
          serial_number: string | null
          status: string
          stock_quantity: number
          storage_location: string | null
          supplier_id: string | null
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          category_id?: string | null
          condition?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_demo?: boolean
          item_code: string
          mac_address?: string | null
          min_stock_threshold?: number
          model?: string | null
          name: string
          notes?: string | null
          purchase_date?: string | null
          purchase_price?: number
          qr_code_value?: string | null
          serial_number?: string | null
          status?: string
          stock_quantity?: number
          storage_location?: string | null
          supplier_id?: string | null
          unit?: string
          updated_at?: string
        }
        Update: {
          brand?: string | null
          category_id?: string | null
          condition?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_demo?: boolean
          item_code?: string
          mac_address?: string | null
          min_stock_threshold?: number
          model?: string | null
          name?: string
          notes?: string | null
          purchase_date?: string | null
          purchase_price?: number
          qr_code_value?: string | null
          serial_number?: string | null
          status?: string
          stock_quantity?: number
          storage_location?: string | null
          supplier_id?: string | null
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "warehouse_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "warehouse_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_items_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouse_transactions: {
        Row: {
          created_at: string
          created_by: string | null
          customer_id: string | null
          from_location: string | null
          id: string
          item_id: string
          new_quantity: number
          previous_quantity: number
          quantity: number
          technician_id: string | null
          to_location: string | null
          transaction_date: string
          transaction_number: string
          transaction_type: string
          usage_notes: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          from_location?: string | null
          id?: string
          item_id: string
          new_quantity?: number
          previous_quantity?: number
          quantity: number
          technician_id?: string | null
          to_location?: string | null
          transaction_date?: string
          transaction_number: string
          transaction_type: string
          usage_notes?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          from_location?: string | null
          id?: string
          item_id?: string
          new_quantity?: number
          previous_quantity?: number
          quantity?: number
          technician_id?: string | null
          to_location?: string | null
          transaction_date?: string
          transaction_number?: string
          transaction_type?: string
          usage_notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "warehouse_transactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_transactions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_transactions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "warehouse_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_transactions_technician_id_fkey"
            columns: ["technician_id"]
            isOneToOne: false
            referencedRelation: "technicians"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_automation_rules: {
        Row: {
          created_at: string
          days_offset: number
          id: string
          is_enabled: boolean
          name: string
          recipient_type: string
          rule_code: string
          send_window_end: string
          send_window_start: string
          template_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          days_offset: number
          id?: string
          is_enabled?: boolean
          name: string
          recipient_type?: string
          rule_code: string
          send_window_end?: string
          send_window_start?: string
          template_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          days_offset?: number
          id?: string
          is_enabled?: boolean
          name?: string
          recipient_type?: string
          rule_code?: string
          send_window_end?: string
          send_window_start?: string
          template_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_automation_rules_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_messages: {
        Row: {
          created_at: string
          created_by: string | null
          customer_id: string | null
          delivered_at: string | null
          delivery_status: string
          error_code: string | null
          error_message: string | null
          id: string
          idempotency_key: string
          invoice_id: string | null
          message_body: string
          provider_message_id: string | null
          read_at: string | null
          recipient_phone: string
          retry_count: number
          rule_id: string | null
          scheduled_for: string | null
          sent_at: string | null
          template_id: string | null
          trigger_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          delivered_at?: string | null
          delivery_status?: string
          error_code?: string | null
          error_message?: string | null
          id?: string
          idempotency_key: string
          invoice_id?: string | null
          message_body: string
          provider_message_id?: string | null
          read_at?: string | null
          recipient_phone: string
          retry_count?: number
          rule_id?: string | null
          scheduled_for?: string | null
          sent_at?: string | null
          template_id?: string | null
          trigger_type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          delivered_at?: string | null
          delivery_status?: string
          error_code?: string | null
          error_message?: string | null
          id?: string
          idempotency_key?: string
          invoice_id?: string | null
          message_body?: string
          provider_message_id?: string | null
          read_at?: string | null
          recipient_phone?: string
          retry_count?: number
          rule_id?: string | null
          scheduled_for?: string | null
          sent_at?: string | null
          template_id?: string | null
          trigger_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_messages_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_messages_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_messages_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_messages_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_overdue_invoices"
            referencedColumns: ["invoice_id"]
          },
          {
            foreignKeyName: "whatsapp_messages_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_automation_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_messages_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_templates: {
        Row: {
          approval_status: string
          body_text: string
          category: string
          created_at: string
          id: string
          is_active: boolean
          language_code: string
          meta_template_name: string
          template_code: string
          updated_at: string
          variables: string[]
        }
        ComputedFields: never
        Insert: {
          approval_status?: string
          body_text: string
          category?: string
          created_at?: string
          id?: string
          is_active?: boolean
          language_code?: string
          meta_template_name: string
          template_code: string
          updated_at?: string
          variables?: string[]
        }
        Update: {
          approval_status?: string
          body_text?: string
          category?: string
          created_at?: string
          id?: string
          is_active?: boolean
          language_code?: string
          meta_template_name?: string
          template_code?: string
          updated_at?: string
          variables?: string[]
        }
        Relationships: []
      }
      work_orders: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          deleted_at: string | null
          description: string
          id: string
          order_type: string
          photo_paths: string[]
          priority: string
          scheduled_date: string | null
          status: string
          technician_id: string | null
          technician_notes: string | null
          updated_at: string
          work_order_number: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          deleted_at?: string | null
          description: string
          id?: string
          order_type: string
          photo_paths?: string[]
          priority?: string
          scheduled_date?: string | null
          status?: string
          technician_id?: string | null
          technician_notes?: string | null
          updated_at?: string
          work_order_number: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          deleted_at?: string | null
          description?: string
          id?: string
          order_type?: string
          photo_paths?: string[]
          priority?: string
          scheduled_date?: string | null
          status?: string
          technician_id?: string | null
          technician_notes?: string | null
          updated_at?: string
          work_order_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_technician_id_fkey"
            columns: ["technician_id"]
            isOneToOne: false
            referencedRelation: "technicians"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_dashboard_summary: {
        Row: {
          active_customers: number | null
          available_items: number | null
          damaged_items: number | null
          due_soon_customers: number | null
          inactive_customers: number | null
          installed_items: number | null
          new_customers_this_month: number | null
          open_tickets: number | null
          overdue_customers: number | null
          total_arrears: number | null
          total_billed_this_month: number | null
          total_customers: number | null
          total_paid_this_month: number | null
          total_warehouse_items: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_overdue_invoices: {
        Row: {
          amount_due: number | null
          amount_paid: number | null
          area_zone: string | null
          balance_due: number | null
          customer_code: string | null
          customer_id: string | null
          customer_name: string | null
          customer_payment_status: string | null
          days_overdue: number | null
          due_date: string | null
          invoice_id: string | null
          invoice_number: string | null
          invoice_status: string | null
          last_notification_at: string | null
          last_notification_status: string | null
          package_name: string | null
          whatsapp_number: string | null
          whatsapp_opt_out: boolean | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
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
