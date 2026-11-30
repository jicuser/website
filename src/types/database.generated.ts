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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      account_access_requests: {
        Row: {
          approved_staff_kinds: string[]
          auth_user_id: string | null
          created_at: string
          creation_nonce: string
          delivery: string
          display_name: string
          email: string
          id: string
          message: string
          processing_token: string | null
          processing_until: string | null
          requested_features: string[]
          requested_permissions: string[]
          requested_role: string
          reviewed_at: string | null
          reviewed_by: string | null
          setup_link_generated_at: string | null
          status: string
        }
        Insert: {
          approved_staff_kinds?: string[]
          auth_user_id?: string | null
          created_at?: string
          creation_nonce?: string
          delivery?: string
          display_name: string
          email: string
          id?: string
          message?: string
          processing_token?: string | null
          processing_until?: string | null
          requested_features?: string[]
          requested_permissions?: string[]
          requested_role: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          setup_link_generated_at?: string | null
          status?: string
        }
        Update: {
          approved_staff_kinds?: string[]
          auth_user_id?: string | null
          created_at?: string
          creation_nonce?: string
          delivery?: string
          display_name?: string
          email?: string
          id?: string
          message?: string
          processing_token?: string | null
          processing_until?: string | null
          requested_features?: string[]
          requested_permissions?: string[]
          requested_role?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          setup_link_generated_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_access_requests_auth_user_id_fkey"
            columns: ["auth_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_access_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          body: string | null
          created_at: string
          display_settings: Json
          expires_at: string | null
          id: string
          kind: string
          published: boolean
          starts_at: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          body?: string | null
          created_at?: string
          display_settings?: Json
          expires_at?: string | null
          id?: string
          kind?: string
          published?: boolean
          starts_at?: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string | null
          created_at?: string
          display_settings?: Json
          expires_at?: string | null
          id?: string
          kind?: string
          published?: boolean
          starts_at?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          created_at: string
          id: number
          new_data: Json | null
          old_data: Json | null
          record_id: string | null
          table_name: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      community_campaigns: {
        Row: {
          category: string
          created_at: string
          id: string
          organiser: string
          owner_id: string | null
          reference: string
          review_note: string
          reviewed_by: string | null
          slug: string
          status: string
          story: string
          target_pence: number
          title: string
          updated_at: string
          version: number
        }
        Insert: {
          category: string
          created_at?: string
          id?: string
          organiser: string
          owner_id?: string | null
          reference?: string
          review_note?: string
          reviewed_by?: string | null
          slug?: string
          status?: string
          story: string
          target_pence: number
          title: string
          updated_at?: string
          version?: number
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          organiser?: string
          owner_id?: string | null
          reference?: string
          review_note?: string
          reviewed_by?: string | null
          slug?: string
          status?: string
          story?: string
          target_pence?: number
          title?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "community_campaigns_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_campaigns_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      community_finance_settings: {
        Row: {
          issuer_address: string
          issuer_email: string
          issuer_name: string
          non_vat_confirmed: boolean
          registration_note: string
          singleton: boolean
          updated_at: string
        }
        Insert: {
          issuer_address: string
          issuer_email: string
          issuer_name: string
          non_vat_confirmed?: boolean
          registration_note?: string
          singleton?: boolean
          updated_at?: string
        }
        Update: {
          issuer_address?: string
          issuer_email?: string
          issuer_name?: string
          non_vat_confirmed?: boolean
          registration_note?: string
          singleton?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      community_invoices: {
        Row: {
          created_at: string
          created_by: string | null
          due_date: string
          id: string
          issued_at: string | null
          issuer: Json | null
          kind: string
          lines: Json
          member_id: string | null
          notes: string
          number: string | null
          recipient_address: string
          recipient_email: string
          recipient_name: string
          status: string
          supply_date: string
          total_pence: number
          version: number
          void_reason: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          due_date: string
          id?: string
          issued_at?: string | null
          issuer?: Json | null
          kind: string
          lines: Json
          member_id?: string | null
          notes?: string
          number?: string | null
          recipient_address: string
          recipient_email?: string
          recipient_name: string
          status?: string
          supply_date: string
          total_pence: number
          version?: number
          void_reason?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          due_date?: string
          id?: string
          issued_at?: string | null
          issuer?: Json | null
          kind?: string
          lines?: Json
          member_id?: string | null
          notes?: string
          number?: string | null
          recipient_address?: string
          recipient_email?: string
          recipient_name?: string
          status?: string
          supply_date?: string
          total_pence?: number
          version?: number
          void_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "community_invoices_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_invoices_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      community_payments: {
        Row: {
          amount_pence: number
          campaign_id: string | null
          created_at: string
          created_by: string | null
          happened_on: string
          id: string
          idempotency_key: string
          invoice_id: string | null
          method: string
          reference: string
          reversal_of: string | null
        }
        Insert: {
          amount_pence: number
          campaign_id?: string | null
          created_at?: string
          created_by?: string | null
          happened_on: string
          id?: string
          idempotency_key: string
          invoice_id?: string | null
          method: string
          reference: string
          reversal_of?: string | null
        }
        Update: {
          amount_pence?: number
          campaign_id?: string | null
          created_at?: string
          created_by?: string | null
          happened_on?: string
          id?: string
          idempotency_key?: string
          invoice_id?: string | null
          method?: string
          reference?: string
          reversal_of?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "community_payments_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "community_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_payments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "community_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_payments_reversal_of_fkey"
            columns: ["reversal_of"]
            isOneToOne: true
            referencedRelation: "community_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      community_safeguarding_checks: {
        Row: {
          check_level: string
          checked_on: string
          id: string
          policy_confirmed: boolean
          policy_reference: string
          recorded_by: string | null
          retention_review_on: string
          review_on: string
          role_name: string
          status: string
          subject_name: string
          updated_at: string
          version: number
        }
        Insert: {
          check_level: string
          checked_on: string
          id?: string
          policy_confirmed: boolean
          policy_reference: string
          recorded_by?: string | null
          retention_review_on: string
          review_on: string
          role_name: string
          status: string
          subject_name: string
          updated_at?: string
          version?: number
        }
        Update: {
          check_level?: string
          checked_on?: string
          id?: string
          policy_confirmed?: boolean
          policy_reference?: string
          recorded_by?: string | null
          retention_review_on?: string
          review_on?: string
          role_name?: string
          status?: string
          subject_name?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "community_safeguarding_checks_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      course_schedule: {
        Row: {
          active: boolean
          created_at: string
          day_of_week: number
          end_time: string | null
          id: string
          location: string
          planner_visible: boolean
          start_time: string | null
          title: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          day_of_week: number
          end_time?: string | null
          id?: string
          location?: string
          planner_visible?: boolean
          start_time?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          day_of_week?: number
          end_time?: string | null
          id?: string
          location?: string
          planner_visible?: boolean
          start_time?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      custom_form_staff: {
        Row: {
          form_id: string
          role: string
          user_id: string
        }
        Insert: {
          form_id: string
          role: string
          user_id: string
        }
        Update: {
          form_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_form_staff_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "custom_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custom_form_staff_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_form_versions: {
        Row: {
          created_at: string
          description: string
          form_id: string
          published_by: string
          schema: Json
          title: string
          version: number
        }
        Insert: {
          created_at?: string
          description: string
          form_id: string
          published_by: string
          schema: Json
          title: string
          version: number
        }
        Update: {
          created_at?: string
          description?: string
          form_id?: string
          published_by?: string
          schema?: Json
          title?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "custom_form_versions_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "custom_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custom_form_versions_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_forms: {
        Row: {
          built_in_kind: string | null
          created_by: string
          description: string
          due_hours: number
          enabled: boolean
          id: string
          published_version: number | null
          schema: Json
          slug: string
          task_title: string
          title: string
          updated_at: string
        }
        Insert: {
          built_in_kind?: string | null
          created_by: string
          description?: string
          due_hours?: number
          enabled?: boolean
          id?: string
          published_version?: number | null
          schema: Json
          slug: string
          task_title?: string
          title: string
          updated_at?: string
        }
        Update: {
          built_in_kind?: string | null
          created_by?: string
          description?: string
          due_hours?: number
          enabled?: boolean
          id?: string
          published_version?: number | null
          schema?: Json
          slug?: string
          task_title?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_forms_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      display_code_allocations: {
        Row: {
          allocations: number
          client_hash: string
          screen_id: string
          window_started_at: string
        }
        Insert: {
          allocations: number
          client_hash: string
          screen_id: string
          window_started_at: string
        }
        Update: {
          allocations?: number
          client_hash?: string
          screen_id?: string
          window_started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "display_code_allocations_screen_id_fkey"
            columns: ["screen_id"]
            isOneToOne: false
            referencedRelation: "tv_screens"
            referencedColumns: ["id"]
          },
        ]
      }
      display_connection_codes: {
        Row: {
          code: string
          created_at: string
          expires_at: string
          screen_id: string
          token_hash: string
        }
        Insert: {
          code: string
          created_at?: string
          expires_at?: string
          screen_id: string
          token_hash: string
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string
          screen_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "display_connection_codes_screen_id_fkey"
            columns: ["screen_id"]
            isOneToOne: false
            referencedRelation: "tv_screens"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          category: string | null
          created_at: string
          description: string | null
          end_time: string | null
          event_date: string
          featured: boolean
          id: string
          livestream_url: string | null
          location: string | null
          poster_url: string | null
          published: boolean
          registration_url: string | null
          speaker: string | null
          start_time: string | null
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          category?: string | null
          created_at?: string
          description?: string | null
          end_time?: string | null
          event_date: string
          featured?: boolean
          id?: string
          livestream_url?: string | null
          location?: string | null
          poster_url?: string | null
          published?: boolean
          registration_url?: string | null
          speaker?: string | null
          start_time?: string | null
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          description?: string | null
          end_time?: string | null
          event_date?: string
          featured?: boolean
          id?: string
          livestream_url?: string | null
          location?: string | null
          poster_url?: string | null
          published?: boolean
          registration_url?: string | null
          speaker?: string | null
          start_time?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      fee_audit: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json
          fee_id: string
          id: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          fee_id: string
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          fee_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fee_audit_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fee_audit_fee_id_fkey"
            columns: ["fee_id"]
            isOneToOne: false
            referencedRelation: "fee_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      fee_receipts: {
        Row: {
          amount_minor: number
          created_at: string
          fee_id: string
          id: string
          idempotency_key: string | null
          method: string
          note: string
          provider_event: string | null
          provider_payment: string | null
          recorded_by: string | null
          reference: string
          reversal_of: string | null
        }
        Insert: {
          amount_minor: number
          created_at?: string
          fee_id: string
          id?: string
          idempotency_key?: string | null
          method: string
          note?: string
          provider_event?: string | null
          provider_payment?: string | null
          recorded_by?: string | null
          reference: string
          reversal_of?: string | null
        }
        Update: {
          amount_minor?: number
          created_at?: string
          fee_id?: string
          id?: string
          idempotency_key?: string | null
          method?: string
          note?: string
          provider_event?: string | null
          provider_payment?: string | null
          recorded_by?: string | null
          reference?: string
          reversal_of?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fee_receipts_fee_id_fkey"
            columns: ["fee_id"]
            isOneToOne: false
            referencedRelation: "fee_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fee_receipts_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fee_receipts_reversal_of_fkey"
            columns: ["reversal_of"]
            isOneToOne: true
            referencedRelation: "fee_receipts"
            referencedColumns: ["id"]
          },
        ]
      }
      fee_requests: {
        Row: {
          amount_minor: number
          course_id: string | null
          created_at: string
          created_by: string
          currency: string
          due_at: string | null
          form_id: string | null
          id: string
          idempotency_key: string
          student_id: string | null
          title: string
          void_reason: string
          voided_at: string | null
        }
        Insert: {
          amount_minor: number
          course_id?: string | null
          created_at?: string
          created_by: string
          currency?: string
          due_at?: string | null
          form_id?: string | null
          id?: string
          idempotency_key: string
          student_id?: string | null
          title: string
          void_reason?: string
          voided_at?: string | null
        }
        Update: {
          amount_minor?: number
          course_id?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          due_at?: string | null
          form_id?: string | null
          id?: string
          idempotency_key?: string
          student_id?: string | null
          title?: string
          void_reason?: string
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fee_requests_course_id_student_id_fkey"
            columns: ["course_id", "student_id"]
            isOneToOne: false
            referencedRelation: "learning_enrolments"
            referencedColumns: ["course_id", "student_id"]
          },
          {
            foreignKeyName: "fee_requests_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fee_requests_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "form_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      form_attachments: {
        Row: {
          created_at: string
          field_id: string
          file_name: string
          id: string
          mime_type: string
          size_bytes: number
          submission_id: string
        }
        Insert: {
          created_at?: string
          field_id: string
          file_name: string
          id: string
          mime_type: string
          size_bytes: number
          submission_id: string
        }
        Update: {
          created_at?: string
          field_id?: string
          file_name?: string
          id?: string
          mime_type?: string
          size_bytes?: number
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_attachments_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "form_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      form_replies: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          internal: boolean
          submission_id: string
        }
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          internal?: boolean
          submission_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          internal?: boolean
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_replies_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_replies_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "form_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      form_submissions: {
        Row: {
          created_at: string
          custom_form_id: string | null
          form_version: number | null
          id: string
          kind: string
          payload: Json
          schema_snapshot: Json | null
          status: string
          submitter_id: string | null
        }
        Insert: {
          created_at?: string
          custom_form_id?: string | null
          form_version?: number | null
          id?: string
          kind: string
          payload: Json
          schema_snapshot?: Json | null
          status?: string
          submitter_id?: string | null
        }
        Update: {
          created_at?: string
          custom_form_id?: string | null
          form_version?: number | null
          id?: string
          kind?: string
          payload?: Json
          schema_snapshot?: Json | null
          status?: string
          submitter_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "form_submissions_custom_form_id_fkey"
            columns: ["custom_form_id"]
            isOneToOne: false
            referencedRelation: "custom_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_submissions_submitter_id_fkey"
            columns: ["submitter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_submissions_version"
            columns: ["custom_form_id", "form_version"]
            isOneToOne: false
            referencedRelation: "custom_form_versions"
            referencedColumns: ["form_id", "version"]
          },
        ]
      }
      hall_booking_details: {
        Row: {
          booking_id: string
          contact_email: string
          contact_name: string
          contact_phone: string
          event_title: string
          notes: string
        }
        Insert: {
          booking_id: string
          contact_email?: string
          contact_name?: string
          contact_phone?: string
          event_title?: string
          notes?: string
        }
        Update: {
          booking_id?: string
          contact_email?: string
          contact_name?: string
          contact_phone?: string
          event_title?: string
          notes?: string
        }
        Relationships: [
          {
            foreignKeyName: "hall_booking_details_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "hall_bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      hall_bookings: {
        Row: {
          booking_date: string
          created_at: string
          end_time: string | null
          id: string
          start_time: string | null
          status: string
          updated_at: string
        }
        Insert: {
          booking_date: string
          created_at?: string
          end_time?: string | null
          id?: string
          start_time?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          booking_date?: string
          created_at?: string
          end_time?: string | null
          id?: string
          start_time?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      hall_calendar_settings: {
        Row: {
          available: string
          booked: string
          closed: string
          id: boolean
          pending: string
        }
        Insert: {
          available?: string
          booked?: string
          closed?: string
          id?: boolean
          pending?: string
        }
        Update: {
          available?: string
          booked?: string
          closed?: string
          id?: boolean
          pending?: string
        }
        Relationships: []
      }
      learning_admission_decisions: {
        Row: {
          active: boolean
          actor_id: string
          admission_id: string
          created_at: string
          id: string
          reason: string
        }
        Insert: {
          active: boolean
          actor_id: string
          admission_id: string
          created_at?: string
          id?: string
          reason: string
        }
        Update: {
          active?: boolean
          actor_id?: string
          admission_id?: string
          created_at?: string
          id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_admission_decisions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_admission_decisions_admission_id_fkey"
            columns: ["admission_id"]
            isOneToOne: false
            referencedRelation: "learning_admissions"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_admissions: {
        Row: {
          amount_minor: number
          attempt_id: string
          course_id: string
          created_at: string
          created_by: string
          enrolled_at: string | null
          fee_id: string | null
          id: string
          review_note: string
          state: string
          student_id: string
          submission_id: string | null
          withdrawn_at: string | null
        }
        Insert: {
          amount_minor: number
          attempt_id: string
          course_id: string
          created_at?: string
          created_by: string
          enrolled_at?: string | null
          fee_id?: string | null
          id?: string
          review_note: string
          state?: string
          student_id: string
          submission_id?: string | null
          withdrawn_at?: string | null
        }
        Update: {
          amount_minor?: number
          attempt_id?: string
          course_id?: string
          created_at?: string
          created_by?: string
          enrolled_at?: string | null
          fee_id?: string | null
          id?: string
          review_note?: string
          state?: string
          student_id?: string
          submission_id?: string | null
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learning_admissions_course_id_student_id_fkey"
            columns: ["course_id", "student_id"]
            isOneToOne: true
            referencedRelation: "learning_enrolments"
            referencedColumns: ["course_id", "student_id"]
          },
          {
            foreignKeyName: "learning_admissions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_admissions_fee_id_fkey"
            columns: ["fee_id"]
            isOneToOne: true
            referencedRelation: "fee_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_admissions_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "form_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_attendance: {
        Row: {
          marked_at: string
          marked_by: string
          note: string
          session_id: string
          status: string
          student_id: string
        }
        Insert: {
          marked_at?: string
          marked_by: string
          note?: string
          session_id: string
          status: string
          student_id: string
        }
        Update: {
          marked_at?: string
          marked_by?: string
          note?: string
          session_id?: string
          status?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_attendance_marked_by_fkey"
            columns: ["marked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_attendance_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "learning_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_attendance_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "learning_students"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_audit: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_table: string
          id: number
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_table: string
          id?: never
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_table?: string
          id?: never
        }
        Relationships: [
          {
            foreignKeyName: "learning_audit_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_course_forms: {
        Row: {
          course_id: string
          form_id: string
        }
        Insert: {
          course_id: string
          form_id: string
        }
        Update: {
          course_id?: string
          form_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_course_forms_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "learning_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_course_forms_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "custom_forms"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_courses: {
        Row: {
          archived: boolean
          capacity: number | null
          created_at: string
          department: string
          description: string
          id: string
          published: boolean
          title: string
        }
        Insert: {
          archived?: boolean
          capacity?: number | null
          created_at?: string
          department: string
          description?: string
          id?: string
          published?: boolean
          title: string
        }
        Update: {
          archived?: boolean
          capacity?: number | null
          created_at?: string
          department?: string
          description?: string
          id?: string
          published?: boolean
          title?: string
        }
        Relationships: []
      }
      learning_department_heads: {
        Row: {
          created_at: string
          department: string
          user_id: string
        }
        Insert: {
          created_at?: string
          department: string
          user_id: string
        }
        Update: {
          created_at?: string
          department?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_department_heads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_enrolments: {
        Row: {
          active: boolean
          course_id: string
          student_id: string
        }
        Insert: {
          active?: boolean
          course_id: string
          student_id: string
        }
        Update: {
          active?: boolean
          course_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_enrolments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "learning_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_enrolments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "learning_students"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_guardians: {
        Row: {
          created_at: string
          relationship: string
          student_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          relationship?: string
          student_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          relationship?: string
          student_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_guardians_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "learning_students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_guardians_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_meetings: {
        Row: {
          course_id: string
          id: string
          notes: string
          proposed_at: string | null
          requested_at: string
          requested_by: string
          status: string
          student_id: string
        }
        Insert: {
          course_id: string
          id?: string
          notes?: string
          proposed_at?: string | null
          requested_at?: string
          requested_by?: string
          status?: string
          student_id: string
        }
        Update: {
          course_id?: string
          id?: string
          notes?: string
          proposed_at?: string | null
          requested_at?: string
          requested_by?: string
          status?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_meetings_course_id_student_id_fkey"
            columns: ["course_id", "student_id"]
            isOneToOne: false
            referencedRelation: "learning_enrolments"
            referencedColumns: ["course_id", "student_id"]
          },
          {
            foreignKeyName: "learning_meetings_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_records: {
        Row: {
          body: string
          completed_at: string | null
          course_id: string
          created_at: string
          created_by: string
          due_on: string | null
          id: string
          kind: string
          max_score: number | null
          published: boolean
          score: number | null
          student_id: string
          title: string
        }
        Insert: {
          body?: string
          completed_at?: string | null
          course_id: string
          created_at?: string
          created_by?: string
          due_on?: string | null
          id?: string
          kind: string
          max_score?: number | null
          published?: boolean
          score?: number | null
          student_id: string
          title: string
        }
        Update: {
          body?: string
          completed_at?: string | null
          course_id?: string
          created_at?: string
          created_by?: string
          due_on?: string | null
          id?: string
          kind?: string
          max_score?: number | null
          published?: boolean
          score?: number | null
          student_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_records_course_id_student_id_fkey"
            columns: ["course_id", "student_id"]
            isOneToOne: false
            referencedRelation: "learning_enrolments"
            referencedColumns: ["course_id", "student_id"]
          },
          {
            foreignKeyName: "learning_records_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_resources: {
        Row: {
          course_id: string
          created_at: string
          created_by: string
          description: string
          file_name: string | null
          id: string
          mime_type: string | null
          object_path: string | null
          published: boolean
          title: string
          url: string | null
        }
        Insert: {
          course_id: string
          created_at?: string
          created_by?: string
          description?: string
          file_name?: string | null
          id?: string
          mime_type?: string | null
          object_path?: string | null
          published?: boolean
          title: string
          url?: string | null
        }
        Update: {
          course_id?: string
          created_at?: string
          created_by?: string
          description?: string
          file_name?: string | null
          id?: string
          mime_type?: string | null
          object_path?: string | null
          published?: boolean
          title?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learning_resources_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "learning_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_resources_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_sessions: {
        Row: {
          course_id: string
          created_at: string
          ends_at: string | null
          id: string
          starts_at: string
          title: string
        }
        Insert: {
          course_id: string
          created_at?: string
          ends_at?: string | null
          id?: string
          starts_at: string
          title?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          ends_at?: string | null
          id?: string
          starts_at?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_sessions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "learning_courses"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_staff: {
        Row: {
          course_id: string
          role: string
          user_id: string
        }
        Insert: {
          course_id: string
          role?: string
          user_id: string
        }
        Update: {
          course_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_staff_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "learning_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_staff_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_students: {
        Row: {
          archived: boolean
          created_at: string
          display_name: string
          guardian_id: string | null
          id: string
          user_id: string | null
        }
        Insert: {
          archived?: boolean
          created_at?: string
          display_name: string
          guardian_id?: string | null
          id?: string
          user_id?: string | null
        }
        Update: {
          archived?: boolean
          created_at?: string
          display_name?: string
          guardian_id?: string | null
          id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learning_students_guardian_id_fkey"
            columns: ["guardian_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_students_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      livestream_settings: {
        Row: {
          display_settings: Json
          enabled: boolean
          id: number
          provider: string
          scheduled_at: string | null
          stream_url: string | null
          title: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          display_settings?: Json
          enabled?: boolean
          id?: number
          provider?: string
          scheduled_at?: string | null
          stream_url?: string | null
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          display_settings?: Json
          enabled?: boolean
          id?: number
          provider?: string
          scheduled_at?: string | null
          stream_url?: string | null
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      page_content: {
        Row: {
          content_key: string
          content_type: string
          content_value: string | null
          id: string
          page: string | null
          updated_at: string | null
          updated_by: string | null
        }
        Insert: {
          content_key: string
          content_type?: string
          content_value?: string | null
          id?: string
          page?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          content_key?: string
          content_type?: string
          content_value?: string | null
          id?: string
          page?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: []
      }
      page_sections: {
        Row: {
          background_image_url: string
          body: string
          created_at: string
          id: string
          image_urls: Json
          page_path: string
          published: boolean
          section_key: string
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          background_image_url?: string
          body?: string
          created_at?: string
          id?: string
          image_urls?: Json
          page_path: string
          published?: boolean
          section_key: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Update: {
          background_image_url?: string
          body?: string
          created_at?: string
          id?: string
          image_urls?: Json
          page_path?: string
          published?: boolean
          section_key?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      prayer_day_details: {
        Row: {
          d_date: string
          published: boolean
          revision: number
          source: string
          sunset: string | null
          updated_at: string
          zawwal_end: string | null
          zawwal_start: string | null
        }
        Insert: {
          d_date: string
          published?: boolean
          revision?: number
          source?: string
          sunset?: string | null
          updated_at?: string
          zawwal_end?: string | null
          zawwal_start?: string | null
        }
        Update: {
          d_date?: string
          published?: boolean
          revision?: number
          source?: string
          sunset?: string | null
          updated_at?: string
          zawwal_end?: string | null
          zawwal_start?: string | null
        }
        Relationships: []
      }
      prayer_details_audit: {
        Row: {
          actor_id: string
          created_at: string
          d_date: string
          id: number
          new_data: Json
          old_data: Json | null
        }
        Insert: {
          actor_id: string
          created_at?: string
          d_date: string
          id?: never
          new_data: Json
          old_data?: Json | null
        }
        Update: {
          actor_id?: string
          created_at?: string
          d_date?: string
          id?: never
          new_data?: Json
          old_data?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "prayer_details_audit_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      prayer_times: {
        Row: {
          asr_begins: string | null
          asr_jamah: string | null
          d_date: string
          fajr_begins: string | null
          fajr_jamah: string | null
          id: number
          is_ramadan: boolean
          isha_begins: string | null
          isha_jamah: string | null
          jummah_1_jamah: string | null
          jummah_1_start: string | null
          jummah_2_begins: string | null
          jummah_2_jamah: string | null
          maghrib_begins: string | null
          maghrib_jamah: string | null
          sunrise: string | null
          updated_at: string
          updated_by: string | null
          zuhr_begins: string | null
          zuhr_jamah: string | null
        }
        Insert: {
          asr_begins?: string | null
          asr_jamah?: string | null
          d_date: string
          fajr_begins?: string | null
          fajr_jamah?: string | null
          id?: number
          is_ramadan?: boolean
          isha_begins?: string | null
          isha_jamah?: string | null
          jummah_1_jamah?: string | null
          jummah_1_start?: string | null
          jummah_2_begins?: string | null
          jummah_2_jamah?: string | null
          maghrib_begins?: string | null
          maghrib_jamah?: string | null
          sunrise?: string | null
          updated_at?: string
          updated_by?: string | null
          zuhr_begins?: string | null
          zuhr_jamah?: string | null
        }
        Update: {
          asr_begins?: string | null
          asr_jamah?: string | null
          d_date?: string
          fajr_begins?: string | null
          fajr_jamah?: string | null
          id?: number
          is_ramadan?: boolean
          isha_begins?: string | null
          isha_jamah?: string | null
          jummah_1_jamah?: string | null
          jummah_1_start?: string | null
          jummah_2_begins?: string | null
          jummah_2_jamah?: string | null
          maghrib_begins?: string | null
          maghrib_jamah?: string | null
          sunrise?: string | null
          updated_at?: string
          updated_by?: string | null
          zuhr_begins?: string | null
          zuhr_jamah?: string | null
        }
        Relationships: []
      }
      prayer_timetable_months: {
        Row: {
          design: Json
          month: string
          published: boolean
          revision: number
          updated_at: string
        }
        Insert: {
          design?: Json
          month: string
          published?: boolean
          revision?: number
          updated_at?: string
        }
        Update: {
          design?: Json
          month?: string
          published?: boolean
          revision?: number
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          is_active: boolean
          is_owner: boolean
          member_kind: string
          permissions: string[]
          roster_version: number
          staff_kinds: string[]
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          id: string
          is_active?: boolean
          is_owner?: boolean
          member_kind?: string
          permissions?: string[]
          roster_version?: number
          staff_kinds?: string[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          is_active?: boolean
          is_owner?: boolean
          member_kind?: string
          permissions?: string[]
          roster_version?: number
          staff_kinds?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      ramadan_day_settings: {
        Row: {
          day_date: string
          enabled: boolean
          kind: string
          season_id: string
        }
        Insert: {
          day_date: string
          enabled?: boolean
          kind: string
          season_id: string
        }
        Update: {
          day_date?: string
          enabled?: boolean
          kind?: string
          season_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ramadan_day_settings_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "ramadan_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      ramadan_seasons: {
        Row: {
          created_at: string
          daily_target_pence: number
          day_count: number
          id: string
          iftar_target_pence: number
          programme: Json
          programme_revision: number
          published: boolean
          start_date: string
          suhoor_target_pence: number
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          daily_target_pence?: number
          day_count?: number
          id?: string
          iftar_target_pence?: number
          programme?: Json
          programme_revision?: number
          published?: boolean
          start_date: string
          suhoor_target_pence?: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          daily_target_pence?: number
          day_count?: number
          id?: string
          iftar_target_pence?: number
          programme?: Json
          programme_revision?: number
          published?: boolean
          start_date?: string
          suhoor_target_pence?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      ramadan_settings: {
        Row: {
          daily_enabled: boolean
          home_enabled: boolean
          home_layout: string
          id: boolean
          iftar_enabled: boolean
          suhoor_enabled: boolean
          tv_enabled: boolean
          website_enabled: boolean
        }
        Insert: {
          daily_enabled?: boolean
          home_enabled?: boolean
          home_layout?: string
          id?: boolean
          iftar_enabled?: boolean
          suhoor_enabled?: boolean
          tv_enabled?: boolean
          website_enabled?: boolean
        }
        Update: {
          daily_enabled?: boolean
          home_enabled?: boolean
          home_layout?: string
          id?: boolean
          iftar_enabled?: boolean
          suhoor_enabled?: boolean
          tv_enabled?: boolean
          website_enabled?: boolean
        }
        Relationships: []
      }
      ramadan_sponsorships: {
        Row: {
          amount_pence: number
          created_at: string
          day_date: string
          email: string
          id: string
          kind: string
          notes: string
          paid: boolean
          phone: string
          public_name: string
          reference: string
          request_key: string
          season_id: string
          sponsor_name: string
          status: string
          updated_at: string
        }
        Insert: {
          amount_pence?: number
          created_at?: string
          day_date: string
          email?: string
          id?: string
          kind: string
          notes?: string
          paid?: boolean
          phone?: string
          public_name?: string
          reference: string
          request_key?: string
          season_id: string
          sponsor_name: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount_pence?: number
          created_at?: string
          day_date?: string
          email?: string
          id?: string
          kind?: string
          notes?: string
          paid?: boolean
          phone?: string
          public_name?: string
          reference?: string
          request_key?: string
          season_id?: string
          sponsor_name?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ramadan_sponsorships_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "ramadan_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      site_pages: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          form_id: string | null
          id: string
          image_url: string
          kind: string
          placement: string
          published: boolean
          registration: string
          schedule: string
          slug: string
          source_poster_id: string | null
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          body?: string
          created_at?: string
          created_by?: string | null
          form_id?: string | null
          id?: string
          image_url?: string
          kind?: string
          placement: string
          published?: boolean
          registration?: string
          schedule?: string
          slug: string
          source_poster_id?: string | null
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          form_id?: string | null
          id?: string
          image_url?: string
          kind?: string
          placement?: string
          published?: boolean
          registration?: string
          schedule?: string
          slug?: string
          source_poster_id?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "site_pages_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "site_pages_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "custom_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "site_pages_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_contributions: {
        Row: {
          body: string
          course_id: string
          created_at: string
          created_by: string
          id: string
          kind: string
          published: boolean
          student_id: string
          title: string
        }
        Insert: {
          body: string
          course_id: string
          created_at?: string
          created_by?: string
          id?: string
          kind?: string
          published?: boolean
          student_id: string
          title: string
        }
        Update: {
          body?: string
          course_id?: string
          created_at?: string
          created_by?: string
          id?: string
          kind?: string
          published?: boolean
          student_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_contributions_course_id_student_id_fkey"
            columns: ["course_id", "student_id"]
            isOneToOne: false
            referencedRelation: "learning_enrolments"
            referencedColumns: ["course_id", "student_id"]
          },
          {
            foreignKeyName: "student_contributions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          bio: string | null
          created_at: string
          id: string
          image_url: string | null
          member_group: string | null
          name: string
          published: boolean
          role_title: string | null
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          bio?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          member_group?: string | null
          name: string
          published?: boolean
          role_title?: string | null
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          bio?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          member_group?: string | null
          name?: string
          published?: boolean
          role_title?: string | null
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      tv_devices: {
        Row: {
          applied_revision: string | null
          created_at: string
          expires_at: string
          id: string
          is_preview: boolean
          last_seen_at: string | null
          name: string
          presentation_id: string
          screen_id: string
          token_hash: string
        }
        Insert: {
          applied_revision?: string | null
          created_at?: string
          expires_at: string
          id?: string
          is_preview?: boolean
          last_seen_at?: string | null
          name?: string
          presentation_id: string
          screen_id: string
          token_hash: string
        }
        Update: {
          applied_revision?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          is_preview?: boolean
          last_seen_at?: string | null
          name?: string
          presentation_id?: string
          screen_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "tv_devices_presentation_fk"
            columns: ["presentation_id", "screen_id"]
            isOneToOne: false
            referencedRelation: "tv_presentations"
            referencedColumns: ["id", "screen_id"]
          },
          {
            foreignKeyName: "tv_devices_screen_id_fkey"
            columns: ["screen_id"]
            isOneToOne: false
            referencedRelation: "tv_screens"
            referencedColumns: ["id"]
          },
        ]
      }
      tv_inputs: {
        Row: {
          device_name: string
          expires_at: string
          kind: string
          owner_id: string
          screen_id: string
          session_id: string
          slot: string
        }
        Insert: {
          device_name?: string
          expires_at: string
          kind: string
          owner_id: string
          screen_id: string
          session_id?: string
          slot: string
        }
        Update: {
          device_name?: string
          expires_at?: string
          kind?: string
          owner_id?: string
          screen_id?: string
          session_id?: string
          slot?: string
        }
        Relationships: [
          {
            foreignKeyName: "tv_inputs_screen_id_fkey"
            columns: ["screen_id"]
            isOneToOne: false
            referencedRelation: "tv_screens"
            referencedColumns: ["id"]
          },
        ]
      }
      tv_join_attempts: {
        Row: {
          attempts: number
          client_hash: string
          screen_id: string
          window_started_at: string
        }
        Insert: {
          attempts: number
          client_hash: string
          screen_id: string
          window_started_at: string
        }
        Update: {
          attempts?: number
          client_hash?: string
          screen_id?: string
          window_started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tv_join_attempts_screen_id_fkey"
            columns: ["screen_id"]
            isOneToOne: false
            referencedRelation: "tv_screens"
            referencedColumns: ["id"]
          },
        ]
      }
      tv_peers: {
        Row: {
          answer: Json | null
          device_id: string
          id: string
          last_seen_at: string
          offer: Json | null
          receiver_state: string | null
          screen_id: string
          session_id: string
        }
        Insert: {
          answer?: Json | null
          device_id: string
          id?: string
          last_seen_at?: string
          offer?: Json | null
          receiver_state?: string | null
          screen_id: string
          session_id: string
        }
        Update: {
          answer?: Json | null
          device_id?: string
          id?: string
          last_seen_at?: string
          offer?: Json | null
          receiver_state?: string | null
          screen_id?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tv_peers_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "tv_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tv_peers_input_fk"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "tv_inputs"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "tv_peers_screen_id_fkey"
            columns: ["screen_id"]
            isOneToOne: false
            referencedRelation: "tv_screens"
            referencedColumns: ["id"]
          },
        ]
      }
      tv_presentations: {
        Row: {
          code: string
          expires_at: string | null
          id: string
          screen_id: string
          started_at: string
        }
        Insert: {
          code: string
          expires_at?: string | null
          id?: string
          screen_id: string
          started_at?: string
        }
        Update: {
          code?: string
          expires_at?: string | null
          id?: string
          screen_id?: string
          started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tv_presentations_screen_id_fkey"
            columns: ["screen_id"]
            isOneToOne: true
            referencedRelation: "tv_screens"
            referencedColumns: ["id"]
          },
        ]
      }
      tv_scene_templates: {
        Row: {
          created_by: string | null
          id: string
          name: string
          scene: Json
          screen_id: string
          settings: Json | null
          updated_at: string
        }
        Insert: {
          created_by?: string | null
          id?: string
          name: string
          scene: Json
          screen_id: string
          settings?: Json | null
          updated_at?: string
        }
        Update: {
          created_by?: string | null
          id?: string
          name?: string
          scene?: Json
          screen_id?: string
          settings?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tv_scene_templates_screen_id_fkey"
            columns: ["screen_id"]
            isOneToOne: false
            referencedRelation: "tv_screens"
            referencedColumns: ["id"]
          },
        ]
      }
      tv_screens: {
        Row: {
          id: string
          label: string
          settings: Json
          updated_at: string
        }
        Insert: {
          id: string
          label: string
          settings?: Json
          updated_at?: string
        }
        Update: {
          id?: string
          label?: string
          settings?: Json
          updated_at?: string
        }
        Relationships: []
      }
      user_notifications: {
        Row: {
          created_at: string
          entity_id: string
          id: string
          kind: string
          read_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          entity_id: string
          id?: string
          kind: string
          read_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          id?: string
          kind?: string
          read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      work_tasks: {
        Row: {
          assigned_to: string
          created_at: string
          created_by: string
          description: string
          due_at: string | null
          form_id: string | null
          id: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          assigned_to: string
          created_at?: string
          created_by: string
          description?: string
          due_at?: string | null
          form_id?: string | null
          id?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string
          created_at?: string
          created_by?: string
          description?: string
          due_at?: string | null
          form_id?: string | null
          id?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_tasks_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "form_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      account_request_review_context: {
        Args: {
          p_actor: string
          p_request: string
          p_setup_only?: boolean
          p_token: string
        }
        Returns: Json
      }
      account_request_user: { Args: { p_request_id: string }; Returns: string }
      admin_form_catalogue: { Args: never; Returns: Json }
      admin_form_tasks: {
        Args: { p_form_id?: string; p_offset?: number }
        Returns: Json
      }
      admin_forms_overview: { Args: never; Returns: Json }
      allocate_prayer_space_payment: {
        Args: {
          p_amount: number
          p_catalog_id: string
          p_key: string
          p_name: string
          p_payment_id: string
          p_publish: boolean
        }
        Returns: string
      }
      approve_display_code: {
        Args: {
          actor: string
          connection_code: string
          display_name?: string
          hall: string
        }
        Returns: Json
      }
      assign_custom_form_task: {
        Args: {
          p_assigned_to: string
          p_due_at?: string
          p_submission_id: string
          p_title: string
        }
        Returns: string
      }
      assign_prayer_space: {
        Args: {
          p_catalog_id: string
          p_name: string
          p_publish: boolean
          p_version: number
        }
        Returns: undefined
      }
      can_teach_course: { Args: { p_course_id: string }; Returns: boolean }
      claim_account_request_activation: {
        Args: {
          p_actor: string
          p_delivery?: string
          p_kinds: string[]
          p_permissions: string[]
          p_request: string
          p_token: string
        }
        Returns: Json
      }
      claim_account_request_review: {
        Args: {
          p_actor: string
          p_kinds: string[]
          p_permissions: string[]
          p_request: string
          p_token: string
        }
        Returns: Json
      }
      claim_account_request_setup: {
        Args: { p_actor: string; p_request: string; p_token: string }
        Returns: Json
      }
      clear_member_journey: {
        Args: { p_subject: string; p_version: number }
        Returns: undefined
      }
      community_finance_overview: { Args: never; Returns: Json }
      complete_account_request_activation: {
        Args: {
          p_actor: string
          p_link_issued: boolean
          p_request: string
          p_target: string
          p_token: string
        }
        Returns: undefined
      }
      complete_account_request_review: {
        Args: {
          p_actor: string
          p_request: string
          p_target: string
          p_token: string
        }
        Returns: undefined
      }
      complete_account_request_setup: {
        Args: {
          p_actor: string
          p_request: string
          p_target: string
          p_token: string
        }
        Returns: undefined
      }
      confirm_fee_payment: {
        Args: {
          p_amount_minor: number
          p_fee_id: string
          p_idempotency_key?: string
          p_note?: string
          p_reference: string
        }
        Returns: string
      }
      create_fee_request: {
        Args: {
          p_amount_minor: number
          p_course_id?: string
          p_currency?: string
          p_due_at?: string
          p_form_id?: string
          p_idempotency_key?: string
          p_student_id?: string
          p_title: string
        }
        Returns: string
      }
      create_work_task: {
        Args: {
          p_assigned_to: string
          p_description?: string
          p_due_at?: string
          p_form_id?: string
          p_title: string
        }
        Returns: string
      }
      custom_attachment_object: {
        Args: { p_id: string; p_user_id: string }
        Returns: Json
      }
      custom_form_assignees: {
        Args: { p_form_id: string }
        Returns: {
          display_name: string
          id: string
        }[]
      }
      custom_form_export: {
        Args: { p_form_id: string; p_ids?: string[]; p_user_id: string }
        Returns: Json
      }
      custom_form_members: {
        Args: { p_form_id?: string }
        Returns: {
          display_name: string
          id: string
        }[]
      }
      delete_expired_custom_form_upload: {
        Args: { p_id: string }
        Returns: undefined
      }
      expired_custom_form_uploads: {
        Args: never
        Returns: {
          id: string
          object_key: string
        }[]
      }
      finance_member_by_email: { Args: { p_email: string }; Returns: string }
      finish_custom_form_upload: {
        Args: { p_id: string; p_token_hash: string }
        Returns: undefined
      }
      get_custom_form_upload: {
        Args: { p_id: string; p_token_hash: string }
        Returns: Json
      }
      get_learning_access: { Args: never; Returns: boolean }
      get_my_profile: {
        Args: never
        Returns: {
          display_name: string
          has_assigned_forms: boolean
          id: string
          is_active: boolean
          is_owner: boolean
          permissions: string[]
          staff_kinds: string[]
        }[]
      }
      get_public_form: { Args: { p_slug: string }; Returns: Json }
      get_site_page: { Args: { p_slug: string }; Returns: Json }
      issue_community_invoice: {
        Args: { p_id: string; p_version: number }
        Returns: undefined
      }
      join_tv_presentation: {
        Args: {
          client_hash: string
          credential_hash: string
          hall: string
          session_code: string
          viewer_name: string
        }
        Returns: Json
      }
      join_tv_receiver: {
        Args: { hall: string; input_session: string; receiver_device: string }
        Returns: string
      }
      list_account_request_reviews: {
        Args: {
          p_actor: string
          p_limit?: number
          p_offset?: number
          p_scope?: string
        }
        Returns: Json
      }
      list_fee_requests: {
        Args: {
          p_course_id?: string
          p_fee_id?: string
          p_form_id?: string
          p_limit?: number
          p_offset?: number
          p_outstanding_only?: boolean
          p_student_id?: string
        }
        Returns: Json
      }
      list_learning_admissions: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: Json
      }
      list_public_forms: {
        Args: never
        Returns: {
          description: string
          id: string
          slug: string
          title: string
          version: number
        }[]
      }
      list_site_pages: { Args: { p_placement?: string }; Returns: Json }
      manage_staff_access: {
        Args: {
          actor: string
          enabled?: boolean
          new_kinds?: string[]
          new_permissions?: string[]
          target: string
        }
        Returns: undefined
      }
      mark_class_register: {
        Args: { p_marks: Json; p_session_id: string }
        Returns: undefined
      }
      my_community_invoices: { Args: never; Returns: Json }
      my_member_home: { Args: never; Returns: Json }
      owner_account_roster: {
        Args: never
        Returns: {
          created_at: string
          display_name: string
          email: string
          id: string
          is_active: boolean
          is_owner: boolean
          member_kind: string
          roster_version: number
        }[]
      }
      prayer_space_admin_state: { Args: { p_slug: string }; Returns: Json }
      prepare_custom_form_upload: {
        Args: {
          p_attempt: string
          p_field_id: string
          p_file_name: string
          p_mime_type: string
          p_size_bytes: number
          p_slug: string
          p_source_key: string
          p_token_hash: string
          p_user_id: string
          p_version: number
        }
        Returns: Json
      }
      public_community_campaigns: { Args: { p_slug?: string }; Returns: Json }
      public_prayer_space_funding: { Args: { p_slug: string }; Returns: Json }
      publish_custom_form: {
        Args: { p_expected_updated_at?: string; p_form_id: string }
        Returns: number
      }
      ramadan_calendar_public: { Args: never; Returns: Json }
      read_member_journey: { Args: { p_subject?: string }; Returns: Json }
      reassign_form_task: {
        Args: {
          p_assigned_to: string
          p_expected_updated_at: string
          p_task_id: string
        }
        Returns: undefined
      }
      record_community_payment: {
        Args: {
          p_amount: number
          p_campaign: string
          p_date: string
          p_invoice: string
          p_key: string
          p_method: string
          p_reference: string
        }
        Returns: string
      }
      record_stripe_fee_payment: {
        Args: {
          p_amount_minor: number
          p_currency: string
          p_event_id: string
          p_fee_id: string
          p_payment_id: string
        }
        Returns: string
      }
      remove_community_safeguarding: {
        Args: { p_id: string }
        Returns: undefined
      }
      reply_custom_form: {
        Args: { p_body: string; p_internal?: boolean; p_submission_id: string }
        Returns: string
      }
      request_display_code: {
        Args: { client_hash: string; credential_hash: string; hall: string }
        Returns: Json
      }
      request_learning_meeting: {
        Args: {
          p_course_id: string
          p_notes: string
          p_proposed_at?: string
          p_student_id: string
        }
        Returns: string
      }
      resolve_account_request: {
        Args: {
          p_actor: string
          p_approve: boolean
          p_kinds: string[]
          p_permissions: string[]
          p_request: string
          p_target: string
        }
        Returns: undefined
      }
      reverse_community_payment: {
        Args: { p_id: string; p_key: string; p_reason: string }
        Returns: string
      }
      reverse_fee_receipt: {
        Args: { p_reason: string; p_receipt_id: string }
        Returns: string
      }
      review_community_campaign: {
        Args: {
          p_id: string
          p_note: string
          p_status: string
          p_version: number
        }
        Returns: undefined
      }
      review_learning_admission: {
        Args: {
          p_amount_minor: number
          p_attempt_id: string
          p_course_id: string
          p_note: string
          p_student_id: string
          p_submission_id: string
        }
        Returns: string
      }
      salah_reminder_claim: { Args: { p_now?: string }; Returns: Json }
      salah_reminder_device: {
        Args: {
          p_action: string
          p_expected?: string
          p_hash: string
          p_id: string
          p_preferences?: Json
          p_subscription?: Json
        }
        Returns: Json
      }
      salah_reminder_finish: {
        Args: { p_gone_device?: string; p_jobs: Json; p_status: string }
        Returns: undefined
      }
      salah_reminder_heartbeat: { Args: never; Returns: undefined }
      salah_reminder_limit: { Args: { p_bucket: string }; Returns: boolean }
      salah_reminder_runtime: { Args: { p_keys?: Json }; Returns: Json }
      save_community_campaign: {
        Args: { p_body: Json; p_id: string; p_version?: number }
        Returns: string
      }
      save_community_finance_settings: {
        Args: { p_body: Json }
        Returns: undefined
      }
      save_community_invoice: {
        Args: { p_body: Json; p_id: string; p_version?: number }
        Returns: string
      }
      save_community_safeguarding: {
        Args: { p_body: Json; p_id: string; p_version?: number }
        Returns: string
      }
      save_custom_form: { Args: { p_form: Json }; Returns: string }
      save_form_workflow: {
        Args: { p_form: Json; p_page?: Json; p_publish: boolean }
        Returns: Json
      }
      save_hall_calendar: {
        Args: {
          p_dates: string[]
          p_details?: Json
          p_end_time?: string
          p_id?: string
          p_start_time?: string
          p_status: string
        }
        Returns: number
      }
      save_jummah_settings: {
        Args: { p_expected: Json; p_settings: Json }
        Returns: Json
      }
      save_member_journey: {
        Args: {
          p_section: string
          p_subject: string
          p_value: Json
          p_version: number
        }
        Returns: Json
      }
      save_page_sections: {
        Args: { p_expected: Json; p_page_path: string; p_sections: Json }
        Returns: Json
      }
      save_prayer_day_details: {
        Args: {
          p_date: string
          p_expected_revision: number
          p_published: boolean
          p_source: string
          p_sunset: string
          p_zawwal_end: string
          p_zawwal_start: string
        }
        Returns: Json
      }
      save_prayer_timetable_month: {
        Args: {
          p_design: Json
          p_expected_revision: number
          p_month: string
          p_published: boolean
        }
        Returns: Json
      }
      save_ramadan_days: {
        Args: {
          p_dates: string[]
          p_enabled: boolean
          p_kind: string
          p_season: string
        }
        Returns: number
      }
      save_ramadan_options: { Args: { p_body: Json }; Returns: Json }
      save_ramadan_programme: {
        Args: {
          p_expected_revision: number
          p_programme: Json
          p_season: string
        }
        Returns: Json
      }
      save_ramadan_season: { Args: { p_body: Json }; Returns: string }
      save_ramadan_sponsorship: { Args: { p_body: Json }; Returns: string }
      save_site_page: { Args: { p_page: Json }; Returns: Json }
      save_site_visibility: {
        Args: { p_page_id?: string; p_path: string; p_visible: boolean }
        Returns: boolean
      }
      save_tv_presentation: {
        Args: {
          actor: string
          config: Json
          expected: string
          hall: string
          new_code: string
          restart?: boolean
        }
        Returns: Json
      }
      search_form_submissions: {
        Args: {
          p_form_id?: string
          p_from?: string
          p_kind?: string
          p_limit?: number
          p_mine?: boolean
          p_offset?: number
          p_oldest?: boolean
          p_search?: string
          p_status?: string
          p_to?: string
        }
        Returns: Json
      }
      set_custom_form_open: {
        Args: { p_enabled: boolean; p_form_id: string }
        Returns: undefined
      }
      set_custom_form_status: {
        Args: { p_status: string; p_submission_id: string }
        Returns: undefined
      }
      set_learning_enrolment: {
        Args: { p_active: boolean; p_admission_id: string; p_reason: string }
        Returns: boolean
      }
      set_learning_plan_complete: {
        Args: { p_complete: boolean; p_id: string }
        Returns: undefined
      }
      set_prayer_space_sponsor_privacy: {
        Args: {
          p_id: string
          p_name: string
          p_publish: boolean
          p_version: number
        }
        Returns: undefined
      }
      start_named_tv_input: {
        Args: {
          actor: string
          device_name: string
          hall: string
          input_kind: string
          input_slot: string
        }
        Returns: string
      }
      start_tv_input: {
        Args: {
          actor: string
          hall: string
          input_kind: string
          input_slot: string
        }
        Returns: string
      }
      submit_account_request: {
        Args: { p_body: Json; p_source_key: string }
        Returns: undefined
      }
      submit_custom_form: {
        Args: {
          p_answers: Json
          p_attempt: string
          p_slug: string
          p_source_key: string
          p_uploads?: Json
          p_user_id?: string
          p_version: number
        }
        Returns: string
      }
      submit_ramadan_request: {
        Args: { p_body: Json; p_source_key: string }
        Returns: Json
      }
      submit_student_contribution: {
        Args: {
          p_body: string
          p_course_id: string
          p_kind?: string
          p_student_id: string
          p_title: string
        }
        Returns: string
      }
      submit_website_form: {
        Args: { p_kind: string; p_payload: Json; p_source_key: string }
        Returns: undefined
      }
      sync_prayer_space_catalog: {
        Args: {
          p_config_version: string
          p_slug: string
          p_space_ids: string[]
        }
        Returns: number
      }
      task_assignees: {
        Args: { p_form_id?: string }
        Returns: {
          display_name: string
          id: string
        }[]
      }
      update_account_roster: {
        Args: { p_request_key: string; p_rows: Json }
        Returns: number
      }
      update_form_task: {
        Args: { p_assigned_to: string; p_status: string; p_task_id: string }
        Returns: undefined
      }
      void_community_invoice: {
        Args: { p_id: string; p_reason: string }
        Returns: undefined
      }
      void_fee_request: {
        Args: { p_fee_id: string; p_reason: string }
        Returns: undefined
      }
      void_prayer_space_allocation: {
        Args: { p_id: string; p_reason: string }
        Returns: undefined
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
