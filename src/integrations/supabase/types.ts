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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      activity_imports: {
        Row: {
          anomalies: NonNullable<Json>
          created_at: string
          file_name: string | null
          id: string
          imported_by: string | null
          imported_by_name: string | null
          months_count: number
          site_code: string
          values_count: number
        }
        ComputedFields: never
        Insert: {
          anomalies?: NonNullable<Json>
          created_at?: string
          file_name?: string | null
          id?: string
          imported_by?: string | null
          imported_by_name?: string | null
          months_count?: number
          site_code: string
          values_count?: number
        }
        Update: {
          anomalies?: NonNullable<Json>
          created_at?: string
          file_name?: string | null
          id?: string
          imported_by?: string | null
          imported_by_name?: string | null
          months_count?: number
          site_code?: string
          values_count?: number
        }
        Relationships: []
      }
      activity_months: {
        Row: {
          created_at: string
          id: string
          import_id: string | null
          period_start: string
          sheet_name: string | null
          site_code: string
          status: string
          status_manual: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          import_id?: string | null
          period_start: string
          sheet_name?: string | null
          site_code: string
          status?: string
          status_manual?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          import_id?: string | null
          period_start?: string
          sheet_name?: string | null
          site_code?: string
          status?: string
          status_manual?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_months_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "activity_imports"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_values: {
        Row: {
          indicator_key: string
          month_id: string
          value: number | null
        }
        ComputedFields: never
        Insert: {
          indicator_key: string
          month_id: string
          value?: number | null
        }
        Update: {
          indicator_key?: string
          month_id?: string
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_values_month_id_fkey"
            columns: ["month_id"]
            isOneToOne: false
            referencedRelation: "activity_months"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_assets: {
        Row: {
          active: boolean
          archived: boolean
          brand: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          ends_on: string | null
          file_name: string | null
          id: string
          last_shown_at: string | null
          mime_type: string | null
          shown_count: number
          site_id: string | null
          started_at: string | null
          starts_on: string | null
          storage_path: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          archived?: boolean
          brand?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          ends_on?: string | null
          file_name?: string | null
          id?: string
          last_shown_at?: string | null
          mime_type?: string | null
          shown_count?: number
          site_id?: string | null
          started_at?: string | null
          starts_on?: string | null
          storage_path: string
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          archived?: boolean
          brand?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          ends_on?: string | null
          file_name?: string | null
          id?: string
          last_shown_at?: string | null
          mime_type?: string | null
          shown_count?: number
          site_id?: string | null
          started_at?: string | null
          starts_on?: string | null
          storage_path?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_assets_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      agreements: {
        Row: {
          active: boolean
          commission_rate: number | null
          created_at: string
          discount_rate: number | null
          erd: string | null
          glue_kit: string | null
          id: string
          igp_n: number | null
          igp_o: number | null
          igp_v: number | null
          insurer_id: string | null
          name: string
          network: string | null
          notes: string | null
          paint_rate: number | null
          replacement_vehicle: string | null
          site_id: string | null
          special_rules: string | null
          t1: number | null
          t2: number | null
          t3: number | null
          tx_peint: number | null
          updated_at: string
          valid_from: string | null
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          commission_rate?: number | null
          created_at?: string
          discount_rate?: number | null
          erd?: string | null
          glue_kit?: string | null
          id?: string
          igp_n?: number | null
          igp_o?: number | null
          igp_v?: number | null
          insurer_id?: string | null
          name: string
          network?: string | null
          notes?: string | null
          paint_rate?: number | null
          replacement_vehicle?: string | null
          site_id?: string | null
          special_rules?: string | null
          t1?: number | null
          t2?: number | null
          t3?: number | null
          tx_peint?: number | null
          updated_at?: string
          valid_from?: string | null
          valid_to?: string | null
        }
        Update: {
          active?: boolean
          commission_rate?: number | null
          created_at?: string
          discount_rate?: number | null
          erd?: string | null
          glue_kit?: string | null
          id?: string
          igp_n?: number | null
          igp_o?: number | null
          igp_v?: number | null
          insurer_id?: string | null
          name?: string
          network?: string | null
          notes?: string | null
          paint_rate?: number | null
          replacement_vehicle?: string | null
          site_id?: string | null
          special_rules?: string | null
          t1?: number | null
          t2?: number | null
          t3?: number | null
          tx_peint?: number | null
          updated_at?: string
          valid_from?: string | null
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agreements_insurer_id_fkey"
            columns: ["insurer_id"]
            isOneToOne: false
            referencedRelation: "insurers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agreements_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_bench_campaigns: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          model_a: string | null
          model_b: string | null
          name: string
          notes: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          model_a?: string | null
          model_b?: string | null
          name: string
          notes?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          model_a?: string | null
          model_b?: string | null
          name?: string
          notes?: string | null
        }
        Relationships: []
      }
      ai_bench_runs: {
        Row: {
          ai_calls: number | null
          ai_ms: number | null
          cache_hit: boolean
          created_at: string
          credits: number | null
          doc_kind: string | null
          failure_reason: string | null
          http_status: number | null
          id: string
          media_ms: number | null
          model: string
          parse_ms: number | null
          parsed: Json | null
          prompt_hash: string | null
          prompt_text: string | null
          prompt_version: string | null
          raw_text: string | null
          route: string | null
          schema_version: string | null
          server_ms: number | null
          started_at: string | null
          success: boolean
          test_id: string
          tokens_in: number | null
          tokens_out: number | null
          total_ms: number | null
          variant: string
        }
        ComputedFields: never
        Insert: {
          ai_calls?: number | null
          ai_ms?: number | null
          cache_hit?: boolean
          created_at?: string
          credits?: number | null
          doc_kind?: string | null
          failure_reason?: string | null
          http_status?: number | null
          id?: string
          media_ms?: number | null
          model: string
          parse_ms?: number | null
          parsed?: Json | null
          prompt_hash?: string | null
          prompt_text?: string | null
          prompt_version?: string | null
          raw_text?: string | null
          route?: string | null
          schema_version?: string | null
          server_ms?: number | null
          started_at?: string | null
          success?: boolean
          test_id: string
          tokens_in?: number | null
          tokens_out?: number | null
          total_ms?: number | null
          variant: string
        }
        Update: {
          ai_calls?: number | null
          ai_ms?: number | null
          cache_hit?: boolean
          created_at?: string
          credits?: number | null
          doc_kind?: string | null
          failure_reason?: string | null
          http_status?: number | null
          id?: string
          media_ms?: number | null
          model?: string
          parse_ms?: number | null
          parsed?: Json | null
          prompt_hash?: string | null
          prompt_text?: string | null
          prompt_version?: string | null
          raw_text?: string | null
          route?: string | null
          schema_version?: string | null
          server_ms?: number | null
          started_at?: string | null
          success?: boolean
          test_id?: string
          tokens_in?: number | null
          tokens_out?: number | null
          total_ms?: number | null
          variant?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_bench_runs_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "ai_bench_tests"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_bench_settings: {
        Row: {
          candidate_model: string
          daily_credits: number
          id: boolean
          max_credits_per_test: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          candidate_model?: string
          daily_credits?: number
          id?: boolean
          max_credits_per_test?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          candidate_model?: string
          daily_credits?: number
          id?: boolean
          max_credits_per_test?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      ai_bench_tests: {
        Row: {
          app_version: string | null
          campaign_id: string
          corrected_kind: string | null
          created_at: string
          created_by: string | null
          detected_kind: string | null
          expected: Json | null
          file_name: string
          id: string
          kind_confidence: number | null
          kind_source: string | null
          local_text_chars: number | null
          mime: string | null
          page_count: number | null
          photo_count: number
          scores: Json | null
          sha256: string
          storage_paths: string[]
          timings: Json | null
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          campaign_id: string
          corrected_kind?: string | null
          created_at?: string
          created_by?: string | null
          detected_kind?: string | null
          expected?: Json | null
          file_name: string
          id?: string
          kind_confidence?: number | null
          kind_source?: string | null
          local_text_chars?: number | null
          mime?: string | null
          page_count?: number | null
          photo_count?: number
          scores?: Json | null
          sha256: string
          storage_paths?: string[]
          timings?: Json | null
        }
        Update: {
          app_version?: string | null
          campaign_id?: string
          corrected_kind?: string | null
          created_at?: string
          created_by?: string | null
          detected_kind?: string | null
          expected?: Json | null
          file_name?: string
          id?: string
          kind_confidence?: number | null
          kind_source?: string | null
          local_text_chars?: number | null
          mime?: string | null
          page_count?: number | null
          photo_count?: number
          scores?: Json | null
          sha256?: string
          storage_paths?: string[]
          timings?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_bench_tests_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "ai_bench_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_budget_settings: {
        Row: {
          daily_credits: number
          fallback_ai_enabled: boolean
          id: string
          max_credits_per_operation: number
          monthly_credits: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          daily_credits?: number
          fallback_ai_enabled?: boolean
          id?: string
          max_credits_per_operation?: number
          monthly_credits?: number
          updated_at?: string
        }
        Update: {
          daily_credits?: number
          fallback_ai_enabled?: boolean
          id?: string
          max_credits_per_operation?: number
          monthly_credits?: number
          updated_at?: string
        }
        Relationships: []
      }
      ai_cache: {
        Row: {
          content: string
          created_at: string
          feature: string
          fingerprint: string
          hits: number
          last_used_at: string
          model: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          feature: string
          fingerprint: string
          hits?: number
          last_used_at?: string
          model: string
        }
        Update: {
          content?: string
          created_at?: string
          feature?: string
          fingerprint?: string
          hits?: number
          last_used_at?: string
          model?: string
        }
        Relationships: []
      }
      ai_corrections: {
        Row: {
          ai_confidence: string | null
          ai_result: Json | null
          context: string | null
          corrected: boolean
          created_at: string
          final_result: Json | null
          human_result: Json | null
          id: string
          media_id: string | null
          module: string
          plate: string | null
          ref_vehicle_id: string | null
          source_id: string | null
          subject: string
          user_id: string | null
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          ai_confidence?: string | null
          ai_result?: Json | null
          context?: string | null
          corrected?: boolean
          created_at?: string
          final_result?: Json | null
          human_result?: Json | null
          id?: string
          media_id?: string | null
          module: string
          plate?: string | null
          ref_vehicle_id?: string | null
          source_id?: string | null
          subject: string
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          ai_confidence?: string | null
          ai_result?: Json | null
          context?: string | null
          corrected?: boolean
          created_at?: string
          final_result?: Json | null
          human_result?: Json | null
          id?: string
          media_id?: string | null
          module?: string
          plate?: string | null
          ref_vehicle_id?: string | null
          source_id?: string | null
          subject?: string
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: []
      }
      ai_usage_log: {
        Row: {
          blocked_reason: string | null
          cache_hit: boolean
          calls: number
          created_at: string
          duration_ms: number | null
          entity: string | null
          estimated_credits: number
          feature: string
          fingerprint: string | null
          http_status: number | null
          id: string
          model: string | null
          provider: string
          retries: number
          route: string | null
          site_id: string | null
          success: boolean
          tokens_in: number | null
          tokens_out: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          blocked_reason?: string | null
          cache_hit?: boolean
          calls?: number
          created_at?: string
          duration_ms?: number | null
          entity?: string | null
          estimated_credits?: number
          feature: string
          fingerprint?: string | null
          http_status?: number | null
          id?: string
          model?: string | null
          provider?: string
          retries?: number
          route?: string | null
          site_id?: string | null
          success?: boolean
          tokens_in?: number | null
          tokens_out?: number | null
          user_id?: string | null
        }
        Update: {
          blocked_reason?: string | null
          cache_hit?: boolean
          calls?: number
          created_at?: string
          duration_ms?: number | null
          entity?: string | null
          estimated_credits?: number
          feature?: string
          fingerprint?: string | null
          http_status?: number | null
          id?: string
          model?: string | null
          provider?: string
          retries?: number
          route?: string | null
          site_id?: string | null
          success?: boolean
          tokens_in?: number | null
          tokens_out?: number | null
          user_id?: string | null
        }
        Relationships: []
      }
      api_settings: {
        Row: {
          active: boolean
          category: string
          created_at: string
          endpoint: string | null
          id: string
          key_hint: string | null
          label: string
          last_test_at: string | null
          last_test_message: string | null
          last_test_ok: boolean | null
          secret_name: string | null
          service: string
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category?: string
          created_at?: string
          endpoint?: string | null
          id?: string
          key_hint?: string | null
          label: string
          last_test_at?: string | null
          last_test_message?: string | null
          last_test_ok?: boolean | null
          secret_name?: string | null
          service: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active?: boolean
          category?: string
          created_at?: string
          endpoint?: string | null
          id?: string
          key_hint?: string | null
          label?: string
          last_test_at?: string | null
          last_test_message?: string | null
          last_test_ok?: boolean | null
          secret_name?: string | null
          service?: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      automation_jobs: {
        Row: {
          created_at: string
          description: string | null
          enabled: boolean
          id: string
          job_key: string
          label: string
          last_message: string | null
          last_run_at: string | null
          last_status: string | null
          schedule: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          id?: string
          job_key: string
          label: string
          last_message?: string | null
          last_run_at?: string | null
          last_status?: string | null
          schedule?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          id?: string
          job_key?: string
          label?: string
          last_message?: string | null
          last_run_at?: string | null
          last_status?: string | null
          schedule?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      automation_runs: {
        Row: {
          created_at: string
          details: Json | null
          finished_at: string | null
          id: string
          job_id: string | null
          message: string | null
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: Json | null
          finished_at?: string | null
          id?: string
          job_id?: string | null
          message?: string | null
          started_at?: string
          status?: string
        }
        Update: {
          created_at?: string
          details?: Json | null
          finished_at?: string | null
          id?: string
          job_id?: string | null
          message?: string | null
          started_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_runs_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "automation_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      bodyshop_cases: {
        Row: {
          agreement_id: string | null
          amount_depreciation_expected: number | null
          amount_depreciation_received: number | null
          amount_franchise_expected: number | null
          amount_franchise_received: number | null
          amount_insurer_expected: number | null
          amount_insurer_received: number | null
          amount_other_expected: number | null
          amount_other_received: number | null
          amount_total_ht: number | null
          amount_total_ttc: number | null
          amount_vat_expected: number | null
          amount_vat_received: number | null
          appointment_at: string | null
          blocker: string | null
          case_state: string
          claim_number: string | null
          client_id: string | null
          closed_at: string | null
          comments: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          customer_account: string | null
          customer_address: string | null
          customer_email: string | null
          customer_id: string | null
          customer_name: string | null
          customer_phone: string | null
          depreciation: number | null
          entry_at: string | null
          expected_return_at: string | null
          expert_firm_id: string | null
          expert_id: string | null
          franchise: number | null
          id: string
          insurer_id: string | null
          is_hail: boolean
          is_vge: boolean
          mission_date: string
          mission_number: string | null
          mission_origin: string
          next_action: string | null
          or_number: string | null
          payer: string | null
          physical_state: string
          plate: string | null
          ref_vehicle_id: string | null
          repair_order_id: string | null
          site_id: string | null
          subcontract_expected_at: string | null
          subcontract_notes: string | null
          subcontract_returned_at: string | null
          subcontract_sent_at: string | null
          subcontractor: string | null
          updated_at: string
          vat_rate: number | null
          vehicle_id: string | null
          vehicle_label: string | null
          vin: string | null
          work_location: string
        }
        ComputedFields: never
        Insert: {
          agreement_id?: string | null
          amount_depreciation_expected?: number | null
          amount_depreciation_received?: number | null
          amount_franchise_expected?: number | null
          amount_franchise_received?: number | null
          amount_insurer_expected?: number | null
          amount_insurer_received?: number | null
          amount_other_expected?: number | null
          amount_other_received?: number | null
          amount_total_ht?: number | null
          amount_total_ttc?: number | null
          amount_vat_expected?: number | null
          amount_vat_received?: number | null
          appointment_at?: string | null
          blocker?: string | null
          case_state?: string
          claim_number?: string | null
          client_id?: string | null
          closed_at?: string | null
          comments?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          customer_account?: string | null
          customer_address?: string | null
          customer_email?: string | null
          customer_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          depreciation?: number | null
          entry_at?: string | null
          expected_return_at?: string | null
          expert_firm_id?: string | null
          expert_id?: string | null
          franchise?: number | null
          id?: string
          insurer_id?: string | null
          is_hail?: boolean
          is_vge?: boolean
          mission_date?: string
          mission_number?: string | null
          mission_origin?: string
          next_action?: string | null
          or_number?: string | null
          payer?: string | null
          physical_state?: string
          plate?: string | null
          ref_vehicle_id?: string | null
          repair_order_id?: string | null
          site_id?: string | null
          subcontract_expected_at?: string | null
          subcontract_notes?: string | null
          subcontract_returned_at?: string | null
          subcontract_sent_at?: string | null
          subcontractor?: string | null
          updated_at?: string
          vat_rate?: number | null
          vehicle_id?: string | null
          vehicle_label?: string | null
          vin?: string | null
          work_location?: string
        }
        Update: {
          agreement_id?: string | null
          amount_depreciation_expected?: number | null
          amount_depreciation_received?: number | null
          amount_franchise_expected?: number | null
          amount_franchise_received?: number | null
          amount_insurer_expected?: number | null
          amount_insurer_received?: number | null
          amount_other_expected?: number | null
          amount_other_received?: number | null
          amount_total_ht?: number | null
          amount_total_ttc?: number | null
          amount_vat_expected?: number | null
          amount_vat_received?: number | null
          appointment_at?: string | null
          blocker?: string | null
          case_state?: string
          claim_number?: string | null
          client_id?: string | null
          closed_at?: string | null
          comments?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          customer_account?: string | null
          customer_address?: string | null
          customer_email?: string | null
          customer_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          depreciation?: number | null
          entry_at?: string | null
          expected_return_at?: string | null
          expert_firm_id?: string | null
          expert_id?: string | null
          franchise?: number | null
          id?: string
          insurer_id?: string | null
          is_hail?: boolean
          is_vge?: boolean
          mission_date?: string
          mission_number?: string | null
          mission_origin?: string
          next_action?: string | null
          or_number?: string | null
          payer?: string | null
          physical_state?: string
          plate?: string | null
          ref_vehicle_id?: string | null
          repair_order_id?: string | null
          site_id?: string | null
          subcontract_expected_at?: string | null
          subcontract_notes?: string | null
          subcontract_returned_at?: string | null
          subcontract_sent_at?: string | null
          subcontractor?: string | null
          updated_at?: string
          vat_rate?: number | null
          vehicle_id?: string | null
          vehicle_label?: string | null
          vin?: string | null
          work_location?: string
        }
        Relationships: [
          {
            foreignKeyName: "bodyshop_cases_agreement_id_fkey"
            columns: ["agreement_id"]
            isOneToOne: false
            referencedRelation: "agreements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bodyshop_cases_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bodyshop_cases_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bodyshop_cases_expert_firm_id_fkey"
            columns: ["expert_firm_id"]
            isOneToOne: false
            referencedRelation: "expert_firms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bodyshop_cases_expert_id_fkey"
            columns: ["expert_id"]
            isOneToOne: false
            referencedRelation: "experts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bodyshop_cases_insurer_id_fkey"
            columns: ["insurer_id"]
            isOneToOne: false
            referencedRelation: "insurers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bodyshop_cases_ref_vehicle_id_fkey"
            columns: ["ref_vehicle_id"]
            isOneToOne: false
            referencedRelation: "ref_vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bodyshop_cases_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bodyshop_cases_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bodyshop_cases_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      bodyshop_communications: {
        Row: {
          body: string | null
          case_id: string
          channel: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          error_message: string | null
          id: string
          recipient: string | null
          sent_at: string | null
          status: string
          subject: string | null
          template_key: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          case_id: string
          channel?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          error_message?: string | null
          id?: string
          recipient?: string | null
          sent_at?: string | null
          status?: string
          subject?: string | null
          template_key?: string | null
        }
        Update: {
          body?: string | null
          case_id?: string
          channel?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          error_message?: string | null
          id?: string
          recipient?: string | null
          sent_at?: string | null
          status?: string
          subject?: string | null
          template_key?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bodyshop_communications_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "bodyshop_cases"
            referencedColumns: ["id"]
          },
        ]
      }
      bodyshop_documents: {
        Row: {
          analysis: Json | null
          analysis_status: string
          case_id: string
          category: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          doc_type: string
          file_name: string | null
          file_size: number | null
          id: string
          label: string | null
          mime_type: string | null
          origin: string | null
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          analysis?: Json | null
          analysis_status?: string
          case_id: string
          category?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          doc_type?: string
          file_name?: string | null
          file_size?: number | null
          id?: string
          label?: string | null
          mime_type?: string | null
          origin?: string | null
          storage_path: string
        }
        Update: {
          analysis?: Json | null
          analysis_status?: string
          case_id?: string
          category?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          doc_type?: string
          file_name?: string | null
          file_size?: number | null
          id?: string
          label?: string | null
          mime_type?: string | null
          origin?: string | null
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "bodyshop_documents_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "bodyshop_cases"
            referencedColumns: ["id"]
          },
        ]
      }
      bodyshop_events: {
        Row: {
          case_id: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          detail: string | null
          id: string
          kind: string
          label: string
          occurred_at: string
          source: string
        }
        ComputedFields: never
        Insert: {
          case_id: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          detail?: string | null
          id?: string
          kind: string
          label: string
          occurred_at?: string
          source?: string
        }
        Update: {
          case_id?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          detail?: string | null
          id?: string
          kind?: string
          label?: string
          occurred_at?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "bodyshop_events_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "bodyshop_cases"
            referencedColumns: ["id"]
          },
        ]
      }
      bodyshop_parts: {
        Row: {
          case_id: string
          created_at: string
          id: string
          is_deposit: boolean
          label: string
          notes: string | null
          ordered_at: string | null
          quantity: number
          received_at: string | null
          reference: string | null
          status: string
          supplier_id: string | null
          unit_price: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          case_id: string
          created_at?: string
          id?: string
          is_deposit?: boolean
          label: string
          notes?: string | null
          ordered_at?: string | null
          quantity?: number
          received_at?: string | null
          reference?: string | null
          status?: string
          supplier_id?: string | null
          unit_price?: number | null
          updated_at?: string
        }
        Update: {
          case_id?: string
          created_at?: string
          id?: string
          is_deposit?: boolean
          label?: string
          notes?: string | null
          ordered_at?: string | null
          quantity?: number
          received_at?: string | null
          reference?: string | null
          status?: string
          supplier_id?: string | null
          unit_price?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bodyshop_parts_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "bodyshop_cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bodyshop_parts_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      bodyshop_payments: {
        Row: {
          amount: number
          case_id: string
          created_at: string
          id: string
          kind: string
          notes: string | null
          received_at: string | null
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          case_id: string
          created_at?: string
          id?: string
          kind: string
          notes?: string | null
          received_at?: string | null
          reference?: string | null
        }
        Update: {
          amount?: number
          case_id?: string
          created_at?: string
          id?: string
          kind?: string
          notes?: string | null
          received_at?: string | null
          reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bodyshop_payments_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "bodyshop_cases"
            referencedColumns: ["id"]
          },
        ]
      }
      bodyshop_supplements: {
        Row: {
          case_id: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          delay_impact_days: number | null
          description: string | null
          id: string
          photos: string[]
          responded_at: string | null
          response: string | null
          sent_at: string | null
          sent_to: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          case_id: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          delay_impact_days?: number | null
          description?: string | null
          id?: string
          photos?: string[]
          responded_at?: string | null
          response?: string | null
          sent_at?: string | null
          sent_to?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          case_id?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          delay_impact_days?: number | null
          description?: string | null
          id?: string
          photos?: string[]
          responded_at?: string | null
          response?: string | null
          sent_at?: string | null
          sent_to?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bodyshop_supplements_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "bodyshop_cases"
            referencedColumns: ["id"]
          },
        ]
      }
      bodyshop_tasks: {
        Row: {
          case_id: string
          created_at: string
          detail: string | null
          done: boolean
          done_at: string | null
          done_by: string | null
          due_date: string | null
          id: string
          label: string
          origin: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          case_id: string
          created_at?: string
          detail?: string | null
          done?: boolean
          done_at?: string | null
          done_by?: string | null
          due_date?: string | null
          id?: string
          label: string
          origin?: string
          updated_at?: string
        }
        Update: {
          case_id?: string
          created_at?: string
          detail?: string | null
          done?: boolean
          done_at?: string | null
          done_by?: string | null
          due_date?: string | null
          id?: string
          label?: string
          origin?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bodyshop_tasks_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "bodyshop_cases"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          account_number: string | null
          address: string | null
          address_extra: string | null
          city: string | null
          created_at: string
          email: string | null
          first_name: string | null
          id: string
          last_name: string | null
          mobile: string | null
          phone: string | null
          postal_code: string | null
        }
        ComputedFields: never
        Insert: {
          account_number?: string | null
          address?: string | null
          address_extra?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          mobile?: string | null
          phone?: string | null
          postal_code?: string | null
        }
        Update: {
          account_number?: string | null
          address?: string | null
          address_extra?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          mobile?: string | null
          phone?: string | null
          postal_code?: string | null
        }
        Relationships: []
      }
      commercial_settings: {
        Row: {
          ai_severity_level: string
          id: string
          margin_pct: number
          min_margin_ht: number
          tire_depth_good_mm: number
          tire_depth_legal_mm: number
          tire_depth_soon_mm: number
          tire_mount_price_ht: number
          tire_provider_last_ok_at: string | null
          tire_provider_message: string | null
          tire_provider_status: string | null
          tire_supplier: string
          tire_supplier_configured: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_severity_level?: string
          id?: string
          margin_pct?: number
          min_margin_ht?: number
          tire_depth_good_mm?: number
          tire_depth_legal_mm?: number
          tire_depth_soon_mm?: number
          tire_mount_price_ht?: number
          tire_provider_last_ok_at?: string | null
          tire_provider_message?: string | null
          tire_provider_status?: string | null
          tire_supplier?: string
          tire_supplier_configured?: boolean
          updated_at?: string
        }
        Update: {
          ai_severity_level?: string
          id?: string
          margin_pct?: number
          min_margin_ht?: number
          tire_depth_good_mm?: number
          tire_depth_legal_mm?: number
          tire_depth_soon_mm?: number
          tire_mount_price_ht?: number
          tire_provider_last_ok_at?: string | null
          tire_provider_message?: string | null
          tire_provider_status?: string | null
          tire_supplier?: string
          tire_supplier_configured?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      communication_settings: {
        Row: {
          created_at: string
          gbp_url: string | null
          monthly_budget: number | null
          radius_km: number | null
          site_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          gbp_url?: string | null
          monthly_budget?: number | null
          radius_km?: number | null
          site_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          gbp_url?: string | null
          monthly_budget?: number | null
          radius_km?: number | null
          site_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "communication_settings_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: true
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_note_lines: {
        Row: {
          amount: number | null
          created_at: string
          credit_note_id: string
          id: string
          label: string | null
          matched: boolean
          quantity: number | null
          reference: string | null
          return_line_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string
          credit_note_id: string
          id?: string
          label?: string | null
          matched?: boolean
          quantity?: number | null
          reference?: string | null
          return_line_id?: string | null
        }
        Update: {
          amount?: number | null
          created_at?: string
          credit_note_id?: string
          id?: string
          label?: string | null
          matched?: boolean
          quantity?: number | null
          reference?: string | null
          return_line_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "credit_note_lines_credit_note_id_fkey"
            columns: ["credit_note_id"]
            isOneToOne: false
            referencedRelation: "credit_notes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_note_lines_return_line_id_fkey"
            columns: ["return_line_id"]
            isOneToOne: false
            referencedRelation: "part_return_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_notes: {
        Row: {
          analysis: Json | null
          created_at: string
          created_by: string | null
          credit_date: string | null
          id: string
          number: string | null
          status: string
          storage_path: string | null
          supplier_id: string | null
          total_amount: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          analysis?: Json | null
          created_at?: string
          created_by?: string | null
          credit_date?: string | null
          id?: string
          number?: string | null
          status?: string
          storage_path?: string | null
          supplier_id?: string | null
          total_amount?: number | null
          updated_at?: string
        }
        Update: {
          analysis?: Json | null
          created_at?: string
          created_by?: string | null
          credit_date?: string | null
          id?: string
          number?: string | null
          status?: string
          storage_path?: string | null
          supplier_id?: string | null
          total_amount?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_notes_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_request_events: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          created_at: string
          id: string
          kind: string
          message: string | null
          request_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          id?: string
          kind: string
          message?: string | null
          request_id: string
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          id?: string
          kind?: string
          message?: string | null
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_request_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "crm_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_requests: {
        Row: {
          assignee_id: string | null
          assignee_name: string | null
          body: string | null
          channel: string
          closed_at: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          due_at: string | null
          escalation_level: number
          id: string
          last_action_at: string
          outcome: string | null
          outcome_note: string | null
          plate: string | null
          priority: string
          reference: string | null
          site_id: string | null
          status: string
          subject: string
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          assignee_name?: string | null
          body?: string | null
          channel?: string
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          due_at?: string | null
          escalation_level?: number
          id?: string
          last_action_at?: string
          outcome?: string | null
          outcome_note?: string | null
          plate?: string | null
          priority?: string
          reference?: string | null
          site_id?: string | null
          status?: string
          subject: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          assignee_id?: string | null
          assignee_name?: string | null
          body?: string | null
          channel?: string
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          due_at?: string | null
          escalation_level?: number
          id?: string
          last_action_at?: string
          outcome?: string | null
          outcome_note?: string | null
          plate?: string | null
          priority?: string
          reference?: string | null
          site_id?: string | null
          status?: string
          subject?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_requests_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_requests_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_addresses: {
        Row: {
          active: boolean
          address_line_1: string | null
          address_line_2: string | null
          address_line_3: string | null
          city: string | null
          country: string | null
          created_at: string
          customer_id: string
          id: string
          postal_code: string | null
          source: string
          source_import_id: string | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          address_line_1?: string | null
          address_line_2?: string | null
          address_line_3?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          customer_id: string
          id?: string
          postal_code?: string | null
          source?: string
          source_import_id?: string | null
          type?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          address_line_1?: string | null
          address_line_2?: string | null
          address_line_3?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          customer_id?: string
          id?: string
          postal_code?: string | null
          source?: string
          source_import_id?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_addresses_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_addresses_source_import_id_fkey"
            columns: ["source_import_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_consents: {
        Row: {
          allowed: boolean | null
          channel: string
          created_at: string
          customer_id: string
          id: string
          raw_value: string | null
          source: string
          source_import_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allowed?: boolean | null
          channel: string
          created_at?: string
          customer_id: string
          id?: string
          raw_value?: string | null
          source?: string
          source_import_id?: string | null
          updated_at?: string
        }
        Update: {
          allowed?: boolean | null
          channel?: string
          created_at?: string
          customer_id?: string
          id?: string
          raw_value?: string | null
          source?: string
          source_import_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_consents_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_consents_source_import_id_fkey"
            columns: ["source_import_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_contacts: {
        Row: {
          active: boolean
          created_at: string
          customer_id: string
          id: string
          is_primary: boolean
          normalized_value: string | null
          source: string
          source_import_id: string | null
          type: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          customer_id: string
          id?: string
          is_primary?: boolean
          normalized_value?: string | null
          source?: string
          source_import_id?: string | null
          type: string
          updated_at?: string
          value: string
        }
        Update: {
          active?: boolean
          created_at?: string
          customer_id?: string
          id?: string
          is_primary?: boolean
          normalized_value?: string | null
          source?: string
          source_import_id?: string | null
          type?: string
          updated_at?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_contacts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_contacts_source_import_id_fkey"
            columns: ["source_import_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_vehicle_relations: {
        Row: {
          active: boolean
          created_at: string
          customer_id: string
          end_date: string | null
          id: string
          import_id: string | null
          relationship_type: string
          source: string
          start_date: string | null
          updated_at: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          customer_id: string
          end_date?: string | null
          id?: string
          import_id?: string | null
          relationship_type?: string
          source?: string
          start_date?: string | null
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          customer_id?: string
          end_date?: string | null
          id?: string
          import_id?: string | null
          relationship_type?: string
          source?: string
          start_date?: string | null
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_vehicle_relations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_vehicle_relations_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_vehicle_relations_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "ref_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          civility: string | null
          company_name: string | null
          company_normalized: string | null
          created_at: string
          customer_type: string
          first_name: string | null
          first_name_normalized: string | null
          id: string
          import_id: string | null
          last_name: string | null
          last_name_normalized: string | null
          notes: string | null
          siren: string | null
          siret: string | null
          site_id: string | null
          source_customer_id: string | null
          source_system: string
          updated_at: string
          vat_number: string | null
        }
        ComputedFields: never
        Insert: {
          civility?: string | null
          company_name?: string | null
          company_normalized?: string | null
          created_at?: string
          customer_type?: string
          first_name?: string | null
          first_name_normalized?: string | null
          id?: string
          import_id?: string | null
          last_name?: string | null
          last_name_normalized?: string | null
          notes?: string | null
          siren?: string | null
          siret?: string | null
          site_id?: string | null
          source_customer_id?: string | null
          source_system?: string
          updated_at?: string
          vat_number?: string | null
        }
        Update: {
          civility?: string | null
          company_name?: string | null
          company_normalized?: string | null
          created_at?: string
          customer_type?: string
          first_name?: string | null
          first_name_normalized?: string | null
          id?: string
          import_id?: string | null
          last_name?: string | null
          last_name_normalized?: string | null
          notes?: string | null
          siren?: string | null
          siret?: string | null
          site_id?: string | null
          source_customer_id?: string | null
          source_system?: string
          updated_at?: string
          vat_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      darva_flows: {
        Row: {
          amount: number | null
          case_id: string | null
          claim_ref: string | null
          created_at: string
          created_by: string | null
          direction: string
          id: string
          insurer: string | null
          message_type: string
          notes: string | null
          occurred_at: string
          plate: string | null
          reference: string | null
          site_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          case_id?: string | null
          claim_ref?: string | null
          created_at?: string
          created_by?: string | null
          direction?: string
          id?: string
          insurer?: string | null
          message_type?: string
          notes?: string | null
          occurred_at?: string
          plate?: string | null
          reference?: string | null
          site_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number | null
          case_id?: string | null
          claim_ref?: string | null
          created_at?: string
          created_by?: string | null
          direction?: string
          id?: string
          insurer?: string | null
          message_type?: string
          notes?: string | null
          occurred_at?: string
          plate?: string | null
          reference?: string | null
          site_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "darva_flows_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "bodyshop_cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "darva_flows_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      dms_update_proposals: {
        Row: {
          created_at: string
          field: string
          id: string
          inspection_id: string | null
          new_value: string | null
          old_value: string | null
          status: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          field: string
          id?: string
          inspection_id?: string | null
          new_value?: string | null
          old_value?: string | null
          status?: string
          vehicle_id: string
        }
        Update: {
          created_at?: string
          field?: string
          id?: string
          inspection_id?: string | null
          new_value?: string | null
          old_value?: string | null
          status?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dms_update_proposals_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "vehicle_inspections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dms_update_proposals_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      email_accounts: {
        Row: {
          address: string
          backfill_complete: boolean
          backfill_page_token: string | null
          created_at: string
          gmail_connected: boolean
          history_id: string | null
          id: string
          label: string | null
          last_error: string | null
          last_message_at: string | null
          last_sync_at: string | null
          last_sync_count: number
          provider: string
          quota_cooldown_until: string | null
          quota_strikes: number
          site_id: string | null
          status: string
          sync_cursor: string | null
          sync_engine_version: number
          sync_lease_token: string | null
          sync_lease_until: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          address: string
          backfill_complete?: boolean
          backfill_page_token?: string | null
          created_at?: string
          gmail_connected?: boolean
          history_id?: string | null
          id?: string
          label?: string | null
          last_error?: string | null
          last_message_at?: string | null
          last_sync_at?: string | null
          last_sync_count?: number
          provider?: string
          quota_cooldown_until?: string | null
          quota_strikes?: number
          site_id?: string | null
          status?: string
          sync_cursor?: string | null
          sync_engine_version?: number
          sync_lease_token?: string | null
          sync_lease_until?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          address?: string
          backfill_complete?: boolean
          backfill_page_token?: string | null
          created_at?: string
          gmail_connected?: boolean
          history_id?: string | null
          id?: string
          label?: string | null
          last_error?: string | null
          last_message_at?: string | null
          last_sync_at?: string | null
          last_sync_count?: number
          provider?: string
          quota_cooldown_until?: string | null
          quota_strikes?: number
          site_id?: string | null
          status?: string
          sync_cursor?: string | null
          sync_engine_version?: number
          sync_lease_token?: string | null
          sync_lease_until?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_accounts_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      email_attachments: {
        Row: {
          created_at: string
          email_id: string
          filename: string
          gmail_attachment_id: string | null
          id: string
          mime_type: string | null
          size_bytes: number | null
          storage_path: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_id: string
          filename: string
          gmail_attachment_id?: string | null
          id?: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path?: string | null
        }
        Update: {
          created_at?: string
          email_id?: string
          filename?: string
          gmail_attachment_id?: string | null
          id?: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_attachments_email_id_fkey"
            columns: ["email_id"]
            isOneToOne: false
            referencedRelation: "emails"
            referencedColumns: ["id"]
          },
        ]
      }
      email_logs: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          inspection_id: string | null
          kind: string
          provider_id: string | null
          recipient: string
          status: string
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          inspection_id?: string | null
          kind?: string
          provider_id?: string | null
          recipient: string
          status?: string
          subject?: string | null
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          inspection_id?: string | null
          kind?: string
          provider_id?: string | null
          recipient?: string
          status?: string
          subject?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_logs_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "vehicle_inspections"
            referencedColumns: ["id"]
          },
        ]
      }
      email_oauth_tokens: {
        Row: {
          access_token: string | null
          account_id: string
          created_at: string
          expires_at: string | null
          id: string
          provider: string
          refresh_token: string | null
          scope: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          account_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          provider?: string
          refresh_token?: string | null
          scope?: string | null
          updated_at?: string
        }
        Update: {
          access_token?: string | null
          account_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          provider?: string
          refresh_token?: string | null
          scope?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_oauth_tokens_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "email_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      email_receipts: {
        Row: {
          account_id: string | null
          created_at: string
          email_id: string
          gmail_message_id: string | null
          id: string
          mailbox_address: string
          person_name: string | null
          received_at: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          created_at?: string
          email_id: string
          gmail_message_id?: string | null
          id?: string
          mailbox_address: string
          person_name?: string | null
          received_at?: string
        }
        Update: {
          account_id?: string | null
          created_at?: string
          email_id?: string
          gmail_message_id?: string | null
          id?: string
          mailbox_address?: string
          person_name?: string | null
          received_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_receipts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "email_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_receipts_email_id_fkey"
            columns: ["email_id"]
            isOneToOne: false
            referencedRelation: "emails"
            referencedColumns: ["id"]
          },
        ]
      }
      email_rules: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          match_type: string
          match_value: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          match_type: string
          match_value: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          match_type?: string
          match_value?: string
          updated_at?: string
        }
        Relationships: []
      }
      emails: {
        Row: {
          action_required: boolean
          body_html: string | null
          body_text: string | null
          category: string
          category_confidence: number
          category_source: string
          cc_addresses: string[]
          client_id: string | null
          created_at: string
          detected_plate: string | null
          due_at: string | null
          expires_at: string | null
          fingerprint: string
          from_address: string
          from_name: string | null
          gmail_thread_id: string | null
          has_attachments: boolean
          human_required: boolean
          id: string
          importance: string
          kind: string
          link_status: string
          rfc_message_id: string | null
          sent_at: string
          services: string[]
          site_id: string | null
          snippet: string | null
          subject: string | null
          thread_key: string | null
          to_addresses: string[]
          triage_confidence: string
          triage_reason: string | null
          triage_status: string
          updated_at: string
          urgency: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          action_required?: boolean
          body_html?: string | null
          body_text?: string | null
          category?: string
          category_confidence?: number
          category_source?: string
          cc_addresses?: string[]
          client_id?: string | null
          created_at?: string
          detected_plate?: string | null
          due_at?: string | null
          expires_at?: string | null
          fingerprint: string
          from_address: string
          from_name?: string | null
          gmail_thread_id?: string | null
          has_attachments?: boolean
          human_required?: boolean
          id?: string
          importance?: string
          kind?: string
          link_status?: string
          rfc_message_id?: string | null
          sent_at: string
          services?: string[]
          site_id?: string | null
          snippet?: string | null
          subject?: string | null
          thread_key?: string | null
          to_addresses?: string[]
          triage_confidence?: string
          triage_reason?: string | null
          triage_status?: string
          updated_at?: string
          urgency?: string
          vehicle_id?: string | null
        }
        Update: {
          action_required?: boolean
          body_html?: string | null
          body_text?: string | null
          category?: string
          category_confidence?: number
          category_source?: string
          cc_addresses?: string[]
          client_id?: string | null
          created_at?: string
          detected_plate?: string | null
          due_at?: string | null
          expires_at?: string | null
          fingerprint?: string
          from_address?: string
          from_name?: string | null
          gmail_thread_id?: string | null
          has_attachments?: boolean
          human_required?: boolean
          id?: string
          importance?: string
          kind?: string
          link_status?: string
          rfc_message_id?: string | null
          sent_at?: string
          services?: string[]
          site_id?: string | null
          snippet?: string | null
          subject?: string | null
          thread_key?: string | null
          to_addresses?: string[]
          triage_confidence?: string
          triage_reason?: string | null
          triage_status?: string
          updated_at?: string
          urgency?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emails_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emails_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emails_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_notes: {
        Row: {
          account_other: string | null
          account_ref: string | null
          accounted_at: string | null
          accounted_by_name: string | null
          accounting_email: string | null
          accounting_instruction: string | null
          amount_ttc: number
          archived_at: string | null
          archived_by: string | null
          archived_by_name: string | null
          cancelled_at: string | null
          category: string
          correction_reason: string | null
          created_at: string
          employee_notified_at: string | null
          exported_at: string | null
          id: string
          merchant: string | null
          notes: string | null
          payment_method: string
          purpose: string | null
          receipt_mime: string | null
          receipt_path: string | null
          reconciled_at: string | null
          reconciled_by_name: string | null
          reject_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          send_error: string | null
          send_status: string | null
          sent_at: string | null
          settled_at: string | null
          settled_by_name: string | null
          site_id: string | null
          spent_on: string
          status: string
          submitted_at: string | null
          updated_at: string
          user_id: string
          user_name: string | null
          validated_at: string | null
          validated_by: string | null
          validated_by_name: string | null
          validated_pdf_path: string | null
          vat_amount: number | null
          vat_rate: number | null
        }
        ComputedFields: never
        Insert: {
          account_other?: string | null
          account_ref?: string | null
          accounted_at?: string | null
          accounted_by_name?: string | null
          accounting_email?: string | null
          accounting_instruction?: string | null
          amount_ttc?: number
          archived_at?: string | null
          archived_by?: string | null
          archived_by_name?: string | null
          cancelled_at?: string | null
          category?: string
          correction_reason?: string | null
          created_at?: string
          employee_notified_at?: string | null
          exported_at?: string | null
          id?: string
          merchant?: string | null
          notes?: string | null
          payment_method?: string
          purpose?: string | null
          receipt_mime?: string | null
          receipt_path?: string | null
          reconciled_at?: string | null
          reconciled_by_name?: string | null
          reject_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          send_error?: string | null
          send_status?: string | null
          sent_at?: string | null
          settled_at?: string | null
          settled_by_name?: string | null
          site_id?: string | null
          spent_on?: string
          status?: string
          submitted_at?: string | null
          updated_at?: string
          user_id: string
          user_name?: string | null
          validated_at?: string | null
          validated_by?: string | null
          validated_by_name?: string | null
          validated_pdf_path?: string | null
          vat_amount?: number | null
          vat_rate?: number | null
        }
        Update: {
          account_other?: string | null
          account_ref?: string | null
          accounted_at?: string | null
          accounted_by_name?: string | null
          accounting_email?: string | null
          accounting_instruction?: string | null
          amount_ttc?: number
          archived_at?: string | null
          archived_by?: string | null
          archived_by_name?: string | null
          cancelled_at?: string | null
          category?: string
          correction_reason?: string | null
          created_at?: string
          employee_notified_at?: string | null
          exported_at?: string | null
          id?: string
          merchant?: string | null
          notes?: string | null
          payment_method?: string
          purpose?: string | null
          receipt_mime?: string | null
          receipt_path?: string | null
          reconciled_at?: string | null
          reconciled_by_name?: string | null
          reject_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          send_error?: string | null
          send_status?: string | null
          sent_at?: string | null
          settled_at?: string | null
          settled_by_name?: string | null
          site_id?: string | null
          spent_on?: string
          status?: string
          submitted_at?: string | null
          updated_at?: string
          user_id?: string
          user_name?: string | null
          validated_at?: string | null
          validated_by?: string | null
          validated_by_name?: string | null
          validated_pdf_path?: string | null
          vat_amount?: number | null
          vat_rate?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "expense_notes_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_revision_deliveries: {
        Row: {
          created_at: string
          error: string | null
          expense_id: string
          id: string
          kind: string
          pdf_path: string
          processed_at: string | null
          processed_by: string | null
          processing_reference: string | null
          provider_id: string | null
          recipient: string
          revision: number
          sent_at: string | null
          state: string
          target_revision: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          expense_id: string
          id?: string
          kind: string
          pdf_path: string
          processed_at?: string | null
          processed_by?: string | null
          processing_reference?: string | null
          provider_id?: string | null
          recipient: string
          revision: number
          sent_at?: string | null
          state?: string
          target_revision?: number | null
        }
        Update: {
          created_at?: string
          error?: string | null
          expense_id?: string
          id?: string
          kind?: string
          pdf_path?: string
          processed_at?: string | null
          processed_by?: string | null
          processing_reference?: string | null
          provider_id?: string | null
          recipient?: string
          revision?: number
          sent_at?: string | null
          state?: string
          target_revision?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "expense_revision_deliveries_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expense_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_revision_events: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          created_at: string
          detail: NonNullable<Json>
          expense_id: string
          id: string
          revision: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          expense_id: string
          id?: string
          revision: number
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          expense_id?: string
          id?: string
          revision?: number
        }
        Relationships: [
          {
            foreignKeyName: "expense_revision_events_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expense_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_versions: {
        Row: {
          actor_id: string
          actor_name: string
          created_at: string
          expense_id: string
          id: string
          reason: string
          revision: number
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          actor_name: string
          created_at?: string
          expense_id: string
          id?: string
          reason: string
          revision: number
          snapshot: NonNullable<Json>
        }
        Update: {
          actor_id?: string
          actor_name?: string
          created_at?: string
          expense_id?: string
          id?: string
          reason?: string
          revision?: number
          snapshot?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "expense_versions_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expense_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_firms: {
        Row: {
          active: boolean
          address: string | null
          created_at: string
          ead_email: string | null
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          address?: string | null
          created_at?: string
          ead_email?: string | null
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          address?: string | null
          created_at?: string
          ead_email?: string | null
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      expertise_damages: {
        Row: {
          ai_suggestion: Json | null
          annotation_data: Json | null
          comment: string | null
          cost_pending: boolean
          created_at: string
          created_by: string | null
          damage_number: number
          damage_type: string | null
          element_size: string | null
          estimated_cost: number | null
          expertise_id: string
          id: string
          intervention: string | null
          photo_id: string | null
          recommended_action: string | null
          updated_at: string
          vehicle_zone: string | null
        }
        ComputedFields: never
        Insert: {
          ai_suggestion?: Json | null
          annotation_data?: Json | null
          comment?: string | null
          cost_pending?: boolean
          created_at?: string
          created_by?: string | null
          damage_number?: number
          damage_type?: string | null
          element_size?: string | null
          estimated_cost?: number | null
          expertise_id: string
          id?: string
          intervention?: string | null
          photo_id?: string | null
          recommended_action?: string | null
          updated_at?: string
          vehicle_zone?: string | null
        }
        Update: {
          ai_suggestion?: Json | null
          annotation_data?: Json | null
          comment?: string | null
          cost_pending?: boolean
          created_at?: string
          created_by?: string | null
          damage_number?: number
          damage_type?: string | null
          element_size?: string | null
          estimated_cost?: number | null
          expertise_id?: string
          id?: string
          intervention?: string | null
          photo_id?: string | null
          recommended_action?: string | null
          updated_at?: string
          vehicle_zone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expertise_damages_expertise_id_fkey"
            columns: ["expertise_id"]
            isOneToOne: false
            referencedRelation: "vehicle_expertises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expertise_damages_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "expertise_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      expertise_photos: {
        Row: {
          category: string
          created_at: string
          expertise_id: string
          id: string
          label: string | null
          photo_type: string
          report_path: string | null
          required: boolean
          sequence: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          expertise_id: string
          id?: string
          label?: string | null
          photo_type: string
          report_path?: string | null
          required?: boolean
          sequence?: number
          storage_path: string
        }
        Update: {
          category?: string
          created_at?: string
          expertise_id?: string
          id?: string
          label?: string | null
          photo_type?: string
          report_path?: string | null
          required?: boolean
          sequence?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "expertise_photos_expertise_id_fkey"
            columns: ["expertise_id"]
            isOneToOne: false
            referencedRelation: "vehicle_expertises"
            referencedColumns: ["id"]
          },
        ]
      }
      experts: {
        Row: {
          active: boolean
          created_at: string
          ead_email: string | null
          email: string | null
          firm_id: string | null
          first_name: string | null
          id: string
          last_name: string | null
          mobile: string | null
          notes: string | null
          phone: string | null
          supplement_email: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          ead_email?: string | null
          email?: string | null
          firm_id?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          mobile?: string | null
          notes?: string | null
          phone?: string | null
          supplement_email?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          ead_email?: string | null
          email?: string | null
          firm_id?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          mobile?: string | null
          notes?: string | null
          phone?: string | null
          supplement_email?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "experts_firm_id_fkey"
            columns: ["firm_id"]
            isOneToOne: false
            referencedRelation: "expert_firms"
            referencedColumns: ["id"]
          },
        ]
      }
      external_refs: {
        Row: {
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          entity_id: string
          entity_type: string
          external_id: string
          id: string
          import_id: string | null
          match_criteria: NonNullable<Json>
          match_score: number | null
          match_status: string
          system: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          entity_id: string
          entity_type: string
          external_id: string
          id?: string
          import_id?: string | null
          match_criteria?: NonNullable<Json>
          match_score?: number | null
          match_status?: string
          system?: string
          updated_at?: string
        }
        Update: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          entity_id?: string
          entity_type?: string
          external_id?: string
          id?: string
          import_id?: string | null
          match_criteria?: NonNullable<Json>
          match_score?: number | null
          match_status?: string
          system?: string
          updated_at?: string
        }
        Relationships: []
      }
      field_changes: {
        Row: {
          changed_by: string | null
          changed_by_name: string | null
          created_at: string
          entity_id: string
          entity_type: string
          field: string
          id: string
          new_value: string | null
          old_value: string | null
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          changed_by_name?: string | null
          created_at?: string
          entity_id: string
          entity_type: string
          field: string
          id?: string
          new_value?: string | null
          old_value?: string | null
        }
        Update: {
          changed_by?: string | null
          changed_by_name?: string | null
          created_at?: string
          entity_id?: string
          entity_type?: string
          field?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
        }
        Relationships: []
      }
      field_provenance: {
        Row: {
          changed_by: string | null
          created_at: string
          entity_id: string
          entity_type: string
          field: string
          id: string
          import_id: string | null
          source: string
          source_date: string | null
          updated_at: string
          value: string | null
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          entity_id: string
          entity_type: string
          field: string
          id?: string
          import_id?: string | null
          source: string
          source_date?: string | null
          updated_at?: string
          value?: string | null
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          entity_id?: string
          entity_type?: string
          field?: string
          id?: string
          import_id?: string | null
          source?: string
          source_date?: string | null
          updated_at?: string
          value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "field_provenance_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["id"]
          },
        ]
      }
      gmail_seen_messages: {
        Row: {
          account_id: string
          gmail_message_id: string
          seen_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          gmail_message_id: string
          seen_at?: string
        }
        Update: {
          account_id?: string
          gmail_message_id?: string
          seen_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gmail_seen_messages_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "email_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      import_jobs: {
        Row: {
          created_at: string
          file_fingerprint: string | null
          file_name: string
          file_size: number | null
          id: string
          job_key: string
          kind: string
          state: NonNullable<Json>
          status: string
          total_pages: number | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_fingerprint?: string | null
          file_name: string
          file_size?: number | null
          id?: string
          job_key: string
          kind: string
          state?: NonNullable<Json>
          status?: string
          total_pages?: number | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          file_fingerprint?: string | null
          file_name?: string
          file_size?: number | null
          id?: string
          job_key?: string
          kind?: string
          state?: NonNullable<Json>
          status?: string
          total_pages?: number | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      import_rows: {
        Row: {
          corrected_data: Json | null
          created_at: string
          id: string
          import_id: string
          processing_errors: string[] | null
          processing_status: string
          raw_data: NonNullable<Json>
          resolved_at: string | null
          resolved_by: string | null
          row_number: number
          source_customer_id: string | null
          source_vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          corrected_data?: Json | null
          created_at?: string
          id?: string
          import_id: string
          processing_errors?: string[] | null
          processing_status?: string
          raw_data: NonNullable<Json>
          resolved_at?: string | null
          resolved_by?: string | null
          row_number: number
          source_customer_id?: string | null
          source_vehicle_id?: string | null
        }
        Update: {
          corrected_data?: Json | null
          created_at?: string
          id?: string
          import_id?: string
          processing_errors?: string[] | null
          processing_status?: string
          raw_data?: NonNullable<Json>
          resolved_at?: string | null
          resolved_by?: string | null
          row_number?: number
          source_customer_id?: string | null
          source_vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "import_rows_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["id"]
          },
        ]
      }
      imports: {
        Row: {
          addresses_imported: number
          analysis: Json | null
          anomalies: number
          completed_at: string | null
          contacts_imported: number
          created_at: string
          created_by: string | null
          created_by_name: string | null
          customers_created: number
          customers_updated: number
          duplicates_avoided: number
          file_name: string
          file_size: number | null
          id: string
          mileages_imported: number
          processed_rows: number
          relations_created: number
          site_id: string | null
          source_system: string
          status: string
          total_columns: number
          total_rows: number
          updated_at: string
          vehicles_created: number
          vehicles_updated: number
        }
        ComputedFields: never
        Insert: {
          addresses_imported?: number
          analysis?: Json | null
          anomalies?: number
          completed_at?: string | null
          contacts_imported?: number
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          customers_created?: number
          customers_updated?: number
          duplicates_avoided?: number
          file_name: string
          file_size?: number | null
          id?: string
          mileages_imported?: number
          processed_rows?: number
          relations_created?: number
          site_id?: string | null
          source_system?: string
          status?: string
          total_columns?: number
          total_rows?: number
          updated_at?: string
          vehicles_created?: number
          vehicles_updated?: number
        }
        Update: {
          addresses_imported?: number
          analysis?: Json | null
          anomalies?: number
          completed_at?: string | null
          contacts_imported?: number
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          customers_created?: number
          customers_updated?: number
          duplicates_avoided?: number
          file_name?: string
          file_size?: number | null
          id?: string
          mileages_imported?: number
          processed_rows?: number
          relations_created?: number
          site_id?: string | null
          source_system?: string
          status?: string
          total_columns?: number
          total_rows?: number
          updated_at?: string
          vehicles_created?: number
          vehicles_updated?: number
        }
        Relationships: [
          {
            foreignKeyName: "imports_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      inbox_documents: {
        Row: {
          classified_at: string | null
          classified_by: string | null
          classified_by_name: string | null
          confidence: number | null
          content_hash: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          customer_name: string | null
          doc_type: string | null
          duplicate_of: string | null
          extracted: NonNullable<Json>
          file_name: string
          file_size: number | null
          id: string
          linked_id: string | null
          linked_kind: string | null
          mime_type: string | null
          note: string | null
          plate: string | null
          site_id: string | null
          source_email_attachment_id: string | null
          source_email_id: string | null
          status: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          classified_at?: string | null
          classified_by?: string | null
          classified_by_name?: string | null
          confidence?: number | null
          content_hash?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          customer_name?: string | null
          doc_type?: string | null
          duplicate_of?: string | null
          extracted?: NonNullable<Json>
          file_name: string
          file_size?: number | null
          id?: string
          linked_id?: string | null
          linked_kind?: string | null
          mime_type?: string | null
          note?: string | null
          plate?: string | null
          site_id?: string | null
          source_email_attachment_id?: string | null
          source_email_id?: string | null
          status?: string
          storage_path: string
        }
        Update: {
          classified_at?: string | null
          classified_by?: string | null
          classified_by_name?: string | null
          confidence?: number | null
          content_hash?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          customer_name?: string | null
          doc_type?: string | null
          duplicate_of?: string | null
          extracted?: NonNullable<Json>
          file_name?: string
          file_size?: number | null
          id?: string
          linked_id?: string | null
          linked_kind?: string | null
          mime_type?: string | null
          note?: string | null
          plate?: string | null
          site_id?: string | null
          source_email_attachment_id?: string | null
          source_email_id?: string | null
          status?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "inbox_documents_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inbox_documents_source_email_attachment_id_fkey"
            columns: ["source_email_attachment_id"]
            isOneToOne: false
            referencedRelation: "email_attachments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inbox_documents_source_email_id_fkey"
            columns: ["source_email_id"]
            isOneToOne: false
            referencedRelation: "emails"
            referencedColumns: ["id"]
          },
        ]
      }
      inspection_points: {
        Row: {
          ai_confidence: string | null
          battery_media_id: string | null
          battery_test: Json | null
          client_comment: string | null
          comment: string | null
          created_at: string
          ct_due_date: string | null
          ct_manually_corrected: boolean
          ct_ocr_date: string | null
          ct_ocr_meta: Json | null
          ct_read_at: string | null
          ct_source: string | null
          id: string
          inspection_id: string
          measure_unit: string | null
          measure_value: string | null
          photo_quality: string | null
          point_key: string
          point_label: string
          pollution_due_date: string | null
          status: string
          tire_analysis: Json | null
          tire_label: Json | null
          tire_sidewall: Json | null
          updated_at: string
          zone_index: number
          zone_key: string
          zone_label: string
        }
        ComputedFields: never
        Insert: {
          ai_confidence?: string | null
          battery_media_id?: string | null
          battery_test?: Json | null
          client_comment?: string | null
          comment?: string | null
          created_at?: string
          ct_due_date?: string | null
          ct_manually_corrected?: boolean
          ct_ocr_date?: string | null
          ct_ocr_meta?: Json | null
          ct_read_at?: string | null
          ct_source?: string | null
          id?: string
          inspection_id: string
          measure_unit?: string | null
          measure_value?: string | null
          photo_quality?: string | null
          point_key: string
          point_label: string
          pollution_due_date?: string | null
          status?: string
          tire_analysis?: Json | null
          tire_label?: Json | null
          tire_sidewall?: Json | null
          updated_at?: string
          zone_index: number
          zone_key: string
          zone_label: string
        }
        Update: {
          ai_confidence?: string | null
          battery_media_id?: string | null
          battery_test?: Json | null
          client_comment?: string | null
          comment?: string | null
          created_at?: string
          ct_due_date?: string | null
          ct_manually_corrected?: boolean
          ct_ocr_date?: string | null
          ct_ocr_meta?: Json | null
          ct_read_at?: string | null
          ct_source?: string | null
          id?: string
          inspection_id?: string
          measure_unit?: string | null
          measure_value?: string | null
          photo_quality?: string | null
          point_key?: string
          point_label?: string
          pollution_due_date?: string | null
          status?: string
          tire_analysis?: Json | null
          tire_label?: Json | null
          tire_sidewall?: Json | null
          updated_at?: string
          zone_index?: number
          zone_key?: string
          zone_label?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspection_points_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "vehicle_inspections"
            referencedColumns: ["id"]
          },
        ]
      }
      insurers: {
        Row: {
          active: boolean
          address: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          address?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          address?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      integration_credentials: {
        Row: {
          created_at: string
          password_enc: string
          provider: string
          updated_at: string
          updated_by: string | null
          username_enc: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          password_enc: string
          provider: string
          updated_at?: string
          updated_by?: string | null
          username_enc: string
        }
        Update: {
          created_at?: string
          password_enc?: string
          provider?: string
          updated_at?: string
          updated_by?: string | null
          username_enc?: string
        }
        Relationships: []
      }
      intervention_tasks: {
        Row: {
          assignee_id: string | null
          assignee_name: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          description: string | null
          due_at: string | null
          id: string
          intervention_id: string
          label: string
          position: number
          priority: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          assignee_name?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          intervention_id: string
          label: string
          position?: number
          priority?: string
          status?: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string | null
          assignee_name?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          intervention_id?: string
          label?: string
          position?: number
          priority?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "intervention_tasks_intervention_id_fkey"
            columns: ["intervention_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_articles: {
        Row: {
          author_id: string | null
          author_name: string | null
          body: string
          category: string
          created_at: string
          id: string
          pinned: boolean
          tags: string[]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_name?: string | null
          body?: string
          category?: string
          created_at?: string
          id?: string
          pinned?: boolean
          tags?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          body?: string
          category?: string
          created_at?: string
          id?: string
          pinned?: boolean
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      maintenance_alerts: {
        Row: {
          alert_type: string
          created_at: string
          customer_name: string | null
          due_date: string | null
          due_km: number | null
          id: string
          km_per_month: number | null
          last_km: number | null
          last_seen_at: string | null
          notes: string | null
          plate: string | null
          ref_vehicle_id: string | null
          risk: string
          site_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alert_type?: string
          created_at?: string
          customer_name?: string | null
          due_date?: string | null
          due_km?: number | null
          id?: string
          km_per_month?: number | null
          last_km?: number | null
          last_seen_at?: string | null
          notes?: string | null
          plate?: string | null
          ref_vehicle_id?: string | null
          risk?: string
          site_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          alert_type?: string
          created_at?: string
          customer_name?: string | null
          due_date?: string | null
          due_km?: number | null
          id?: string
          km_per_month?: number | null
          last_km?: number | null
          last_seen_at?: string | null
          notes?: string | null
          plate?: string | null
          ref_vehicle_id?: string | null
          risk?: string
          site_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_alerts_ref_vehicle_id_fkey"
            columns: ["ref_vehicle_id"]
            isOneToOne: false
            referencedRelation: "ref_vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_alerts_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      media: {
        Row: {
          created_at: string
          id: string
          inspection_id: string | null
          inspection_point_id: string | null
          label: string | null
          media_type: string
          observation_id: string | null
          repair_order_id: string | null
          storage_path: string
          thumb_path: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          inspection_id?: string | null
          inspection_point_id?: string | null
          label?: string | null
          media_type?: string
          observation_id?: string | null
          repair_order_id?: string | null
          storage_path: string
          thumb_path?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          inspection_id?: string | null
          inspection_point_id?: string | null
          label?: string | null
          media_type?: string
          observation_id?: string | null
          repair_order_id?: string | null
          storage_path?: string
          thumb_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "media_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "vehicle_inspections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_inspection_point_id_fkey"
            columns: ["inspection_point_id"]
            isOneToOne: false
            referencedRelation: "inspection_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_observation_id_fkey"
            columns: ["observation_id"]
            isOneToOne: false
            referencedRelation: "observations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      merge_log: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          created_at: string
          details: NonNullable<Json>
          entity_kind: string
          id: string
          kept_id: string
          merged_id: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_kind: string
          id?: string
          kept_id: string
          merged_id: string
          reason?: string | null
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_kind?: string
          id?: string
          kept_id?: string
          merged_id?: string
          reason?: string | null
        }
        Relationships: []
      }
      message_templates: {
        Row: {
          active: boolean
          body: string
          created_at: string
          id: string
          key: string
          label: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          body?: string
          created_at?: string
          id?: string
          key: string
          label: string
          subject?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          body?: string
          created_at?: string
          id?: string
          key?: string
          label?: string
          subject?: string
          updated_at?: string
        }
        Relationships: []
      }
      metric_thresholds: {
        Row: {
          active: boolean
          created_at: string
          id: string
          max_value: number | null
          metric_key: string
          min_value: number | null
          site_id: string | null
          target_value: number | null
          unit: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          max_value?: number | null
          metric_key: string
          min_value?: number | null
          site_id?: string | null
          target_value?: number | null
          unit?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          max_value?: number | null
          metric_key?: string
          min_value?: number | null
          site_id?: string | null
          target_value?: number | null
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "metric_thresholds_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      mileage_history: {
        Row: {
          created_at: string
          id: string
          inspection_id: string | null
          media_id: string | null
          mileage: number
          source: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          inspection_id?: string | null
          media_id?: string | null
          mileage: number
          source?: string
          vehicle_id: string
        }
        Update: {
          created_at?: string
          id?: string
          inspection_id?: string | null
          media_id?: string | null
          mileage?: number
          source?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mileage_history_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "vehicle_inspections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mileage_history_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mileage_history_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      observations: {
        Row: {
          category: string
          client_comment: string | null
          comment: string | null
          created_at: string
          element: string
          id: string
          inspection_id: string
          measure_unit: string | null
          measure_value: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          category: string
          client_comment?: string | null
          comment?: string | null
          created_at?: string
          element: string
          id?: string
          inspection_id: string
          measure_unit?: string | null
          measure_value?: string | null
          status?: string
        }
        Update: {
          category?: string
          client_comment?: string | null
          comment?: string | null
          created_at?: string
          element?: string
          id?: string
          inspection_id?: string
          measure_unit?: string | null
          measure_value?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "observations_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "vehicle_inspections"
            referencedColumns: ["id"]
          },
        ]
      }
      or_client_captures: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          data: NonNullable<Json>
          id: string
          reason: string
          repair_order_id: string
          resolved_at: string | null
          resolved_by: string | null
          resolved_by_name: string | null
          resolved_client_id: string | null
          resolved_customer_id: string | null
          site_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          data?: NonNullable<Json>
          id?: string
          reason?: string
          repair_order_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          resolved_by_name?: string | null
          resolved_client_id?: string | null
          resolved_customer_id?: string | null
          site_id?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          data?: NonNullable<Json>
          id?: string
          reason?: string
          repair_order_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          resolved_by_name?: string | null
          resolved_client_id?: string | null
          resolved_customer_id?: string | null
          site_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "or_client_captures_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      or_part_usage: {
        Row: {
          article_id: string | null
          comment: string | null
          confirmed_at: string | null
          confirmed_by: string | null
          confirmed_by_name: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          designation: string | null
          id: string
          item_kind: string
          movement_id: string | null
          physical_reference: string | null
          qty_allocated: number
          qty_used: number | null
          reason: string | null
          receipt_line_id: string | null
          repair_order_id: string
          site_id: string | null
          unplanned: boolean
          updated_at: string
          usage_status: string
        }
        ComputedFields: never
        Insert: {
          article_id?: string | null
          comment?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_by_name?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          designation?: string | null
          id?: string
          item_kind?: string
          movement_id?: string | null
          physical_reference?: string | null
          qty_allocated?: number
          qty_used?: number | null
          reason?: string | null
          receipt_line_id?: string | null
          repair_order_id: string
          site_id?: string | null
          unplanned?: boolean
          updated_at?: string
          usage_status?: string
        }
        Update: {
          article_id?: string | null
          comment?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_by_name?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          designation?: string | null
          id?: string
          item_kind?: string
          movement_id?: string | null
          physical_reference?: string | null
          qty_allocated?: number
          qty_used?: number | null
          reason?: string | null
          receipt_line_id?: string | null
          repair_order_id?: string
          site_id?: string | null
          unplanned?: boolean
          updated_at?: string
          usage_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "or_part_usage_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "stock_articles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "or_part_usage_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "stock_levels"
            referencedColumns: ["article_id"]
          },
          {
            foreignKeyName: "or_part_usage_movement_id_fkey"
            columns: ["movement_id"]
            isOneToOne: false
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "or_part_usage_receipt_line_id_fkey"
            columns: ["receipt_line_id"]
            isOneToOne: false
            referencedRelation: "part_receipt_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "or_part_usage_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "or_part_usage_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      or_scan_logs: {
        Row: {
          ai_calls: number | null
          bench: Json | null
          bench_consent: boolean
          confirmed_fields: Json | null
          corrections: string[]
          created_at: string
          doubts: NonNullable<Json>
          entry: string
          expires_at: string
          id: string
          local_text_len: number | null
          missing: string[]
          or_number: string | null
          outcome: string | null
          photo_path: string | null
          read_fields: Json | null
          repair_order_id: string | null
          route: string | null
          rules_fields: Json | null
          site_id: string
          user_id: string
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          ai_calls?: number | null
          bench?: Json | null
          bench_consent?: boolean
          confirmed_fields?: Json | null
          corrections?: string[]
          created_at?: string
          doubts?: NonNullable<Json>
          entry?: string
          expires_at?: string
          id?: string
          local_text_len?: number | null
          missing?: string[]
          or_number?: string | null
          outcome?: string | null
          photo_path?: string | null
          read_fields?: Json | null
          repair_order_id?: string | null
          route?: string | null
          rules_fields?: Json | null
          site_id: string
          user_id: string
          user_name?: string | null
        }
        Update: {
          ai_calls?: number | null
          bench?: Json | null
          bench_consent?: boolean
          confirmed_fields?: Json | null
          corrections?: string[]
          created_at?: string
          doubts?: NonNullable<Json>
          entry?: string
          expires_at?: string
          id?: string
          local_text_len?: number | null
          missing?: string[]
          or_number?: string | null
          outcome?: string | null
          photo_path?: string | null
          read_fields?: Json | null
          repair_order_id?: string | null
          route?: string | null
          rules_fields?: Json | null
          site_id?: string
          user_id?: string
          user_name?: string | null
        }
        Relationships: []
      }
      or_work_state: {
        Row: {
          finished_at: string | null
          finished_by: string | null
          finished_by_name: string | null
          force_reason: string | null
          forced: boolean
          repair_order_id: string
          site_id: string | null
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          finished_at?: string | null
          finished_by?: string | null
          finished_by_name?: string | null
          force_reason?: string | null
          forced?: boolean
          repair_order_id: string
          site_id?: string | null
          state?: string
          updated_at?: string
        }
        Update: {
          finished_at?: string | null
          finished_by?: string | null
          finished_by_name?: string | null
          force_reason?: string | null
          forced?: boolean
          repair_order_id?: string
          site_id?: string | null
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "or_work_state_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: true
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "or_work_state_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      paint_element_rules: {
        Row: {
          active: boolean
          created_at: string
          dr_operations: NonNullable<Json>
          element_key: string
          element_size: string
          id: string
          label: string
          paint_hours: number
          repair_hours_default: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          dr_operations?: NonNullable<Json>
          element_key: string
          element_size: string
          id?: string
          label: string
          paint_hours: number
          repair_hours_default?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          dr_operations?: NonNullable<Json>
          element_key?: string
          element_size?: string
          id?: string
          label?: string
          paint_hours?: number
          repair_hours_default?: number
          updated_at?: string
        }
        Relationships: []
      }
      part_order_lines: {
        Row: {
          created_at: string
          designation: string | null
          expected_unit_cost_ht: number | null
          id: string
          line_kind: string
          order_id: string
          physical_reference: string | null
          qty_ordered: number | null
          qty_received: number
          qty_shipped: number
          repair_order_id: string | null
          requested_or_number: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          designation?: string | null
          expected_unit_cost_ht?: number | null
          id?: string
          line_kind?: string
          order_id: string
          physical_reference?: string | null
          qty_ordered?: number | null
          qty_received?: number
          qty_shipped?: number
          repair_order_id?: string | null
          requested_or_number?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          designation?: string | null
          expected_unit_cost_ht?: number | null
          id?: string
          line_kind?: string
          order_id?: string
          physical_reference?: string | null
          qty_ordered?: number | null
          qty_received?: number
          qty_shipped?: number
          repair_order_id?: string | null
          requested_or_number?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "part_order_lines_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "part_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_order_lines_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      part_order_shipments: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          document_number: string | null
          id: string
          order_id: string
          order_line_id: string
          qty: number
          shipped_on: string | null
          site_id: string
          source_document_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          document_number?: string | null
          id?: string
          order_id: string
          order_line_id: string
          qty: number
          shipped_on?: string | null
          site_id: string
          source_document_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          document_number?: string | null
          id?: string
          order_id?: string
          order_line_id?: string
          qty?: number
          shipped_on?: string | null
          site_id?: string
          source_document_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "part_order_shipments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "part_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_order_shipments_order_line_id_fkey"
            columns: ["order_line_id"]
            isOneToOne: false
            referencedRelation: "part_order_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_order_shipments_source_document_id_fkey"
            columns: ["source_document_id"]
            isOneToOne: false
            referencedRelation: "inbox_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      part_orders: {
        Row: {
          appointment_date: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          cancelled_by_name: string | null
          comment: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          destination: string
          expected_delivery_date: string | null
          id: string
          order_date: string | null
          order_mode: string
          plate: string | null
          procurement_list_id: string | null
          repair_order_id: string | null
          requested_or_number: string | null
          site_id: string
          source_document_id: string | null
          source_quote: Json | null
          status: string
          supplier_account: string | null
          supplier_confirmed_at: string | null
          supplier_confirmed_by_name: string | null
          supplier_id: string | null
          supplier_order_ref: string | null
          transmission_mode: string
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          appointment_date?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_by_name?: string | null
          comment?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          destination?: string
          expected_delivery_date?: string | null
          id?: string
          order_date?: string | null
          order_mode?: string
          plate?: string | null
          procurement_list_id?: string | null
          repair_order_id?: string | null
          requested_or_number?: string | null
          site_id: string
          source_document_id?: string | null
          source_quote?: Json | null
          status?: string
          supplier_account?: string | null
          supplier_confirmed_at?: string | null
          supplier_confirmed_by_name?: string | null
          supplier_id?: string | null
          supplier_order_ref?: string | null
          transmission_mode?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          appointment_date?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_by_name?: string | null
          comment?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          destination?: string
          expected_delivery_date?: string | null
          id?: string
          order_date?: string | null
          order_mode?: string
          plate?: string | null
          procurement_list_id?: string | null
          repair_order_id?: string | null
          requested_or_number?: string | null
          site_id?: string
          source_document_id?: string | null
          source_quote?: Json | null
          status?: string
          supplier_account?: string | null
          supplier_confirmed_at?: string | null
          supplier_confirmed_by_name?: string | null
          supplier_id?: string | null
          supplier_order_ref?: string | null
          transmission_mode?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "part_orders_procurement_list_id_fkey"
            columns: ["procurement_list_id"]
            isOneToOne: false
            referencedRelation: "procurement_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_orders_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_orders_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_orders_source_document_id_fkey"
            columns: ["source_document_id"]
            isOneToOne: false
            referencedRelation: "inbox_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      part_receipt_lines: {
        Row: {
          article_id: string | null
          comment: string | null
          condition: string
          created_at: string
          designation: string | null
          destination: string
          id: string
          order_line_id: string | null
          over_receipt: boolean
          physical_reference: string | null
          price_gap: boolean
          qty_allocated: number
          qty_expected: number | null
          qty_received: number
          receipt_id: string
          repair_order_id: string | null
          unit_cost_provisional: number | null
          unit_cost_real: number | null
          unit_cost_real_at: string | null
          unit_cost_real_doc_id: string | null
          wrong_reference: boolean
        }
        ComputedFields: never
        Insert: {
          article_id?: string | null
          comment?: string | null
          condition?: string
          created_at?: string
          designation?: string | null
          destination?: string
          id?: string
          order_line_id?: string | null
          over_receipt?: boolean
          physical_reference?: string | null
          price_gap?: boolean
          qty_allocated?: number
          qty_expected?: number | null
          qty_received?: number
          receipt_id: string
          repair_order_id?: string | null
          unit_cost_provisional?: number | null
          unit_cost_real?: number | null
          unit_cost_real_at?: string | null
          unit_cost_real_doc_id?: string | null
          wrong_reference?: boolean
        }
        Update: {
          article_id?: string | null
          comment?: string | null
          condition?: string
          created_at?: string
          designation?: string | null
          destination?: string
          id?: string
          order_line_id?: string | null
          over_receipt?: boolean
          physical_reference?: string | null
          price_gap?: boolean
          qty_allocated?: number
          qty_expected?: number | null
          qty_received?: number
          receipt_id?: string
          repair_order_id?: string | null
          unit_cost_provisional?: number | null
          unit_cost_real?: number | null
          unit_cost_real_at?: string | null
          unit_cost_real_doc_id?: string | null
          wrong_reference?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "part_receipt_lines_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "stock_articles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_receipt_lines_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "stock_levels"
            referencedColumns: ["article_id"]
          },
          {
            foreignKeyName: "part_receipt_lines_order_line_id_fkey"
            columns: ["order_line_id"]
            isOneToOne: false
            referencedRelation: "part_order_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_receipt_lines_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: false
            referencedRelation: "part_receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_receipt_lines_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      part_receipts: {
        Row: {
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          cancelled_by_name: string | null
          comment: string | null
          created_at: string
          free_reference: string | null
          id: string
          order_id: string | null
          packages: string | null
          plate: string | null
          receipt_type: string
          received_at: string
          received_by: string | null
          received_by_name: string | null
          repair_order_id: string | null
          requested_or_number: string | null
          site_id: string
          source_document_id: string | null
          status: string
          supplier_id: string | null
          supplier_order_ref: string | null
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_by_name?: string | null
          comment?: string | null
          created_at?: string
          free_reference?: string | null
          id?: string
          order_id?: string | null
          packages?: string | null
          plate?: string | null
          receipt_type?: string
          received_at?: string
          received_by?: string | null
          received_by_name?: string | null
          repair_order_id?: string | null
          requested_or_number?: string | null
          site_id: string
          source_document_id?: string | null
          status?: string
          supplier_id?: string | null
          supplier_order_ref?: string | null
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_by_name?: string | null
          comment?: string | null
          created_at?: string
          free_reference?: string | null
          id?: string
          order_id?: string | null
          packages?: string | null
          plate?: string | null
          receipt_type?: string
          received_at?: string
          received_by?: string | null
          received_by_name?: string | null
          repair_order_id?: string | null
          requested_or_number?: string | null
          site_id?: string
          source_document_id?: string | null
          status?: string
          supplier_id?: string | null
          supplier_order_ref?: string | null
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "part_receipts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "part_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_receipts_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_receipts_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_receipts_source_document_id_fkey"
            columns: ["source_document_id"]
            isOneToOne: false
            referencedRelation: "inbox_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_receipts_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      part_return_lines: {
        Row: {
          annotation_hint: string | null
          bodyshop_part_id: string | null
          confidence: string | null
          created_at: string
          credited_amount: number | null
          credited_quantity: number
          deposit_amount: number | null
          discount: number | null
          id: string
          item_type: string
          label: string | null
          line_total: number | null
          notes: string | null
          photo_path: string | null
          quantity: number
          reference: string | null
          return_id: string
          status: string
          suggested: boolean
          unit_price: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          annotation_hint?: string | null
          bodyshop_part_id?: string | null
          confidence?: string | null
          created_at?: string
          credited_amount?: number | null
          credited_quantity?: number
          deposit_amount?: number | null
          discount?: number | null
          id?: string
          item_type?: string
          label?: string | null
          line_total?: number | null
          notes?: string | null
          photo_path?: string | null
          quantity?: number
          reference?: string | null
          return_id: string
          status?: string
          suggested?: boolean
          unit_price?: number | null
          updated_at?: string
        }
        Update: {
          annotation_hint?: string | null
          bodyshop_part_id?: string | null
          confidence?: string | null
          created_at?: string
          credited_amount?: number | null
          credited_quantity?: number
          deposit_amount?: number | null
          discount?: number | null
          id?: string
          item_type?: string
          label?: string | null
          line_total?: number | null
          notes?: string | null
          photo_path?: string | null
          quantity?: number
          reference?: string | null
          return_id?: string
          status?: string
          suggested?: boolean
          unit_price?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "part_return_lines_bodyshop_part_id_fkey"
            columns: ["bodyshop_part_id"]
            isOneToOne: false
            referencedRelation: "bodyshop_parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_return_lines_return_id_fkey"
            columns: ["return_id"]
            isOneToOne: false
            referencedRelation: "part_returns"
            referencedColumns: ["id"]
          },
        ]
      }
      part_returns: {
        Row: {
          accord_comment: string | null
          accord_refusal_reason: string | null
          accord_requested_at: string | null
          accord_response_at: string | null
          accord_status: string | null
          analysis: Json | null
          bl_number: string | null
          carrier: string | null
          case_id: string | null
          closed_at: string | null
          closed_by_name: string | null
          closure_comment: string | null
          closure_reason: string | null
          comments: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          credited_amount: number | null
          deadline_date: string | null
          deposit_amount: number
          document_date: string | null
          document_kind: string | null
          document_path: string | null
          escalated_at: string | null
          escalated_reason: string | null
          expected_amount: number | null
          handover_at: string | null
          handover_company: string | null
          handover_mode: string | null
          handover_note: string | null
          handover_person: string | null
          handover_place: string | null
          id: string
          invoice_number: string | null
          last_reminder_at: string | null
          notice_sent_at: string | null
          or_number: string | null
          photos: string[]
          plate: string | null
          reason: string | null
          reception_comment: string | null
          reception_confirmed_at: string | null
          reception_requested_at: string | null
          reception_status: string | null
          ref_vehicle_id: string | null
          reference: string
          reminder_count: number
          repair_order_id: string | null
          return_type: string
          share_enabled: boolean
          share_token: string | null
          shipment_mail_sent_at: string | null
          shipment_note: string | null
          shipment_photo: string | null
          shipped_at: string | null
          shipped_by: string | null
          site_id: string | null
          status: string
          supplier_id: string | null
          tracking_number: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accord_comment?: string | null
          accord_refusal_reason?: string | null
          accord_requested_at?: string | null
          accord_response_at?: string | null
          accord_status?: string | null
          analysis?: Json | null
          bl_number?: string | null
          carrier?: string | null
          case_id?: string | null
          closed_at?: string | null
          closed_by_name?: string | null
          closure_comment?: string | null
          closure_reason?: string | null
          comments?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          credited_amount?: number | null
          deadline_date?: string | null
          deposit_amount?: number
          document_date?: string | null
          document_kind?: string | null
          document_path?: string | null
          escalated_at?: string | null
          escalated_reason?: string | null
          expected_amount?: number | null
          handover_at?: string | null
          handover_company?: string | null
          handover_mode?: string | null
          handover_note?: string | null
          handover_person?: string | null
          handover_place?: string | null
          id?: string
          invoice_number?: string | null
          last_reminder_at?: string | null
          notice_sent_at?: string | null
          or_number?: string | null
          photos?: string[]
          plate?: string | null
          reason?: string | null
          reception_comment?: string | null
          reception_confirmed_at?: string | null
          reception_requested_at?: string | null
          reception_status?: string | null
          ref_vehicle_id?: string | null
          reference?: string
          reminder_count?: number
          repair_order_id?: string | null
          return_type?: string
          share_enabled?: boolean
          share_token?: string | null
          shipment_mail_sent_at?: string | null
          shipment_note?: string | null
          shipment_photo?: string | null
          shipped_at?: string | null
          shipped_by?: string | null
          site_id?: string | null
          status?: string
          supplier_id?: string | null
          tracking_number?: string | null
          updated_at?: string
        }
        Update: {
          accord_comment?: string | null
          accord_refusal_reason?: string | null
          accord_requested_at?: string | null
          accord_response_at?: string | null
          accord_status?: string | null
          analysis?: Json | null
          bl_number?: string | null
          carrier?: string | null
          case_id?: string | null
          closed_at?: string | null
          closed_by_name?: string | null
          closure_comment?: string | null
          closure_reason?: string | null
          comments?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          credited_amount?: number | null
          deadline_date?: string | null
          deposit_amount?: number
          document_date?: string | null
          document_kind?: string | null
          document_path?: string | null
          escalated_at?: string | null
          escalated_reason?: string | null
          expected_amount?: number | null
          handover_at?: string | null
          handover_company?: string | null
          handover_mode?: string | null
          handover_note?: string | null
          handover_person?: string | null
          handover_place?: string | null
          id?: string
          invoice_number?: string | null
          last_reminder_at?: string | null
          notice_sent_at?: string | null
          or_number?: string | null
          photos?: string[]
          plate?: string | null
          reason?: string | null
          reception_comment?: string | null
          reception_confirmed_at?: string | null
          reception_requested_at?: string | null
          reception_status?: string | null
          ref_vehicle_id?: string | null
          reference?: string
          reminder_count?: number
          repair_order_id?: string | null
          return_type?: string
          share_enabled?: boolean
          share_token?: string | null
          shipment_mail_sent_at?: string | null
          shipment_note?: string | null
          shipment_photo?: string | null
          shipped_at?: string | null
          shipped_by?: string | null
          site_id?: string | null
          status?: string
          supplier_id?: string | null
          tracking_number?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "part_returns_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "bodyshop_cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_returns_ref_vehicle_id_fkey"
            columns: ["ref_vehicle_id"]
            isOneToOne: false
            referencedRelation: "ref_vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_returns_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_returns_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_returns_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      parts_events: {
        Row: {
          action: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          detail: Json | null
          entity: string
          entity_id: string | null
          id: string
          repair_order_id: string | null
          site_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          detail?: Json | null
          entity: string
          entity_id?: string | null
          id?: string
          repair_order_id?: string | null
          site_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          detail?: Json | null
          entity?: string
          entity_id?: string | null
          id?: string
          repair_order_id?: string | null
          site_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parts_events_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      parts_regularizations: {
        Row: {
          closed_at: string | null
          closed_by: string | null
          closed_by_name: string | null
          closing_comment: string | null
          comment: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          kind: string
          physical_reference: string | null
          plate: string | null
          repair_order_id: string | null
          site_id: string
          source_id: string | null
          source_table: string | null
          status: string
          supplier_id: string | null
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          closed_by?: string | null
          closed_by_name?: string | null
          closing_comment?: string | null
          comment?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          kind: string
          physical_reference?: string | null
          plate?: string | null
          repair_order_id?: string | null
          site_id: string
          source_id?: string | null
          source_table?: string | null
          status?: string
          supplier_id?: string | null
        }
        Update: {
          closed_at?: string | null
          closed_by?: string | null
          closed_by_name?: string | null
          closing_comment?: string | null
          comment?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          kind?: string
          physical_reference?: string | null
          plate?: string | null
          repair_order_id?: string | null
          site_id?: string
          source_id?: string | null
          source_table?: string | null
          status?: string
          supplier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parts_regularizations_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_regularizations_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_regularizations_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      pricing_grids: {
        Row: {
          created_at: string
          effective_from: string
          id: string
          name: string
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          effective_from: string
          id?: string
          name: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          effective_from?: string
          id?: string
          name?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      pricing_quote_lines: {
        Row: {
          block: string
          client_comment: string | null
          client_response: string
          computation: Json | null
          confidence: string
          created_at: string
          detail: string | null
          hours: number | null
          id: string
          label: string
          media_id: string | null
          needs_contact: boolean
          origin_point_key: string | null
          price_source: string
          priority: string
          quantity: number
          quote_id: string
          responded_at: string | null
          sort_order: number
          total_ht: number
          total_ttc: number
          unit_ht: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          block?: string
          client_comment?: string | null
          client_response?: string
          computation?: Json | null
          confidence?: string
          created_at?: string
          detail?: string | null
          hours?: number | null
          id?: string
          label: string
          media_id?: string | null
          needs_contact?: boolean
          origin_point_key?: string | null
          price_source?: string
          priority?: string
          quantity?: number
          quote_id: string
          responded_at?: string | null
          sort_order?: number
          total_ht?: number
          total_ttc?: number
          unit_ht?: number | null
          updated_at?: string
        }
        Update: {
          block?: string
          client_comment?: string | null
          client_response?: string
          computation?: Json | null
          confidence?: string
          created_at?: string
          detail?: string | null
          hours?: number | null
          id?: string
          label?: string
          media_id?: string | null
          needs_contact?: boolean
          origin_point_key?: string | null
          price_source?: string
          priority?: string
          quantity?: number
          quote_id?: string
          responded_at?: string | null
          sort_order?: number
          total_ht?: number
          total_ttc?: number
          unit_ht?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pricing_quote_lines_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "pricing_quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      pricing_quotes: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          plate: string | null
          rates_snapshot: Json | null
          ref_vehicle_id: string | null
          repair_order_id: string | null
          sent_at: string | null
          share_token: string
          site_id: string | null
          source_id: string | null
          source_module: string
          status: string
          total_ht: number
          total_ttc: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          plate?: string | null
          rates_snapshot?: Json | null
          ref_vehicle_id?: string | null
          repair_order_id?: string | null
          sent_at?: string | null
          share_token?: string
          site_id?: string | null
          source_id?: string | null
          source_module: string
          status?: string
          total_ht?: number
          total_ttc?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          plate?: string | null
          rates_snapshot?: Json | null
          ref_vehicle_id?: string | null
          repair_order_id?: string | null
          sent_at?: string | null
          share_token?: string
          site_id?: string | null
          source_id?: string | null
          source_module?: string
          status?: string
          total_ht?: number
          total_ttc?: number
          updated_at?: string
        }
        Relationships: []
      }
      pricing_rates: {
        Row: {
          amount_ht: number | null
          amount_ttc: number | null
          category: string
          code: string
          created_at: string
          grid_id: string
          id: string
          label: string
          sort_order: number
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_ht?: number | null
          amount_ttc?: number | null
          category: string
          code: string
          created_at?: string
          grid_id: string
          id?: string
          label: string
          sort_order?: number
          unit?: string
          updated_at?: string
        }
        Update: {
          amount_ht?: number | null
          amount_ttc?: number | null
          category?: string
          code?: string
          created_at?: string
          grid_id?: string
          id?: string
          label?: string
          sort_order?: number
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pricing_rates_grid_id_fkey"
            columns: ["grid_id"]
            isOneToOne: false
            referencedRelation: "pricing_grids"
            referencedColumns: ["id"]
          },
        ]
      }
      procurement_list_lines: {
        Row: {
          created_at: string
          designation: string
          generated_order_id: string | null
          generated_order_line_id: string | null
          id: string
          item_type: string
          list_id: string
          metadata: NonNullable<Json>
          original_text: string | null
          position: number
          quantity: number
          reference: string | null
          source_operation: string | null
          source_price_ht: number | null
          status: string
          supplier_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          designation: string
          generated_order_id?: string | null
          generated_order_line_id?: string | null
          id?: string
          item_type?: string
          list_id: string
          metadata?: NonNullable<Json>
          original_text?: string | null
          position?: number
          quantity?: number
          reference?: string | null
          source_operation?: string | null
          source_price_ht?: number | null
          status?: string
          supplier_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          designation?: string
          generated_order_id?: string | null
          generated_order_line_id?: string | null
          id?: string
          item_type?: string
          list_id?: string
          metadata?: NonNullable<Json>
          original_text?: string | null
          position?: number
          quantity?: number
          reference?: string | null
          source_operation?: string | null
          source_price_ht?: number | null
          status?: string
          supplier_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "procurement_list_lines_generated_order_id_fkey"
            columns: ["generated_order_id"]
            isOneToOne: false
            referencedRelation: "part_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_list_lines_generated_order_line_id_fkey"
            columns: ["generated_order_line_id"]
            isOneToOne: false
            referencedRelation: "part_order_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_list_lines_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "procurement_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_list_lines_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      procurement_lists: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          extraction_route: string | null
          id: string
          plate: string | null
          repair_order_id: string | null
          requested_or_number: string | null
          site_id: string
          source_document_id: string | null
          source_label: string | null
          source_type: string
          status: string
          updated_at: string
          warnings: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          extraction_route?: string | null
          id?: string
          plate?: string | null
          repair_order_id?: string | null
          requested_or_number?: string | null
          site_id: string
          source_document_id?: string | null
          source_label?: string | null
          source_type?: string
          status?: string
          updated_at?: string
          warnings?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          extraction_route?: string | null
          id?: string
          plate?: string | null
          repair_order_id?: string | null
          requested_or_number?: string | null
          site_id?: string
          source_document_id?: string | null
          source_label?: string | null
          source_type?: string
          status?: string
          updated_at?: string
          warnings?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "procurement_lists_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_lists_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_lists_source_document_id_fkey"
            columns: ["source_document_id"]
            isOneToOne: false
            referencedRelation: "inbox_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      productivity_entries: {
        Row: {
          created_at: string
          hours_billed: number | null
          hours_purchased: number | null
          hours_spent: number | null
          id: string
          import_id: string
          period_end: string
          period_start: string
          productivity_ratio: number | null
          profitability_ratio: number | null
          site_id: string | null
          updated_at: string
          user_id: string | null
          winmotor_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hours_billed?: number | null
          hours_purchased?: number | null
          hours_spent?: number | null
          id?: string
          import_id: string
          period_end: string
          period_start: string
          productivity_ratio?: number | null
          profitability_ratio?: number | null
          site_id?: string | null
          updated_at?: string
          user_id?: string | null
          winmotor_name: string
        }
        Update: {
          created_at?: string
          hours_billed?: number | null
          hours_purchased?: number | null
          hours_spent?: number | null
          id?: string
          import_id?: string
          period_end?: string
          period_start?: string
          productivity_ratio?: number | null
          profitability_ratio?: number | null
          site_id?: string | null
          updated_at?: string
          user_id?: string | null
          winmotor_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "productivity_entries_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "productivity_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "productivity_entries_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      productivity_imports: {
        Row: {
          created_at: string
          file_name: string | null
          id: string
          imported_by: string | null
          imported_by_name: string | null
          kind: string
          period_end: string
          period_start: string
          replaced_by: string | null
          site_id: string | null
          site_label: string | null
          status: string
          storage_path: string | null
          totals: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name?: string | null
          id?: string
          imported_by?: string | null
          imported_by_name?: string | null
          kind?: string
          period_end: string
          period_start: string
          replaced_by?: string | null
          site_id?: string | null
          site_label?: string | null
          status?: string
          storage_path?: string | null
          totals?: Json | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          file_name?: string | null
          id?: string
          imported_by?: string | null
          imported_by_name?: string | null
          kind?: string
          period_end?: string
          period_start?: string
          replaced_by?: string | null
          site_id?: string | null
          site_label?: string | null
          status?: string
          storage_path?: string | null
          totals?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "productivity_imports_replaced_by_fkey"
            columns: ["replaced_by"]
            isOneToOne: false
            referencedRelation: "productivity_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "productivity_imports_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          first_name: string | null
          gmail_allowed: boolean
          id: string
          last_name: string | null
          site_id: string | null
          site_scope: string
          status: string
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          first_name?: string | null
          gmail_allowed?: boolean
          id: string
          last_name?: string | null
          site_id?: string | null
          site_scope?: string
          status?: string
          updated_at?: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          first_name?: string | null
          gmail_allowed?: boolean
          id?: string
          last_name?: string | null
          site_id?: string | null
          site_scope?: string
          status?: string
          updated_at?: string
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      ref_vehicles: {
        Row: {
          body_type: string | null
          brand: string | null
          cnit: string | null
          co2_g_km: number | null
          color: string | null
          created_at: string
          ct_due_date: string | null
          ct_manually_corrected: boolean
          ct_photo_media_id: string | null
          ct_read_at: string | null
          ct_source: string | null
          curb_weight_kg: number | null
          d2_code: string | null
          delivery_date: string | null
          doors: number | null
          energy: string | null
          engine_code: string | null
          engine_size: string | null
          first_registration_date: string | null
          fiscal_power: number | null
          gearbox: string | null
          gearbox_code: string | null
          gvw_kg: number | null
          homologated_tire_size: string | null
          id: string
          import_id: string | null
          last_ct_date: string | null
          last_mileage: number | null
          last_mileage_at: string | null
          last_visit_at: string | null
          legacy_vehicle_id: string | null
          model: string | null
          next_ct_date: string | null
          next_service_at: string | null
          pollution_due_date: string | null
          power_hp: string | null
          power_kw: string | null
          previous_registration: string | null
          purchase_date: string | null
          range_name: string | null
          registration_display: string | null
          registration_normalized: string | null
          sale_date: string | null
          seats: number | null
          segment: string | null
          site_id: string | null
          source_raw: Json | null
          source_system: string
          source_vehicle_id: string | null
          tire_size_source: string | null
          trim_level: string | null
          tvv: string | null
          type_mine: string | null
          updated_at: string
          variant: string | null
          vehicle_type: string | null
          version: string | null
          vin: string | null
          vin_normalized: string | null
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          body_type?: string | null
          brand?: string | null
          cnit?: string | null
          co2_g_km?: number | null
          color?: string | null
          created_at?: string
          ct_due_date?: string | null
          ct_manually_corrected?: boolean
          ct_photo_media_id?: string | null
          ct_read_at?: string | null
          ct_source?: string | null
          curb_weight_kg?: number | null
          d2_code?: string | null
          delivery_date?: string | null
          doors?: number | null
          energy?: string | null
          engine_code?: string | null
          engine_size?: string | null
          first_registration_date?: string | null
          fiscal_power?: number | null
          gearbox?: string | null
          gearbox_code?: string | null
          gvw_kg?: number | null
          homologated_tire_size?: string | null
          id?: string
          import_id?: string | null
          last_ct_date?: string | null
          last_mileage?: number | null
          last_mileage_at?: string | null
          last_visit_at?: string | null
          legacy_vehicle_id?: string | null
          model?: string | null
          next_ct_date?: string | null
          next_service_at?: string | null
          pollution_due_date?: string | null
          power_hp?: string | null
          power_kw?: string | null
          previous_registration?: string | null
          purchase_date?: string | null
          range_name?: string | null
          registration_display?: string | null
          registration_normalized?: string | null
          sale_date?: string | null
          seats?: number | null
          segment?: string | null
          site_id?: string | null
          source_raw?: Json | null
          source_system?: string
          source_vehicle_id?: string | null
          tire_size_source?: string | null
          trim_level?: string | null
          tvv?: string | null
          type_mine?: string | null
          updated_at?: string
          variant?: string | null
          vehicle_type?: string | null
          version?: string | null
          vin?: string | null
          vin_normalized?: string | null
          weight_kg?: number | null
        }
        Update: {
          body_type?: string | null
          brand?: string | null
          cnit?: string | null
          co2_g_km?: number | null
          color?: string | null
          created_at?: string
          ct_due_date?: string | null
          ct_manually_corrected?: boolean
          ct_photo_media_id?: string | null
          ct_read_at?: string | null
          ct_source?: string | null
          curb_weight_kg?: number | null
          d2_code?: string | null
          delivery_date?: string | null
          doors?: number | null
          energy?: string | null
          engine_code?: string | null
          engine_size?: string | null
          first_registration_date?: string | null
          fiscal_power?: number | null
          gearbox?: string | null
          gearbox_code?: string | null
          gvw_kg?: number | null
          homologated_tire_size?: string | null
          id?: string
          import_id?: string | null
          last_ct_date?: string | null
          last_mileage?: number | null
          last_mileage_at?: string | null
          last_visit_at?: string | null
          legacy_vehicle_id?: string | null
          model?: string | null
          next_ct_date?: string | null
          next_service_at?: string | null
          pollution_due_date?: string | null
          power_hp?: string | null
          power_kw?: string | null
          previous_registration?: string | null
          purchase_date?: string | null
          range_name?: string | null
          registration_display?: string | null
          registration_normalized?: string | null
          sale_date?: string | null
          seats?: number | null
          segment?: string | null
          site_id?: string | null
          source_raw?: Json | null
          source_system?: string
          source_vehicle_id?: string | null
          tire_size_source?: string | null
          trim_level?: string | null
          tvv?: string | null
          type_mine?: string | null
          updated_at?: string
          variant?: string | null
          vehicle_type?: string | null
          version?: string | null
          vin?: string | null
          vin_normalized?: string | null
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ref_vehicles_ct_photo_media_id_fkey"
            columns: ["ct_photo_media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ref_vehicles_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ref_vehicles_legacy_vehicle_id_fkey"
            columns: ["legacy_vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ref_vehicles_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      repair_orders: {
        Row: {
          client_id: string | null
          client_remarks: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          delivery_at: string | null
          entry_at: string | null
          id: string
          internal_ref: string | null
          mileage_in: number | null
          or_date: string | null
          or_linked_at: string | null
          or_number: string | null
          or_source: string | null
          or_status: string
          record_type: string
          requested_work: string | null
          site_id: string | null
          status: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          client_remarks?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          delivery_at?: string | null
          entry_at?: string | null
          id?: string
          internal_ref?: string | null
          mileage_in?: number | null
          or_date?: string | null
          or_linked_at?: string | null
          or_number?: string | null
          or_source?: string | null
          or_status?: string
          record_type?: string
          requested_work?: string | null
          site_id?: string | null
          status?: string
          vehicle_id: string
        }
        Update: {
          client_id?: string | null
          client_remarks?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          delivery_at?: string | null
          entry_at?: string | null
          id?: string
          internal_ref?: string | null
          mileage_in?: number | null
          or_date?: string | null
          or_linked_at?: string | null
          or_number?: string | null
          or_source?: string | null
          or_status?: string
          record_type?: string
          requested_work?: string | null
          site_id?: string | null
          status?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "repair_orders_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_orders_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_orders_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      repair_price_rules: {
        Row: {
          action: string
          active: boolean
          amount: number | null
          created_at: string
          damage_type: string | null
          element_size: string | null
          id: string
          label: string
          manual_only: boolean
          site_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          active?: boolean
          amount?: number | null
          created_at?: string
          damage_type?: string | null
          element_size?: string | null
          id?: string
          label: string
          manual_only?: boolean
          site_id?: string | null
          updated_at?: string
        }
        Update: {
          action?: string
          active?: boolean
          amount?: number | null
          created_at?: string
          damage_type?: string | null
          element_size?: string | null
          id?: string
          label?: string
          manual_only?: boolean
          site_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "repair_price_rules_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      return_documents: {
        Row: {
          created_at: string
          filename: string | null
          id: string
          kind: string
          meta: Json | null
          mime_type: string | null
          return_id: string
          size_bytes: number | null
          source: string
          storage_path: string
          uploaded_by: string | null
          uploaded_by_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          filename?: string | null
          id?: string
          kind?: string
          meta?: Json | null
          mime_type?: string | null
          return_id: string
          size_bytes?: number | null
          source?: string
          storage_path: string
          uploaded_by?: string | null
          uploaded_by_name?: string | null
        }
        Update: {
          created_at?: string
          filename?: string | null
          id?: string
          kind?: string
          meta?: Json | null
          mime_type?: string | null
          return_id?: string
          size_bytes?: number | null
          source?: string
          storage_path?: string
          uploaded_by?: string | null
          uploaded_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "return_documents_return_id_fkey"
            columns: ["return_id"]
            isOneToOne: false
            referencedRelation: "part_returns"
            referencedColumns: ["id"]
          },
        ]
      }
      return_events: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          created_at: string
          detail: string | null
          id: string
          kind: string
          payload: Json | null
          return_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          detail?: string | null
          id?: string
          kind: string
          payload?: Json | null
          return_id: string
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          detail?: string | null
          id?: string
          kind?: string
          payload?: Json | null
          return_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "return_events_return_id_fkey"
            columns: ["return_id"]
            isOneToOne: false
            referencedRelation: "part_returns"
            referencedColumns: ["id"]
          },
        ]
      }
      return_reminders: {
        Row: {
          body: string | null
          created_at: string
          created_by: string | null
          error_message: string | null
          id: string
          level: number
          recipient: string | null
          return_ids: string[]
          sent_at: string
          status: string
          subject: string | null
          supplier_id: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          id?: string
          level?: number
          recipient?: string | null
          return_ids?: string[]
          sent_at?: string
          status?: string
          subject?: string | null
          supplier_id?: string | null
        }
        Update: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          id?: string
          level?: number
          recipient?: string | null
          return_ids?: string[]
          sent_at?: string
          status?: string
          subject?: string | null
          supplier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "return_reminders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      service_package_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          dedupe_key: string | null
          id: string
          import_id: string | null
          package_id: string | null
          previous: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          dedupe_key?: string | null
          id?: string
          import_id?: string | null
          package_id?: string | null
          previous: NonNullable<Json>
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          dedupe_key?: string | null
          id?: string
          import_id?: string | null
          package_id?: string | null
          previous?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "service_package_history_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "service_package_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_package_history_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "service_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      service_package_imports: {
        Row: {
          created_at: string
          file_name: string
          id: string
          imported_by: string | null
          imported_by_name: string | null
          lines_detected: number
          lines_imported: number
          lines_updated: number
          source_kind: string
          updated_at: string
          version_label: string | null
          warnings: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          id?: string
          imported_by?: string | null
          imported_by_name?: string | null
          lines_detected?: number
          lines_imported?: number
          lines_updated?: number
          source_kind: string
          updated_at?: string
          version_label?: string | null
          warnings?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: string
          imported_by?: string | null
          imported_by_name?: string | null
          lines_detected?: number
          lines_imported?: number
          lines_updated?: number
          source_kind?: string
          updated_at?: string
          version_label?: string | null
          warnings?: NonNullable<Json>
        }
        Relationships: []
      }
      service_packages: {
        Row: {
          active: boolean
          archived_at: string | null
          brand: string
          created_at: string
          dedupe_key: string | null
          description: string | null
          energies: string[]
          engine: string | null
          family: string | null
          generation: string | null
          hours: number | null
          id: string
          import_id: string | null
          imported_at: string | null
          imported_by: string | null
          label: string
          model: string | null
          notes: string | null
          operation_code: string
          operation_title: string | null
          parts_ht: number | null
          price_basis: string
          price_ht: number | null
          price_ttc: number | null
          rate_code: string
          segment: string | null
          source_file_name: string | null
          source_kind: string | null
          source_page: number | null
          source_version: string | null
          tier: string | null
          updated_at: string
          year_from: number | null
          year_to: number | null
          zone: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          archived_at?: string | null
          brand: string
          created_at?: string
          dedupe_key?: string | null
          description?: string | null
          energies?: string[]
          engine?: string | null
          family?: string | null
          generation?: string | null
          hours?: number | null
          id?: string
          import_id?: string | null
          imported_at?: string | null
          imported_by?: string | null
          label: string
          model?: string | null
          notes?: string | null
          operation_code: string
          operation_title?: string | null
          parts_ht?: number | null
          price_basis?: string
          price_ht?: number | null
          price_ttc?: number | null
          rate_code?: string
          segment?: string | null
          source_file_name?: string | null
          source_kind?: string | null
          source_page?: number | null
          source_version?: string | null
          tier?: string | null
          updated_at?: string
          year_from?: number | null
          year_to?: number | null
          zone?: string | null
        }
        Update: {
          active?: boolean
          archived_at?: string | null
          brand?: string
          created_at?: string
          dedupe_key?: string | null
          description?: string | null
          energies?: string[]
          engine?: string | null
          family?: string | null
          generation?: string | null
          hours?: number | null
          id?: string
          import_id?: string | null
          imported_at?: string | null
          imported_by?: string | null
          label?: string
          model?: string | null
          notes?: string | null
          operation_code?: string
          operation_title?: string | null
          parts_ht?: number | null
          price_basis?: string
          price_ht?: number | null
          price_ttc?: number | null
          rate_code?: string
          segment?: string | null
          source_file_name?: string | null
          source_kind?: string | null
          source_page?: number | null
          source_version?: string | null
          tier?: string | null
          updated_at?: string
          year_from?: number | null
          year_to?: number | null
          zone?: string | null
        }
        Relationships: []
      }
      sites: {
        Row: {
          active: boolean
          address: string | null
          city: string | null
          code: string | null
          contact_email: string | null
          created_at: string
          email_from_address: string
          email_from_name: string
          id: string
          is_default: boolean
          latitude: number | null
          legal_name: string | null
          logo_url: string | null
          longitude: number | null
          name: string
          phone: string | null
          postal_code: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          address?: string | null
          city?: string | null
          code?: string | null
          contact_email?: string | null
          created_at?: string
          email_from_address?: string
          email_from_name?: string
          id?: string
          is_default?: boolean
          latitude?: number | null
          legal_name?: string | null
          logo_url?: string | null
          longitude?: number | null
          name: string
          phone?: string | null
          postal_code?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          address?: string | null
          city?: string | null
          code?: string | null
          contact_email?: string | null
          created_at?: string
          email_from_address?: string
          email_from_name?: string
          id?: string
          is_default?: boolean
          latitude?: number | null
          legal_name?: string | null
          logo_url?: string | null
          longitude?: number | null
          name?: string
          phone?: string | null
          postal_code?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      stock_articles: {
        Row: {
          created_at: string
          created_by: string | null
          designation: string | null
          id: string
          is_oil: boolean
          last_purchase_at: string | null
          last_purchase_price: number | null
          last_supplier_id: string | null
          location: string | null
          logical_article_id: string | null
          opening_value_source: string | null
          pamp: number | null
          photo_path: string | null
          physical_reference: string
          reference_normalized: string
          site_id: string
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          designation?: string | null
          id?: string
          is_oil?: boolean
          last_purchase_at?: string | null
          last_purchase_price?: number | null
          last_supplier_id?: string | null
          location?: string | null
          logical_article_id?: string | null
          opening_value_source?: string | null
          pamp?: number | null
          photo_path?: string | null
          physical_reference: string
          reference_normalized: string
          site_id: string
          unit?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          designation?: string | null
          id?: string
          is_oil?: boolean
          last_purchase_at?: string | null
          last_purchase_price?: number | null
          last_supplier_id?: string | null
          location?: string | null
          logical_article_id?: string | null
          opening_value_source?: string | null
          pamp?: number | null
          photo_path?: string | null
          physical_reference?: string
          reference_normalized?: string
          site_id?: string
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_articles_last_supplier_id_fkey"
            columns: ["last_supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_articles_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          article_id: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          delta_allocated: number
          delta_available: number
          delta_quarantine: number
          id: string
          is_reversal: boolean
          movement_type: string
          part_return_id: string | null
          qty: number
          reason: string | null
          receipt_line_id: string | null
          reconciliation_link_id: string | null
          repair_order_id: string | null
          reversal_of: string | null
          site_id: string
          unit_cost: number | null
        }
        ComputedFields: never
        Insert: {
          article_id: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          delta_allocated?: number
          delta_available?: number
          delta_quarantine?: number
          id?: string
          is_reversal?: boolean
          movement_type: string
          part_return_id?: string | null
          qty: number
          reason?: string | null
          receipt_line_id?: string | null
          reconciliation_link_id?: string | null
          repair_order_id?: string | null
          reversal_of?: string | null
          site_id: string
          unit_cost?: number | null
        }
        Update: {
          article_id?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          delta_allocated?: number
          delta_available?: number
          delta_quarantine?: number
          id?: string
          is_reversal?: boolean
          movement_type?: string
          part_return_id?: string | null
          qty?: number
          reason?: string | null
          receipt_line_id?: string | null
          reconciliation_link_id?: string | null
          repair_order_id?: string | null
          reversal_of?: string | null
          site_id?: string
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "stock_articles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "stock_levels"
            referencedColumns: ["article_id"]
          },
          {
            foreignKeyName: "stock_movements_receipt_line_id_fkey"
            columns: ["receipt_line_id"]
            isOneToOne: false
            referencedRelation: "part_receipt_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reconciliation_link_id_fkey"
            columns: ["reconciliation_link_id"]
            isOneToOne: false
            referencedRelation: "winmotor_reconciliation_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reversal_of_fkey"
            columns: ["reversal_of"]
            isOneToOne: false
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_contacts: {
        Row: {
          active: boolean
          created_at: string
          email: string | null
          first_name: string | null
          id: string
          is_primary: boolean
          last_name: string | null
          mobile: string | null
          notes: string | null
          phone: string | null
          role_title: string | null
          service: string
          supplier_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          email?: string | null
          first_name?: string | null
          id?: string
          is_primary?: boolean
          last_name?: string | null
          mobile?: string | null
          notes?: string | null
          phone?: string | null
          role_title?: string | null
          service?: string
          supplier_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string | null
          first_name?: string | null
          id?: string
          is_primary?: boolean
          last_name?: string | null
          mobile?: string | null
          notes?: string | null
          phone?: string | null
          role_title?: string | null
          service?: string
          supplier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_contacts_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_cost_lines: {
        Row: {
          applied_at: string | null
          applied_cost: number | null
          article_id: string | null
          comment: string | null
          created_at: string
          created_by_name: string | null
          designation: string | null
          doc_kind: string
          document_id: string
          gap_abs: number | null
          id: string
          line_key: string
          pamp_after: number | null
          pamp_before: number | null
          physical_reference: string | null
          qty: number | null
          receipt_line_id: string | null
          reference_cost: number | null
          site_id: string
          status: string
          supplier_name: string | null
          unit_price_ht: number | null
          updated_at: string
          validated_by_name: string | null
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          applied_cost?: number | null
          article_id?: string | null
          comment?: string | null
          created_at?: string
          created_by_name?: string | null
          designation?: string | null
          doc_kind?: string
          document_id: string
          gap_abs?: number | null
          id?: string
          line_key: string
          pamp_after?: number | null
          pamp_before?: number | null
          physical_reference?: string | null
          qty?: number | null
          receipt_line_id?: string | null
          reference_cost?: number | null
          site_id: string
          status: string
          supplier_name?: string | null
          unit_price_ht?: number | null
          updated_at?: string
          validated_by_name?: string | null
        }
        Update: {
          applied_at?: string | null
          applied_cost?: number | null
          article_id?: string | null
          comment?: string | null
          created_at?: string
          created_by_name?: string | null
          designation?: string | null
          doc_kind?: string
          document_id?: string
          gap_abs?: number | null
          id?: string
          line_key?: string
          pamp_after?: number | null
          pamp_before?: number | null
          physical_reference?: string | null
          qty?: number | null
          receipt_line_id?: string | null
          reference_cost?: number | null
          site_id?: string
          status?: string
          supplier_name?: string | null
          unit_price_ht?: number | null
          updated_at?: string
          validated_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_cost_lines_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "stock_articles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_cost_lines_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "stock_levels"
            referencedColumns: ["article_id"]
          },
          {
            foreignKeyName: "supplier_cost_lines_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "inbox_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_cost_lines_receipt_line_id_fkey"
            columns: ["receipt_line_id"]
            isOneToOne: false
            referencedRelation: "part_receipt_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_cost_lines_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_doc_profiles: {
        Row: {
          doc_number_label: string | null
          header_tokens: string[]
          rules_success: number
          supplier_key: string
          supplier_name: string
          updated_at: string
          uses: number
        }
        ComputedFields: never
        Insert: {
          doc_number_label?: string | null
          header_tokens?: string[]
          rules_success?: number
          supplier_key: string
          supplier_name: string
          updated_at?: string
          uses?: number
        }
        Update: {
          doc_number_label?: string | null
          header_tokens?: string[]
          rules_success?: number
          supplier_key?: string
          supplier_name?: string
          updated_at?: string
          uses?: number
        }
        Relationships: []
      }
      suppliers: {
        Row: {
          active: boolean
          address: string | null
          avg_credit_days: number | null
          brands: string | null
          category: string | null
          city: string | null
          created_at: string
          default_carrier: string | null
          email: string | null
          escalation_email: string | null
          first_reminder_days: number
          group_name: string | null
          id: string
          max_reminders: number
          max_return_days: number | null
          name: string
          notes: string | null
          parts_contact: string | null
          phone: string | null
          postal_code: string | null
          reception_confirm_days: number
          reminder_interval_days: number
          reminders_enabled: boolean
          returns_contact: string | null
          returns_email: string | null
          sales_contact: string | null
          site_ids: string[]
          trade_name: string | null
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          address?: string | null
          avg_credit_days?: number | null
          brands?: string | null
          category?: string | null
          city?: string | null
          created_at?: string
          default_carrier?: string | null
          email?: string | null
          escalation_email?: string | null
          first_reminder_days?: number
          group_name?: string | null
          id?: string
          max_reminders?: number
          max_return_days?: number | null
          name: string
          notes?: string | null
          parts_contact?: string | null
          phone?: string | null
          postal_code?: string | null
          reception_confirm_days?: number
          reminder_interval_days?: number
          reminders_enabled?: boolean
          returns_contact?: string | null
          returns_email?: string | null
          sales_contact?: string | null
          site_ids?: string[]
          trade_name?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          active?: boolean
          address?: string | null
          avg_credit_days?: number | null
          brands?: string | null
          category?: string | null
          city?: string | null
          created_at?: string
          default_carrier?: string | null
          email?: string | null
          escalation_email?: string | null
          first_reminder_days?: number
          group_name?: string | null
          id?: string
          max_reminders?: number
          max_return_days?: number | null
          name?: string
          notes?: string | null
          parts_contact?: string | null
          phone?: string | null
          postal_code?: string | null
          reception_confirm_days?: number
          reminder_interval_days?: number
          reminders_enabled?: boolean
          returns_contact?: string | null
          returns_email?: string | null
          sales_contact?: string | null
          site_ids?: string[]
          trade_name?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      tire_brand_tiers: {
        Row: {
          active: boolean
          brand: string
          created_at: string
          id: string
          is_default: boolean
          site_id: string | null
          sort_order: number
          tier: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          brand: string
          created_at?: string
          id?: string
          is_default?: boolean
          site_id?: string | null
          sort_order?: number
          tier: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          brand?: string
          created_at?: string
          id?: string
          is_default?: boolean
          site_id?: string | null
          sort_order?: number
          tier?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tire_brand_tiers_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      tire_offers: {
        Row: {
          active: boolean
          availability: string | null
          brand: string
          created_at: string
          id: string
          load_index: string | null
          model: string
          mount_price_ttc: number
          price_date: string
          price_kind: string
          purchase_price_ht: number
          season: string
          size: string | null
          source: string
          source_url: string | null
          speed_index: string | null
          supplier_key: string | null
          supplier_ref: string | null
          tier: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          availability?: string | null
          brand: string
          created_at?: string
          id?: string
          load_index?: string | null
          model: string
          mount_price_ttc?: number
          price_date?: string
          price_kind?: string
          purchase_price_ht: number
          season: string
          size?: string | null
          source?: string
          source_url?: string | null
          speed_index?: string | null
          supplier_key?: string | null
          supplier_ref?: string | null
          tier: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          availability?: string | null
          brand?: string
          created_at?: string
          id?: string
          load_index?: string | null
          model?: string
          mount_price_ttc?: number
          price_date?: string
          price_kind?: string
          purchase_price_ht?: number
          season?: string
          size?: string | null
          source?: string
          source_url?: string | null
          speed_index?: string | null
          supplier_key?: string | null
          supplier_ref?: string | null
          tier?: string
          updated_at?: string
        }
        Relationships: []
      }
      tire_quote_offers: {
        Row: {
          availability: string | null
          brand: string | null
          compatibility: string | null
          consulted_at: string
          created_at: string
          final_payload: Json | null
          id: string
          initial_payload: Json | null
          inspection_id: string | null
          inspection_point_id: string | null
          kind: string
          load_index: string | null
          margin_ht: number | null
          model: string | null
          mount_package: string | null
          mount_total_ttc: number | null
          quantity: number
          season: string | null
          selected: boolean
          sell_price_ht: number | null
          size: string | null
          source_price_ht: number | null
          source_price_ttc: number | null
          speed_index: string | null
          supplier: string | null
          supplier_ref: string | null
          tier: string | null
          total_ht: number | null
          total_ttc: number | null
          total_vat: number | null
          updated_at: string
          wheel_code: string | null
        }
        ComputedFields: never
        Insert: {
          availability?: string | null
          brand?: string | null
          compatibility?: string | null
          consulted_at?: string
          created_at?: string
          final_payload?: Json | null
          id?: string
          initial_payload?: Json | null
          inspection_id?: string | null
          inspection_point_id?: string | null
          kind: string
          load_index?: string | null
          margin_ht?: number | null
          model?: string | null
          mount_package?: string | null
          mount_total_ttc?: number | null
          quantity?: number
          season?: string | null
          selected?: boolean
          sell_price_ht?: number | null
          size?: string | null
          source_price_ht?: number | null
          source_price_ttc?: number | null
          speed_index?: string | null
          supplier?: string | null
          supplier_ref?: string | null
          tier?: string | null
          total_ht?: number | null
          total_ttc?: number | null
          total_vat?: number | null
          updated_at?: string
          wheel_code?: string | null
        }
        Update: {
          availability?: string | null
          brand?: string | null
          compatibility?: string | null
          consulted_at?: string
          created_at?: string
          final_payload?: Json | null
          id?: string
          initial_payload?: Json | null
          inspection_id?: string | null
          inspection_point_id?: string | null
          kind?: string
          load_index?: string | null
          margin_ht?: number | null
          model?: string | null
          mount_package?: string | null
          mount_total_ttc?: number | null
          quantity?: number
          season?: string | null
          selected?: boolean
          sell_price_ht?: number | null
          size?: string | null
          source_price_ht?: number | null
          source_price_ttc?: number | null
          speed_index?: string | null
          supplier?: string | null
          supplier_ref?: string | null
          tier?: string | null
          total_ht?: number | null
          total_ttc?: number | null
          total_vat?: number | null
          updated_at?: string
          wheel_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tire_quote_offers_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "vehicle_inspections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tire_quote_offers_inspection_point_id_fkey"
            columns: ["inspection_point_id"]
            isOneToOne: false
            referencedRelation: "inspection_points"
            referencedColumns: ["id"]
          },
        ]
      }
      tire_quotes: {
        Row: {
          created_at: string
          customer_name: string | null
          diameter: string | null
          height: string | null
          id: string
          load_index: string | null
          margin_adjustment_pct: number
          offers: NonNullable<Json>
          plate: string | null
          quantity: number
          requested_brand: string | null
          site_id: string | null
          site_label: string | null
          size: string
          speed_index: string | null
          user_id: string | null
          user_name: string | null
          vehicle_label: string | null
          width: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_name?: string | null
          diameter?: string | null
          height?: string | null
          id?: string
          load_index?: string | null
          margin_adjustment_pct?: number
          offers?: NonNullable<Json>
          plate?: string | null
          quantity?: number
          requested_brand?: string | null
          site_id?: string | null
          site_label?: string | null
          size: string
          speed_index?: string | null
          user_id?: string | null
          user_name?: string | null
          vehicle_label?: string | null
          width?: string | null
        }
        Update: {
          created_at?: string
          customer_name?: string | null
          diameter?: string | null
          height?: string | null
          id?: string
          load_index?: string | null
          margin_adjustment_pct?: number
          offers?: NonNullable<Json>
          plate?: string | null
          quantity?: number
          requested_brand?: string | null
          site_id?: string | null
          site_label?: string | null
          size?: string
          speed_index?: string | null
          user_id?: string | null
          user_name?: string | null
          vehicle_label?: string | null
          width?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tire_quotes_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      tire_step_analyses: {
        Row: {
          corrected: Json | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          model: string | null
          or_number: string | null
          photo_paths: string[]
          plate: string | null
          position: string | null
          result: NonNullable<Json>
          site_id: string | null
        }
        ComputedFields: never
        Insert: {
          corrected?: Json | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          model?: string | null
          or_number?: string | null
          photo_paths?: string[]
          plate?: string | null
          position?: string | null
          result?: NonNullable<Json>
          site_id?: string | null
        }
        Update: {
          corrected?: Json | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          model?: string | null
          or_number?: string | null
          photo_paths?: string[]
          plate?: string | null
          position?: string | null
          result?: NonNullable<Json>
          site_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tire_step_analyses_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      tire_supplier_site_settings: {
        Row: {
          default_supplier: string
          districash_account: string | null
          districash_last_test_at: string | null
          districash_last_test_message: string | null
          districash_last_test_ok: boolean | null
          site_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          default_supplier?: string
          districash_account?: string | null
          districash_last_test_at?: string | null
          districash_last_test_message?: string | null
          districash_last_test_ok?: boolean | null
          site_id: string
          updated_at?: string
        }
        Update: {
          default_supplier?: string
          districash_account?: string | null
          districash_last_test_at?: string | null
          districash_last_test_message?: string | null
          districash_last_test_ok?: boolean | null
          site_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tire_supplier_site_settings_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: true
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      tire_web_appointment_requests: {
        Row: {
          consent_at: string
          created_at: string
          customer_name: string
          email: string | null
          handled_at: string | null
          handled_by: string | null
          id: string
          internal_note: string | null
          ip_hash: string | null
          message: string | null
          notification_error: string | null
          notification_status: string
          notified_at: string | null
          offer_snapshot: NonNullable<Json>
          origin: string | null
          phone: string | null
          plate: string | null
          preferred_slots: NonNullable<Json>
          quote_id: string
          selected_season: string
          selected_tier: string
          site_choice_method: string | null
          site_id: string | null
          status: string
          suggested_site_id: string | null
        }
        ComputedFields: never
        Insert: {
          consent_at: string
          created_at?: string
          customer_name: string
          email?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          internal_note?: string | null
          ip_hash?: string | null
          message?: string | null
          notification_error?: string | null
          notification_status?: string
          notified_at?: string | null
          offer_snapshot: NonNullable<Json>
          origin?: string | null
          phone?: string | null
          plate?: string | null
          preferred_slots?: NonNullable<Json>
          quote_id: string
          selected_season: string
          selected_tier: string
          site_choice_method?: string | null
          site_id?: string | null
          status?: string
          suggested_site_id?: string | null
        }
        Update: {
          consent_at?: string
          created_at?: string
          customer_name?: string
          email?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          internal_note?: string | null
          ip_hash?: string | null
          message?: string | null
          notification_error?: string | null
          notification_status?: string
          notified_at?: string | null
          offer_snapshot?: NonNullable<Json>
          origin?: string | null
          phone?: string | null
          plate?: string | null
          preferred_slots?: NonNullable<Json>
          quote_id?: string
          selected_season?: string
          selected_tier?: string
          site_choice_method?: string | null
          site_id?: string | null
          status?: string
          suggested_site_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tire_web_appointment_requests_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "tire_web_quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tire_web_appointment_requests_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tire_web_appointment_requests_suggested_site_id_fkey"
            columns: ["suggested_site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      tire_web_quote_quota: {
        Row: {
          bucket: string
          hits: number
          window_start: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          hits?: number
          window_start: string
        }
        Update: {
          bucket?: string
          hits?: number
          window_start?: string
        }
        Relationships: []
      }
      tire_web_quote_settings: {
        Row: {
          allowed_origin: string | null
          allowed_origins: string[]
          created_at: string
          enabled: boolean
          id: boolean
          quota_global_per_hour: number
          quota_ip_per_10min: number
          site_id: string | null
          updated_at: string
          updated_by: string | null
          web_supplier: string | null
        }
        ComputedFields: never
        Insert: {
          allowed_origin?: string | null
          allowed_origins?: string[]
          created_at?: string
          enabled?: boolean
          id?: boolean
          quota_global_per_hour?: number
          quota_ip_per_10min?: number
          site_id?: string | null
          updated_at?: string
          updated_by?: string | null
          web_supplier?: string | null
        }
        Update: {
          allowed_origin?: string | null
          allowed_origins?: string[]
          created_at?: string
          enabled?: boolean
          id?: boolean
          quota_global_per_hour?: number
          quota_ip_per_10min?: number
          site_id?: string | null
          updated_at?: string
          updated_by?: string | null
          web_supplier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tire_web_quote_settings_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      tire_web_quotes: {
        Row: {
          cases: NonNullable<Json>
          created_at: string
          expires_at: string
          id: string
          request: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          cases: NonNullable<Json>
          created_at?: string
          expires_at: string
          id: string
          request: NonNullable<Json>
        }
        Update: {
          cases?: NonNullable<Json>
          created_at?: string
          expires_at?: string
          id?: string
          request?: NonNullable<Json>
        }
        Relationships: []
      }
      tour_notification_claims: {
        Row: {
          attempt: number
          created_at: string
          error_message: string | null
          id: string
          inspection_id: string
          provider_id: string | null
          recipient: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempt?: number
          created_at?: string
          error_message?: string | null
          id?: string
          inspection_id: string
          provider_id?: string | null
          recipient: string
          status?: string
          updated_at?: string
        }
        Update: {
          attempt?: number
          created_at?: string
          error_message?: string | null
          id?: string
          inspection_id?: string
          provider_id?: string | null
          recipient?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tour_notification_claims_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "vehicle_inspections"
            referencedColumns: ["id"]
          },
        ]
      }
      tour_notification_recipients: {
        Row: {
          active: boolean
          created_at: string
          email: string
          id: string
          label: string | null
          site_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          email: string
          id?: string
          label?: string | null
          site_id?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string
          id?: string
          label?: string | null
          site_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tour_notification_recipients_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      tour_notifications: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          inspection_id: string
          photo_count: number
          recipients: string[]
          sent_at: string | null
          status: string
          triggered_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          inspection_id: string
          photo_count?: number
          recipients?: string[]
          sent_at?: string | null
          status?: string
          triggered_by?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          inspection_id?: string
          photo_count?: number
          recipients?: string[]
          sent_at?: string | null
          status?: string
          triggered_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tour_notifications_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "vehicle_inspections"
            referencedColumns: ["id"]
          },
        ]
      }
      tyre_rpt_contact_log: {
        Row: {
          attempts: number
          brand: string | null
          created_at: string
          email: string
          error_code: string | null
          is_test: boolean
          last_attempt_at: string
          load_index: string | null
          message: string | null
          model: string | null
          name: string
          phone: string
          quantity: number | null
          quote_id: string
          request_id: string
          season: string
          site_key: string
          size: string | null
          speed_index: string | null
          status: string
          tier: string
          total_label: string | null
          total_ttc_cents: number | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          brand?: string | null
          created_at?: string
          email: string
          error_code?: string | null
          is_test?: boolean
          last_attempt_at?: string
          load_index?: string | null
          message?: string | null
          model?: string | null
          name: string
          phone: string
          quantity?: number | null
          quote_id: string
          request_id: string
          season: string
          site_key: string
          size?: string | null
          speed_index?: string | null
          status: string
          tier: string
          total_label?: string | null
          total_ttc_cents?: number | null
          visitor_id?: string | null
        }
        Update: {
          attempts?: number
          brand?: string | null
          created_at?: string
          email?: string
          error_code?: string | null
          is_test?: boolean
          last_attempt_at?: string
          load_index?: string | null
          message?: string | null
          model?: string | null
          name?: string
          phone?: string
          quantity?: number | null
          quote_id?: string
          request_id?: string
          season?: string
          site_key?: string
          size?: string | null
          speed_index?: string | null
          status?: string
          tier?: string
          total_label?: string | null
          total_ttc_cents?: number | null
          visitor_id?: string | null
        }
        Relationships: []
      }
      tyre_rpt_daily_counters: {
        Row: {
          metric: string
          report_date: string
          value: number
        }
        ComputedFields: never
        Insert: {
          metric: string
          report_date: string
          value: number
        }
        Update: {
          metric?: string
          report_date?: string
          value?: number
        }
        Relationships: []
      }
      tyre_rpt_daily_reports: {
        Row: {
          attempts: number
          created_at: string
          error_code: string | null
          finished_at: string | null
          provider_id: string | null
          report_date: string
          send_key: string | null
          snapshot_counters: Json | null
          snapshot_csv: string | null
          snapshot_html: string | null
          snapshot_subject: string | null
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          error_code?: string | null
          finished_at?: string | null
          provider_id?: string | null
          report_date: string
          send_key?: string | null
          snapshot_counters?: Json | null
          snapshot_csv?: string | null
          snapshot_html?: string | null
          snapshot_subject?: string | null
          started_at?: string
          status: string
        }
        Update: {
          attempts?: number
          created_at?: string
          error_code?: string | null
          finished_at?: string | null
          provider_id?: string | null
          report_date?: string
          send_key?: string | null
          snapshot_counters?: Json | null
          snapshot_csv?: string | null
          snapshot_html?: string | null
          snapshot_subject?: string | null
          started_at?: string
          status?: string
        }
        Relationships: []
      }
      tyre_rpt_events: {
        Row: {
          consent: boolean
          device: string | null
          event_id: string
          is_test: boolean
          occurred_at: string
          offer_brand: string | null
          offer_verified: boolean
          page: string | null
          paris_day: string
          paris_hour: number
          paris_weekday: number
          quantity: number | null
          quote_id: string | null
          received_at: string
          season: string | null
          session_id: string | null
          site_key: string | null
          size: string | null
          tier: string | null
          type: string
          utm_campaign: string | null
          utm_medium: string | null
          utm_source: string | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          consent: boolean
          device?: string | null
          event_id: string
          is_test?: boolean
          occurred_at: string
          offer_brand?: string | null
          offer_verified?: boolean
          page?: string | null
          paris_day: string
          paris_hour: number
          paris_weekday: number
          quantity?: number | null
          quote_id?: string | null
          received_at?: string
          season?: string | null
          session_id?: string | null
          site_key?: string | null
          size?: string | null
          tier?: string | null
          type: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          visitor_id?: string | null
        }
        Update: {
          consent?: boolean
          device?: string | null
          event_id?: string
          is_test?: boolean
          occurred_at?: string
          offer_brand?: string | null
          offer_verified?: boolean
          page?: string | null
          paris_day?: string
          paris_hour?: number
          paris_weekday?: number
          quantity?: number | null
          quote_id?: string | null
          received_at?: string
          season?: string | null
          session_id?: string | null
          site_key?: string | null
          size?: string | null
          tier?: string | null
          type?: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          visitor_id?: string | null
        }
        Relationships: []
      }
      tyre_rpt_settings: {
        Row: {
          contact_log_enabled: boolean
          events_enabled: boolean
          id: number
          instrumentation_started_at: string | null
          report_enabled: boolean
          retention_days: number
          test_email_domains: string[]
          test_emails: string[]
          test_visitor_ids: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_log_enabled?: boolean
          events_enabled?: boolean
          id?: number
          instrumentation_started_at?: string | null
          report_enabled?: boolean
          retention_days?: number
          test_email_domains?: string[]
          test_emails?: string[]
          test_visitor_ids?: string[]
          updated_at?: string
        }
        Update: {
          contact_log_enabled?: boolean
          events_enabled?: boolean
          id?: number
          instrumentation_started_at?: string | null
          report_enabled?: boolean
          retention_days?: number
          test_email_domains?: string[]
          test_emails?: string[]
          test_visitor_ids?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      user_functions: {
        Row: {
          created_at: string
          function_key: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          function_key: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          function_key?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      user_module_access: {
        Row: {
          allowed: boolean
          created_at: string
          id: string
          module_key: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allowed?: boolean
          created_at?: string
          id?: string
          module_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          allowed?: boolean
          created_at?: string
          id?: string
          module_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_sites: {
        Row: {
          created_at: string
          id: string
          site_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          site_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          site_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_sites_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_equivalences: {
        Row: {
          active: boolean
          body_type: string | null
          brand_a: string
          brand_b: string
          confidence: string
          created_at: string
          created_by: string | null
          engine: string | null
          generation: string | null
          id: string
          model_a: string
          model_b: string
          reason: string | null
          scope: string
          segment: string | null
          updated_at: string
          year_from: number | null
          year_to: number | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          body_type?: string | null
          brand_a: string
          brand_b: string
          confidence?: string
          created_at?: string
          created_by?: string | null
          engine?: string | null
          generation?: string | null
          id?: string
          model_a: string
          model_b: string
          reason?: string | null
          scope?: string
          segment?: string | null
          updated_at?: string
          year_from?: number | null
          year_to?: number | null
        }
        Update: {
          active?: boolean
          body_type?: string | null
          brand_a?: string
          brand_b?: string
          confidence?: string
          created_at?: string
          created_by?: string | null
          engine?: string | null
          generation?: string | null
          id?: string
          model_a?: string
          model_b?: string
          reason?: string | null
          scope?: string
          segment?: string | null
          updated_at?: string
          year_from?: number | null
          year_to?: number | null
        }
        Relationships: []
      }
      vehicle_expertises: {
        Row: {
          brand: string | null
          buyback_value: number | null
          client_id: string | null
          color: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          customer_id: string | null
          energy: string | null
          expertise_type: string
          exterior_condition: string | null
          first_registration: string | null
          general_comment: string | null
          id: string
          interior_condition: string | null
          keys_count: string | null
          last_sent_at: string | null
          last_sent_to: string | null
          market_value: number | null
          mileage: number | null
          model: string | null
          owner_name: string | null
          plate: string | null
          pricing_grid_id: string | null
          pricing_snapshot: Json | null
          ref_vehicle_id: string | null
          registration_doc: string
          repair_order_id: string | null
          share_token: string
          site_id: string | null
          status: string
          step: string
          updated_at: string
          valuation_comment: string | null
          vehicle_id: string | null
          version: string | null
          vin: string | null
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          buyback_value?: number | null
          client_id?: string | null
          color?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          customer_id?: string | null
          energy?: string | null
          expertise_type?: string
          exterior_condition?: string | null
          first_registration?: string | null
          general_comment?: string | null
          id?: string
          interior_condition?: string | null
          keys_count?: string | null
          last_sent_at?: string | null
          last_sent_to?: string | null
          market_value?: number | null
          mileage?: number | null
          model?: string | null
          owner_name?: string | null
          plate?: string | null
          pricing_grid_id?: string | null
          pricing_snapshot?: Json | null
          ref_vehicle_id?: string | null
          registration_doc?: string
          repair_order_id?: string | null
          share_token?: string
          site_id?: string | null
          status?: string
          step?: string
          updated_at?: string
          valuation_comment?: string | null
          vehicle_id?: string | null
          version?: string | null
          vin?: string | null
        }
        Update: {
          brand?: string | null
          buyback_value?: number | null
          client_id?: string | null
          color?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          customer_id?: string | null
          energy?: string | null
          expertise_type?: string
          exterior_condition?: string | null
          first_registration?: string | null
          general_comment?: string | null
          id?: string
          interior_condition?: string | null
          keys_count?: string | null
          last_sent_at?: string | null
          last_sent_to?: string | null
          market_value?: number | null
          mileage?: number | null
          model?: string | null
          owner_name?: string | null
          plate?: string | null
          pricing_grid_id?: string | null
          pricing_snapshot?: Json | null
          ref_vehicle_id?: string | null
          registration_doc?: string
          repair_order_id?: string | null
          share_token?: string
          site_id?: string | null
          status?: string
          step?: string
          updated_at?: string
          valuation_comment?: string | null
          vehicle_id?: string | null
          version?: string | null
          vin?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_expertises_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_expertises_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_expertises_pricing_grid_id_fkey"
            columns: ["pricing_grid_id"]
            isOneToOne: false
            referencedRelation: "pricing_grids"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_expertises_ref_vehicle_id_fkey"
            columns: ["ref_vehicle_id"]
            isOneToOne: false
            referencedRelation: "ref_vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_expertises_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_expertises_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_expertises_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_handovers: {
        Row: {
          address: string | null
          checklist: NonNullable<Json>
          created_at: string
          created_by: string | null
          customer_name: string | null
          customer_phone: string | null
          done_at: string | null
          id: string
          kind: string
          model: string | null
          notes: string | null
          plate: string | null
          scheduled_at: string | null
          site_id: string | null
          status: string
          updated_at: string
          vin: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          checklist?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          done_at?: string | null
          id?: string
          kind?: string
          model?: string | null
          notes?: string | null
          plate?: string | null
          scheduled_at?: string | null
          site_id?: string | null
          status?: string
          updated_at?: string
          vin?: string | null
        }
        Update: {
          address?: string | null
          checklist?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          done_at?: string | null
          id?: string
          kind?: string
          model?: string | null
          notes?: string | null
          plate?: string | null
          scheduled_at?: string | null
          site_id?: string | null
          status?: string
          updated_at?: string
          vin?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_handovers_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_inspections: {
        Row: {
          archived_at: string | null
          archived_by: string | null
          archived_by_name: string | null
          client_content_updated_at: string | null
          close_source: string | null
          completed_at: string | null
          completed_by: string | null
          completed_by_name: string | null
          control_type: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          creation_source: string | null
          current_zone_index: number
          duration_seconds: number | null
          finished_at: string | null
          id: string
          inspection_type: string
          last_modified_at: string | null
          last_modified_by: string | null
          last_modified_by_name: string | null
          last_sent_at: string | null
          last_sent_by: string | null
          last_sent_by_name: string | null
          last_sent_to: string | null
          mileage: number | null
          repair_order_id: string
          share_token: string
          site_id: string | null
          started_at: string | null
          started_by: string | null
          started_by_name: string | null
          status: string
          updated_at: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          archived_by?: string | null
          archived_by_name?: string | null
          client_content_updated_at?: string | null
          close_source?: string | null
          completed_at?: string | null
          completed_by?: string | null
          completed_by_name?: string | null
          control_type?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          creation_source?: string | null
          current_zone_index?: number
          duration_seconds?: number | null
          finished_at?: string | null
          id?: string
          inspection_type: string
          last_modified_at?: string | null
          last_modified_by?: string | null
          last_modified_by_name?: string | null
          last_sent_at?: string | null
          last_sent_by?: string | null
          last_sent_by_name?: string | null
          last_sent_to?: string | null
          mileage?: number | null
          repair_order_id: string
          share_token?: string
          site_id?: string | null
          started_at?: string | null
          started_by?: string | null
          started_by_name?: string | null
          status?: string
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          archived_at?: string | null
          archived_by?: string | null
          archived_by_name?: string | null
          client_content_updated_at?: string | null
          close_source?: string | null
          completed_at?: string | null
          completed_by?: string | null
          completed_by_name?: string | null
          control_type?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          creation_source?: string | null
          current_zone_index?: number
          duration_seconds?: number | null
          finished_at?: string | null
          id?: string
          inspection_type?: string
          last_modified_at?: string | null
          last_modified_by?: string | null
          last_modified_by_name?: string | null
          last_sent_at?: string | null
          last_sent_by?: string | null
          last_sent_by_name?: string | null
          last_sent_to?: string | null
          mileage?: number | null
          repair_order_id?: string
          share_token?: string
          site_id?: string | null
          started_at?: string | null
          started_by?: string | null
          started_by_name?: string | null
          status?: string
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_inspections_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_inspections_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_inspections_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_mileage_history: {
        Row: {
          created_at: string
          created_by: string | null
          expertise_id: string | null
          id: string
          import_id: string | null
          inspection_id: string | null
          measured_at: string | null
          media_id: string | null
          mileage: number
          source: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expertise_id?: string | null
          id?: string
          import_id?: string | null
          inspection_id?: string | null
          measured_at?: string | null
          media_id?: string | null
          mileage: number
          source?: string
          vehicle_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expertise_id?: string | null
          id?: string
          import_id?: string | null
          inspection_id?: string | null
          measured_at?: string | null
          media_id?: string | null
          mileage?: number
          source?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_mileage_history_expertise_id_fkey"
            columns: ["expertise_id"]
            isOneToOne: false
            referencedRelation: "vehicle_expertises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_mileage_history_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_mileage_history_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "vehicle_inspections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_mileage_history_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_mileage_history_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "ref_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicles: {
        Row: {
          brand: string | null
          client_id: string | null
          created_at: string
          ct_due_date: string | null
          ct_manually_corrected: boolean
          ct_photo_media_id: string | null
          ct_read_at: string | null
          ct_source: string | null
          delivery_date: string | null
          delivery_date_source: string | null
          first_registration: string | null
          first_registration_source: string | null
          id: string
          last_mileage: number | null
          last_mileage_at: string | null
          last_vo_sale_date: string | null
          model: string | null
          plate: string
          plate_normalized: string
          pollution_due_date: string | null
          tapv: string | null
          tire_size_confirmed_at: string | null
          tire_size_front: string | null
          tire_size_rear: string | null
          vin: string | null
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          client_id?: string | null
          created_at?: string
          ct_due_date?: string | null
          ct_manually_corrected?: boolean
          ct_photo_media_id?: string | null
          ct_read_at?: string | null
          ct_source?: string | null
          delivery_date?: string | null
          delivery_date_source?: string | null
          first_registration?: string | null
          first_registration_source?: string | null
          id?: string
          last_mileage?: number | null
          last_mileage_at?: string | null
          last_vo_sale_date?: string | null
          model?: string | null
          plate: string
          plate_normalized: string
          pollution_due_date?: string | null
          tapv?: string | null
          tire_size_confirmed_at?: string | null
          tire_size_front?: string | null
          tire_size_rear?: string | null
          vin?: string | null
        }
        Update: {
          brand?: string | null
          client_id?: string | null
          created_at?: string
          ct_due_date?: string | null
          ct_manually_corrected?: boolean
          ct_photo_media_id?: string | null
          ct_read_at?: string | null
          ct_source?: string | null
          delivery_date?: string | null
          delivery_date_source?: string | null
          first_registration?: string | null
          first_registration_source?: string | null
          id?: string
          last_mileage?: number | null
          last_mileage_at?: string | null
          last_vo_sale_date?: string | null
          model?: string | null
          plate?: string
          plate_normalized?: string
          pollution_due_date?: string | null
          tapv?: string | null
          tire_size_confirmed_at?: string | null
          tire_size_front?: string | null
          tire_size_rear?: string | null
          vin?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_ct_photo_media_id_fkey"
            columns: ["ct_photo_media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
        ]
      }
      winmotor_agent_jobs: {
        Row: {
          agent_id: string | null
          attempts: number
          claimed_at: string | null
          command: string
          created_at: string
          error: string | null
          finished_at: string | null
          id: string
          max_attempts: number
          payload: NonNullable<Json>
          priority: number
          queued_at: string
          requested_by: string | null
          result: Json | null
          site_id: string
          started_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          attempts?: number
          claimed_at?: string | null
          command: string
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          max_attempts?: number
          payload?: NonNullable<Json>
          priority?: number
          queued_at?: string
          requested_by?: string | null
          result?: Json | null
          site_id: string
          started_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          agent_id?: string | null
          attempts?: number
          claimed_at?: string | null
          command?: string
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          max_attempts?: number
          payload?: NonNullable<Json>
          priority?: number
          queued_at?: string
          requested_by?: string | null
          result?: Json | null
          site_id?: string
          started_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "winmotor_agent_jobs_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "winmotor_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "winmotor_agent_jobs_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      winmotor_agents: {
        Row: {
          agent_key: string
          created_at: string
          enabled: boolean
          id: string
          last_seen_at: string | null
          last_status: NonNullable<Json>
          name: string
          site_id: string
          token_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_key: string
          created_at?: string
          enabled?: boolean
          id?: string
          last_seen_at?: string | null
          last_status?: NonNullable<Json>
          name: string
          site_id: string
          token_hash: string
          updated_at?: string
        }
        Update: {
          agent_key?: string
          created_at?: string
          enabled?: boolean
          id?: string
          last_seen_at?: string | null
          last_status?: NonNullable<Json>
          name?: string
          site_id?: string
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "winmotor_agents_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      winmotor_import_batches: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          date_max: string | null
          date_min: string | null
          encoding: string | null
          file_hash: string
          file_name: string
          file_size: number | null
          id: string
          import_type: string
          invoices_created: number
          invoices_seen: number
          invoices_unchanged: number
          invoices_updated: number
          lines_inserted: number
          report: Json | null
          rows_recovered: number
          rows_rejected: number
          rows_total: number
          site_id: string
          status: string
          storage_path: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          date_max?: string | null
          date_min?: string | null
          encoding?: string | null
          file_hash: string
          file_name: string
          file_size?: number | null
          id?: string
          import_type: string
          invoices_created?: number
          invoices_seen?: number
          invoices_unchanged?: number
          invoices_updated?: number
          lines_inserted?: number
          report?: Json | null
          rows_recovered?: number
          rows_rejected?: number
          rows_total?: number
          site_id: string
          status?: string
          storage_path?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          date_max?: string | null
          date_min?: string | null
          encoding?: string | null
          file_hash?: string
          file_name?: string
          file_size?: number | null
          id?: string
          import_type?: string
          invoices_created?: number
          invoices_seen?: number
          invoices_unchanged?: number
          invoices_updated?: number
          lines_inserted?: number
          report?: Json | null
          rows_recovered?: number
          rows_rejected?: number
          rows_total?: number
          site_id?: string
          status?: string
          storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "winmotor_import_batches_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      winmotor_import_rejects: {
        Row: {
          batch_id: string
          created_at: string
          id: string
          line_no: number | null
          raw_text: string | null
          reason: string
          site_id: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          created_at?: string
          id?: string
          line_no?: number | null
          raw_text?: string | null
          reason: string
          site_id: string
        }
        Update: {
          batch_id?: string
          created_at?: string
          id?: string
          line_no?: number | null
          raw_text?: string | null
          reason?: string
          site_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "winmotor_import_rejects_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "winmotor_import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "winmotor_import_rejects_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      winmotor_invoice_lines: {
        Row: {
          active: boolean
          activity: string | null
          batch_id: string | null
          counts_hours: boolean
          counts_revenue: boolean
          created_at: string
          designation: string | null
          discount_pct: number | null
          extra: Json | null
          family: string | null
          id: string
          invoice_id: string
          line_kind: string
          line_type: string | null
          net_ht: number | null
          qty: number | null
          reference: string | null
          reference_normalized: string | null
          site_id: string
          source_seq: number | null
          superseded_at: string | null
          unit_price_ht: number | null
          vat_code: string | null
          vat_rate: number | null
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          activity?: string | null
          batch_id?: string | null
          counts_hours?: boolean
          counts_revenue?: boolean
          created_at?: string
          designation?: string | null
          discount_pct?: number | null
          extra?: Json | null
          family?: string | null
          id?: string
          invoice_id: string
          line_kind?: string
          line_type?: string | null
          net_ht?: number | null
          qty?: number | null
          reference?: string | null
          reference_normalized?: string | null
          site_id: string
          source_seq?: number | null
          superseded_at?: string | null
          unit_price_ht?: number | null
          vat_code?: string | null
          vat_rate?: number | null
          version?: number
        }
        Update: {
          active?: boolean
          activity?: string | null
          batch_id?: string | null
          counts_hours?: boolean
          counts_revenue?: boolean
          created_at?: string
          designation?: string | null
          discount_pct?: number | null
          extra?: Json | null
          family?: string | null
          id?: string
          invoice_id?: string
          line_kind?: string
          line_type?: string | null
          net_ht?: number | null
          qty?: number | null
          reference?: string | null
          reference_normalized?: string | null
          site_id?: string
          source_seq?: number | null
          superseded_at?: string | null
          unit_price_ht?: number | null
          vat_code?: string | null
          vat_rate?: number | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "winmotor_invoice_lines_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "winmotor_import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "winmotor_invoice_lines_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "winmotor_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "winmotor_invoice_lines_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      winmotor_invoices: {
        Row: {
          billed_client_name: string | null
          billed_client_no: string | null
          billed_customer_id: string | null
          client_name: string | null
          client_no: string | null
          created_at: string
          customer_id: string | null
          detail_batch_id: string | null
          doc_kind: string
          has_detail: boolean
          has_header: boolean
          header_batch_id: string | null
          header_hash: string | null
          header_raw: Json | null
          id: string
          invoice_date: string | null
          invoice_number: string
          lines_hash: string | null
          lines_hours: number | null
          lines_net_ht: number | null
          lines_version: number
          or_number: string | null
          plate: string | null
          plate_normalized: string | null
          ref_vehicle_id: string | null
          repair_order_id: string | null
          seller: string | null
          site_id: string
          total_ht: number | null
          total_ttc: number | null
          total_tva: number | null
          updated_at: string
          vin: string | null
          vin_normalized: string | null
        }
        ComputedFields: never
        Insert: {
          billed_client_name?: string | null
          billed_client_no?: string | null
          billed_customer_id?: string | null
          client_name?: string | null
          client_no?: string | null
          created_at?: string
          customer_id?: string | null
          detail_batch_id?: string | null
          doc_kind?: string
          has_detail?: boolean
          has_header?: boolean
          header_batch_id?: string | null
          header_hash?: string | null
          header_raw?: Json | null
          id?: string
          invoice_date?: string | null
          invoice_number: string
          lines_hash?: string | null
          lines_hours?: number | null
          lines_net_ht?: number | null
          lines_version?: number
          or_number?: string | null
          plate?: string | null
          plate_normalized?: string | null
          ref_vehicle_id?: string | null
          repair_order_id?: string | null
          seller?: string | null
          site_id: string
          total_ht?: number | null
          total_ttc?: number | null
          total_tva?: number | null
          updated_at?: string
          vin?: string | null
          vin_normalized?: string | null
        }
        Update: {
          billed_client_name?: string | null
          billed_client_no?: string | null
          billed_customer_id?: string | null
          client_name?: string | null
          client_no?: string | null
          created_at?: string
          customer_id?: string | null
          detail_batch_id?: string | null
          doc_kind?: string
          has_detail?: boolean
          has_header?: boolean
          header_batch_id?: string | null
          header_hash?: string | null
          header_raw?: Json | null
          id?: string
          invoice_date?: string | null
          invoice_number?: string
          lines_hash?: string | null
          lines_hours?: number | null
          lines_net_ht?: number | null
          lines_version?: number
          or_number?: string | null
          plate?: string | null
          plate_normalized?: string | null
          ref_vehicle_id?: string | null
          repair_order_id?: string | null
          seller?: string | null
          site_id?: string
          total_ht?: number | null
          total_ttc?: number | null
          total_tva?: number | null
          updated_at?: string
          vin?: string | null
          vin_normalized?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "winmotor_invoices_billed_customer_id_fkey"
            columns: ["billed_customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "winmotor_invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "winmotor_invoices_detail_batch_id_fkey"
            columns: ["detail_batch_id"]
            isOneToOne: false
            referencedRelation: "winmotor_import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "winmotor_invoices_header_batch_id_fkey"
            columns: ["header_batch_id"]
            isOneToOne: false
            referencedRelation: "winmotor_import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "winmotor_invoices_ref_vehicle_id_fkey"
            columns: ["ref_vehicle_id"]
            isOneToOne: false
            referencedRelation: "ref_vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "winmotor_invoices_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "winmotor_invoices_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      winmotor_journals: {
        Row: {
          active: boolean
          code: string
          created_at: string
          label: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          label: string
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          label?: string
        }
        Relationships: []
      }
      winmotor_operators: {
        Row: {
          alias: string
          created_at: string
          id: string
          normalized: string | null
          site_id: string | null
          trade: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          alias: string
          created_at?: string
          id?: string
          normalized?: never
          site_id?: string | null
          trade?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          alias?: string
          created_at?: string
          id?: string
          normalized?: never
          site_id?: string | null
          trade?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "winmotor_operators_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      winmotor_reconciliation_links: {
        Row: {
          article_id: string | null
          cancelled_at: string | null
          cancelled_by_name: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          invoice_line_id: string
          link_kind: string
          method: string
          qty: number
          rule: string | null
          sale_movement_id: string | null
          site_id: string
          status: string
          usage_id: string | null
        }
        ComputedFields: never
        Insert: {
          article_id?: string | null
          cancelled_at?: string | null
          cancelled_by_name?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          invoice_line_id: string
          link_kind?: string
          method?: string
          qty: number
          rule?: string | null
          sale_movement_id?: string | null
          site_id: string
          status?: string
          usage_id?: string | null
        }
        Update: {
          article_id?: string | null
          cancelled_at?: string | null
          cancelled_by_name?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          invoice_line_id?: string
          link_kind?: string
          method?: string
          qty?: number
          rule?: string | null
          sale_movement_id?: string | null
          site_id?: string
          status?: string
          usage_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "winmotor_reconciliation_links_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "stock_articles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "winmotor_reconciliation_links_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "stock_levels"
            referencedColumns: ["article_id"]
          },
          {
            foreignKeyName: "winmotor_reconciliation_links_invoice_line_id_fkey"
            columns: ["invoice_line_id"]
            isOneToOne: false
            referencedRelation: "winmotor_invoice_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "winmotor_reconciliation_links_sale_movement_id_fkey"
            columns: ["sale_movement_id"]
            isOneToOne: false
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "winmotor_reconciliation_links_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "winmotor_reconciliation_links_usage_id_fkey"
            columns: ["usage_id"]
            isOneToOne: false
            referencedRelation: "or_part_usage"
            referencedColumns: ["id"]
          },
        ]
      }
      winmotor_ref_equivalences: {
        Row: {
          confirmations: number
          created_at: string
          created_by: string | null
          created_by_name: string | null
          dda_ref_normalized: string
          id: string
          origin: string
          updated_at: string
          wm_ref_normalized: string
        }
        ComputedFields: never
        Insert: {
          confirmations?: number
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          dda_ref_normalized: string
          id?: string
          origin?: string
          updated_at?: string
          wm_ref_normalized: string
        }
        Update: {
          confirmations?: number
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          dda_ref_normalized?: string
          id?: string
          origin?: string
          updated_at?: string
          wm_ref_normalized?: string
        }
        Relationships: []
      }
      winmotor_vat_codes: {
        Row: {
          code: string
          label: string | null
          rate: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          label?: string | null
          rate: number
          updated_at?: string
        }
        Update: {
          code?: string
          label?: string | null
          rate?: number
          updated_at?: string
        }
        Relationships: []
      }
      work_time_sessions: {
        Row: {
          corrected_at: string | null
          corrected_by: string | null
          correction_reason: string | null
          created_at: string
          id: string
          repair_order_id: string
          site_id: string | null
          source: string
          started_at: string
          stopped_at: string | null
          user_id: string
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          corrected_at?: string | null
          corrected_by?: string | null
          correction_reason?: string | null
          created_at?: string
          id?: string
          repair_order_id: string
          site_id?: string | null
          source?: string
          started_at?: string
          stopped_at?: string | null
          user_id?: string
          user_name?: string | null
        }
        Update: {
          corrected_at?: string | null
          corrected_by?: string | null
          correction_reason?: string | null
          created_at?: string
          id?: string
          repair_order_id?: string
          site_id?: string | null
          source?: string
          started_at?: string
          stopped_at?: string | null
          user_id?: string
          user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "work_time_sessions_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_time_sessions_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      stock_levels: {
        Row: {
          allocated_qty: number | null
          article_id: string | null
          available_qty: number | null
          first_receipt_at: string | null
          quarantine_qty: number | null
          site_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "stock_articles_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      ack_expense_revision_delivery: {
        Args: { _delivery: string; _reference: string }
        Returns: undefined
      }
      activity_import_apply: {
        Args: {
          p_anomalies: Json
          p_file_name: string
          p_months: Json
          p_site: string
          p_user: string
          p_user_name: string
        }
        Returns: string
      }
      apply_dossier_conflict: {
        Args: { _entity: string; _field: string; _id: string; _value: string }
        Returns: undefined
      }
      can_create_expense: {
        Args: { _site_id: string; _user_id: string }
        Returns: boolean
      }
      can_manage_expense: {
        Args: { _action: string; _site_id: string; _user_id: string }
        Returns: boolean
      }
      cancel_part_order: {
        Args: { _order: string; _reason: string; _user_name: string }
        Returns: Json
      }
      cancel_part_receipt: {
        Args: { _reason: string; _receipt: string; _user_name: string }
        Returns: Json
      }
      claim_expense_revision_delivery: {
        Args: { _delivery: string }
        Returns: boolean
      }
      claim_tour_notification: {
        Args: { _inspection: string; _recipient: string }
        Returns: Json
      }
      complete_winmotor_dossier_extras: {
        Args: { _data: Json; _or: string }
        Returns: undefined
      }
      correct_expense: {
        Args: {
          _action: string
          _id: string
          _instruction?: string
          _patch: Json
          _reason: string
          _revision: number
        }
        Returns: Json
      }
      correct_vehicle_dates: {
        Args: {
          _inspection: string
          _patch: Json
          _reason: string
          _user_name: string
        }
        Returns: Json
      }
      create_or_client_from_capture: {
        Args: {
          _capture: string
          _first_name?: string
          _last_name: string
          _user_name?: string
        }
        Returns: Json
      }
      dismiss_or_client_capture: {
        Args: { _capture: string; _user_name?: string }
        Returns: undefined
      }
      ensure_winmotor_dossier: {
        Args: {
          _or_number: string
          _plate?: string
          _site: string
          _user_name?: string
        }
        Returns: Json
      }
      ensure_winmotor_dossier_full: {
        Args: {
          _data: Json
          _or_number: string
          _site: string
          _user_name?: string
        }
        Returns: Json
      }
      finish_or_work: {
        Args: {
          _forced: boolean
          _or: string
          _reason: string
          _site: string
          _user_name: string
        }
        Returns: Json
      }
      finish_vehicle_inspection: {
        Args: { _inspection_id: string; _user_id: string; _user_name: string }
        Returns: {
          archived_at: string | null
          archived_by: string | null
          archived_by_name: string | null
          client_content_updated_at: string | null
          close_source: string | null
          completed_at: string | null
          completed_by: string | null
          completed_by_name: string | null
          control_type: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          creation_source: string | null
          current_zone_index: number
          duration_seconds: number | null
          finished_at: string | null
          id: string
          inspection_type: string
          last_modified_at: string | null
          last_modified_by: string | null
          last_modified_by_name: string | null
          last_sent_at: string | null
          last_sent_by: string | null
          last_sent_by_name: string | null
          last_sent_to: string | null
          mileage: number | null
          repair_order_id: string
          share_token: string
          site_id: string | null
          started_at: string | null
          started_by: string | null
          started_by_name: string | null
          status: string
          updated_at: string
          vehicle_id: string
        }
        SetofOptions: {
          from: "*"
          to: "vehicle_inspections"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      generate_procurement_orders: {
        Args: { _list: string; _user_name: string }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_user_function: {
        Args: { _key: string; _user_id: string }
        Returns: boolean
      }
      is_active_user: { Args: { _user_id: string }; Returns: boolean }
      is_garage_contact: {
        Args: { _kind: string; _site?: string; _v: string }
        Returns: boolean
      }
      is_internal_client: {
        Args: { _id: string; _site?: string }
        Returns: boolean
      }
      link_or_client_from_referential: {
        Args: { _customer: string; _or: string; _user_name?: string }
        Returns: Json
      }
      list_suspect_or_clients: {
        Args: { _limit?: number; _site: string }
        Returns: {
          client_name: string
          or_id: string
          or_number: string
          plate: string
          reasons: string[]
        }[]
      }
      name_tokens: { Args: { _v: string }; Returns: string[] }
      next_dda_order_ref: { Args: Record<PropertyKey, never>; Returns: string }
      next_part_return_ref: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      norm_contact: { Args: { _v: string }; Returns: string }
      norm_or_number: { Args: { _v: string }; Returns: string }
      norm_person: { Args: { _v: string }; Returns: string }
      norm_plate_key: { Args: { _v: string }; Returns: string }
      norm_text: { Args: { _v: string }; Returns: string }
      or_client_candidates: { Args: { _or: string }; Returns: Json }
      part_order_target: {
        Args: { _or: string; _plate: string; _ro: string }
        Returns: string
      }
      phone_near: { Args: { _a: string; _b: string }; Returns: boolean }
      platform_storage_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          bucket_bytes: number
          bucket_files: number
          db_bytes: number
        }[]
      }
      prepare_expense_revision: {
        Args: { _id: string; _jobs: Json; _pdf: string; _revision: number }
        Returns: undefined
      }
      purge_stale_drafts: {
        Args: { _days?: number }
        Returns: {
          inspections_deleted: number
          returns_deleted: number
        }[]
      }
      record_part_shipment: {
        Args: {
          _doc: string
          _document_number: string
          _lines: Json
          _order: string
          _shipped_on: string
          _user_name: string
        }
        Returns: Json
      }
      resolve_expense_uncertain_delivery: {
        Args: { _delivery: string; _proof: string; _sent: boolean }
        Returns: undefined
      }
      resolve_or_for_order: {
        Args: { _or: string; _plate: string; _site: string }
        Returns: string
      }
      resume_or_work: {
        Args: { _or: string; _site: string; _user_name: string }
        Returns: Json
      }
      settle_tour_notification: {
        Args: {
          _attempt: number
          _error: string
          _inspection: string
          _provider_id: string
          _recipient: string
          _status: string
        }
        Returns: undefined
      }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      start_vehicle_inspection: {
        Args: { _inspection_id: string; _user_id: string; _user_name: string }
        Returns: {
          archived_at: string | null
          archived_by: string | null
          archived_by_name: string | null
          client_content_updated_at: string | null
          close_source: string | null
          completed_at: string | null
          completed_by: string | null
          completed_by_name: string | null
          control_type: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          creation_source: string | null
          current_zone_index: number
          duration_seconds: number | null
          finished_at: string | null
          id: string
          inspection_type: string
          last_modified_at: string | null
          last_modified_by: string | null
          last_modified_by_name: string | null
          last_sent_at: string | null
          last_sent_by: string | null
          last_sent_by_name: string | null
          last_sent_to: string | null
          mileage: number | null
          repair_order_id: string
          share_token: string
          site_id: string | null
          started_at: string | null
          started_by: string | null
          started_by_name: string | null
          status: string
          updated_at: string
          vehicle_id: string
        }
        SetofOptions: {
          from: "*"
          to: "vehicle_inspections"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      storage_object_owned: {
        Args: { _name: string; _user_id: string }
        Returns: boolean
      }
      sync_or_part_orders: {
        Args: { _or: string; _user_name?: string }
        Returns: Json
      }
      sync_part_order_or: {
        Args: { _order: string; _user_name?: string }
        Returns: Json
      }
      tire_web_quota_hit: {
        Args: { p_bucket: string; p_limit: number; p_window_seconds: number }
        Returns: boolean
      }
      tyre_rpt_claim_report: {
        Args: {
          p_max_attempts: number
          p_report_date: string
          p_stale_seconds: number
        }
        Returns: Json
      }
      tyre_rpt_contact_begin: { Args: { p_row: Json }; Returns: boolean }
      tyre_rpt_contact_finish: {
        Args: { p_error_code: string; p_request_id: string; p_status: string }
        Returns: undefined
      }
      tyre_rpt_purge: { Args: { p_days?: number }; Returns: Json }
      tyre_rpt_verify_cron_token: {
        Args: { p_token: string }
        Returns: boolean
      }
      unaccent: { Args: { "": string }; Returns: string }
      update_part_order: {
        Args: { _head: Json; _lines: Json; _order: string; _user_name: string }
        Returns: Json
      }
      user_can_access_site: {
        Args: { _site_id: string; _user_id: string }
        Returns: boolean
      }
      winmotor_agent_claim_next: {
        Args: { p_agent_key: string; p_token: string }
        Returns: Json
      }
      winmotor_agent_complete: {
        Args: {
          p_agent_key: string
          p_error?: string
          p_job_id: string
          p_result?: Json
          p_success: boolean
          p_token: string
        }
        Returns: boolean
      }
      winmotor_agent_heartbeat: {
        Args: { p_agent_key: string; p_status?: Json; p_token: string }
        Returns: boolean
      }
      winmotor_agent_status: { Args: { p_site_id: string }; Returns: Json }
      winmotor_enqueue_job: {
        Args: {
          p_command: string
          p_payload?: Json
          p_priority?: number
          p_site_id: string
        }
        Returns: string
      }
      wm_can_import: { Args: { _site: string }; Returns: boolean }
      wm_find_or: { Args: { _num: string; _site: string }; Returns: string }
      wm_import_details: {
        Args: { _batch: string; _invoices: Json; _site: string }
        Returns: Json
      }
      wm_import_headers: {
        Args: { _batch: string; _rows: Json; _site: string }
        Returns: Json
      }
      wm_link_orders: {
        Args: { _mirror_since: string; _site: string }
        Returns: Json
      }
      wm_link_usage: {
        Args: {
          _line: string
          _method: string
          _qty: number
          _rule: string
          _usage: string
          _user_name: string
        }
        Returns: string
      }
      wm_store_sale: {
        Args: {
          _article: string
          _line: string
          _qty: number
          _user_name: string
        }
        Returns: string
      }
      wm_unlink: {
        Args: { _link: string; _user_name: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "manager" | "salarie" | "client"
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
    Enums: {
      app_role: ["manager", "salarie", "client"],
    },
  },
} as const
