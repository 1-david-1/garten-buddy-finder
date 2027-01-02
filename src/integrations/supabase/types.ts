export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      account_deletion_log: {
        Row: {
          id: string;
          deleted_user_id: string;
          deleted_by: string | null;
          initiator: string;
          reason: string;
          display_name: string | null;
          email: string | null;
          roles: string[];
          created_at: string;
        };
        Insert: {
          id?: string;
          deleted_user_id: string;
          deleted_by?: string | null;
          initiator: string;
          reason: string;
          display_name?: string | null;
          email?: string | null;
          roles?: string[];
          created_at?: string;
        };
        Update: {
          id?: string;
          deleted_user_id?: string;
          deleted_by?: string | null;
          initiator?: string;
          reason?: string;
          display_name?: string | null;
          email?: string | null;
          roles?: string[];
          created_at?: string;
        };
        Relationships: [
        ];
      };
      account_restrictions: {
        Row: {
          id: string;
          user_id: string;
          kind: string;
          reason: string | null;
          source: string;
          created_by: string | null;
          created_at: string;
          lifted_at: string | null;
          lifted_by: string | null;
          conversation_id: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          kind: string;
          reason?: string | null;
          source?: string;
          created_by?: string | null;
          created_at?: string;
          lifted_at?: string | null;
          lifted_by?: string | null;
          conversation_id?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          kind?: string;
          reason?: string | null;
          source?: string;
          created_by?: string | null;
          created_at?: string;
          lifted_at?: string | null;
          lifted_by?: string | null;
          conversation_id?: string | null;
        };
        Relationships: [
          { foreignKeyName: "account_restrictions_conversation_id_fkey"; columns: ["conversation_id"]; isOneToOne: false; referencedRelation: "conversations"; referencedColumns: ["id"] },
        ];
      };
      admin_audit_log: {
        Row: {
          id: string;
          admin_id: string | null;
          action: string;
          target_type: string | null;
          target_id: string | null;
          metadata: Json | null;
          created_at: string;
          admin_ref: string | null;
        };
        Insert: {
          id?: string;
          admin_id?: string | null;
          action: string;
          target_type?: string | null;
          target_id?: string | null;
          metadata?: Json | null;
          created_at?: string;
          admin_ref?: string | null;
        };
        Update: {
          id?: string;
          admin_id?: string | null;
          action?: string;
          target_type?: string | null;
          target_id?: string | null;
          metadata?: Json | null;
          created_at?: string;
          admin_ref?: string | null;
        };
        Relationships: [
        ];
      };
      admin_settings: {
        Row: {
          key: string;
          value: Json;
          description: string | null;
          updated_at: string;
        };
        Insert: {
          key: string;
          value: Json;
          description?: string | null;
          updated_at?: string;
        };
        Update: {
          key?: string;
          value?: Json;
          description?: string | null;
          updated_at?: string;
        };
        Relationships: [
        ];
      };
      app_feedback: {
        Row: {
          id: string;
          mood: string;
          comment: string | null;
          side: string;
          created_on: string;
        };
        Insert: {
          id?: string;
          mood: string;
          comment?: string | null;
          side: string;
          created_on?: string;
        };
        Update: {
          id?: string;
          mood?: string;
          comment?: string | null;
          side?: string;
          created_on?: string;
        };
        Relationships: [
        ];
      };
      auction_bids: {
        Row: {
          id: string;
          listing_id: string;
          bidder_id: string;
          amount_cents: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          listing_id: string;
          bidder_id: string;
          amount_cents: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          listing_id?: string;
          bidder_id?: string;
          amount_cents?: number;
          created_at?: string;
        };
        Relationships: [
          { foreignKeyName: "auction_bids_listing_id_fkey"; columns: ["listing_id"]; isOneToOne: false; referencedRelation: "service_listings"; referencedColumns: ["id"] },
        ];
      };
      auction_withdrawals: {
        Row: {
          listing_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          listing_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: {
          listing_id?: string;
          user_id?: string;
          created_at?: string;
        };
        Relationships: [
          { foreignKeyName: "auction_withdrawals_listing_id_fkey"; columns: ["listing_id"]; isOneToOne: false; referencedRelation: "service_listings"; referencedColumns: ["id"] },
        ];
      };
      booking_addresses: {
        Row: {
          user_id: string;
          listing_id: string;
          address: string;
          postal_code: string;
          district: string | null;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          listing_id: string;
          address: string;
          postal_code: string;
          district?: string | null;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          listing_id?: string;
          address?: string;
          postal_code?: string;
          district?: string | null;
          updated_at?: string;
        };
        Relationships: [
          { foreignKeyName: "booking_addresses_listing_id_fkey"; columns: ["listing_id"]; isOneToOne: false; referencedRelation: "service_listings"; referencedColumns: ["id"] },
        ];
      };
      contact_attempts: {
        Row: {
          id: string;
          user_id: string;
          conversation_id: string | null;
          created_at: string;
          youth: boolean;
        };
        Insert: {
          id?: string;
          user_id: string;
          conversation_id?: string | null;
          created_at?: string;
          youth?: boolean;
        };
        Update: {
          id?: string;
          user_id?: string;
          conversation_id?: string | null;
          created_at?: string;
          youth?: boolean;
        };
        Relationships: [
          { foreignKeyName: "contact_attempts_conversation_id_fkey"; columns: ["conversation_id"]; isOneToOne: false; referencedRelation: "conversations"; referencedColumns: ["id"] },
        ];
      };
      conversation_reads: {
        Row: {
          conversation_id: string;
          user_id: string;
          last_read_at: string;
        };
        Insert: {
          conversation_id: string;
          user_id: string;
          last_read_at?: string;
        };
        Update: {
          conversation_id?: string;
          user_id?: string;
          last_read_at?: string;
        };
        Relationships: [
          { foreignKeyName: "conversation_reads_conversation_id_fkey"; columns: ["conversation_id"]; isOneToOne: false; referencedRelation: "conversations"; referencedColumns: ["id"] },
        ];
      };
      conversations: {
        Row: {
          id: string;
          participant_a: string;
          participant_b: string;
          gig_id: string | null;
          listing_id: string | null;
          subject: string | null;
          last_message_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          participant_a: string;
          participant_b: string;
          gig_id?: string | null;
          listing_id?: string | null;
          subject?: string | null;
          last_message_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          participant_a?: string;
          participant_b?: string;
          gig_id?: string | null;
          listing_id?: string | null;
          subject?: string | null;
          last_message_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          { foreignKeyName: "conversations_gig_id_fkey"; columns: ["gig_id"]; isOneToOne: false; referencedRelation: "gigs"; referencedColumns: ["id"] },
          { foreignKeyName: "conversations_listing_id_fkey"; columns: ["listing_id"]; isOneToOne: false; referencedRelation: "service_listings"; referencedColumns: ["id"] },
        ];
      };
      earnings_tracker: {
        Row: {
          helper_id: string;
          year: number;
          tx_count: number;
          gross_cents: number;
          payouts_locked: boolean;
          updated_at: string;
        };
        Insert: {
          helper_id: string;
          year: number;
          tx_count?: number;
          gross_cents?: number;
          payouts_locked?: boolean;
          updated_at?: string;
        };
        Update: {
          helper_id?: string;
          year?: number;
          tx_count?: number;
          gross_cents?: number;
          payouts_locked?: boolean;
          updated_at?: string;
        };
        Relationships: [
        ];
      };
      email_logins: {
        Row: {
          id: string;
          user_id: string;
          link_hash: string;
          device_hash: string;
          code_hash: string | null;
          attempts: number;
          created_at: string;
          expires_at: string;
          used_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          link_hash: string;
          device_hash: string;
          code_hash?: string | null;
          attempts?: number;
          created_at?: string;
          expires_at?: string;
          used_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          link_hash?: string;
          device_hash?: string;
          code_hash?: string | null;
          attempts?: number;
          created_at?: string;
          expires_at?: string;
          used_at?: string | null;
        };
        Relationships: [
        ];
      };
      escrow_transactions: {
        Row: {
          id: string;
          gig_id: string;
          customer_id: string;
          helper_id: string;
          bid_cents: number;
          customer_fee_cents: number;
          helper_fee_cents: number;
          state: Database["public"]["Enums"]["escrow_state"];
          held_at: string | null;
          released_at: string | null;
          paid_out_at: string | null;
          disputed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          gig_id: string;
          customer_id: string;
          helper_id: string;
          bid_cents: number;
          customer_fee_cents: number;
          helper_fee_cents: number;
          state?: Database["public"]["Enums"]["escrow_state"];
          held_at?: string | null;
          released_at?: string | null;
          paid_out_at?: string | null;
          disputed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          gig_id?: string;
          customer_id?: string;
          helper_id?: string;
          bid_cents?: number;
          customer_fee_cents?: number;
          helper_fee_cents?: number;
          state?: Database["public"]["Enums"]["escrow_state"];
          held_at?: string | null;
          released_at?: string | null;
          paid_out_at?: string | null;
          disputed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          { foreignKeyName: "escrow_transactions_gig_id_fkey"; columns: ["gig_id"]; isOneToOne: false; referencedRelation: "gigs"; referencedColumns: ["id"] },
        ];
      };
      favorites: {
        Row: {
          customer_id: string;
          helper_id: string;
          created_at: string;
        };
        Insert: {
          customer_id: string;
          helper_id: string;
          created_at?: string;
        };
        Update: {
          customer_id?: string;
          helper_id?: string;
          created_at?: string;
        };
        Relationships: [
        ];
      };
      gig_locations: {
        Row: {
          gig_id: string;
          address: string | null;
          postal_code: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          gig_id: string;
          address?: string | null;
          postal_code?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          gig_id?: string;
          address?: string | null;
          postal_code?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          { foreignKeyName: "gig_locations_gig_id_fkey"; columns: ["gig_id"]; isOneToOne: true; referencedRelation: "gigs"; referencedColumns: ["id"] },
        ];
      };
      gig_reopenings: {
        Row: {
          gig_id: string;
          reopened_at: string;
        };
        Insert: {
          gig_id: string;
          reopened_at?: string;
        };
        Update: {
          gig_id?: string;
          reopened_at?: string;
        };
        Relationships: [
          { foreignKeyName: "gig_reopenings_gig_id_fkey"; columns: ["gig_id"]; isOneToOne: true; referencedRelation: "gigs"; referencedColumns: ["id"] },
        ];
      };
      gig_reschedule_proposals: {
        Row: {
          id: string;
          gig_id: string;
          proposed_by: string;
          recipient_id: string;
          old_scheduled_at: string | null;
          new_scheduled_at: string;
          status: string;
          created_at: string;
          decided_at: string | null;
        };
        Insert: {
          id?: string;
          gig_id: string;
          proposed_by: string;
          recipient_id: string;
          old_scheduled_at?: string | null;
          new_scheduled_at: string;
          status?: string;
          created_at?: string;
          decided_at?: string | null;
        };
        Update: {
          id?: string;
          gig_id?: string;
          proposed_by?: string;
          recipient_id?: string;
          old_scheduled_at?: string | null;
          new_scheduled_at?: string;
          status?: string;
          created_at?: string;
          decided_at?: string | null;
        };
        Relationships: [
          { foreignKeyName: "gig_reschedule_proposals_gig_id_fkey"; columns: ["gig_id"]; isOneToOne: false; referencedRelation: "gigs"; referencedColumns: ["id"] },
        ];
      };
      gig_safety_confirmations: {
        Row: {
          gig_id: string;
          user_id: string;
          text_version: string;
          confirmed_at: string;
        };
        Insert: {
          gig_id: string;
          user_id: string;
          text_version: string;
          confirmed_at?: string;
        };
        Update: {
          gig_id?: string;
          user_id?: string;
          text_version?: string;
          confirmed_at?: string;
        };
        Relationships: [
          { foreignKeyName: "gig_safety_confirmations_gig_id_fkey"; columns: ["gig_id"]; isOneToOne: false; referencedRelation: "gigs"; referencedColumns: ["id"] },
        ];
      };
      gig_withdrawals: {
        Row: {
          id: string;
          gig_id: string;
          helper_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          gig_id: string;
          helper_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          gig_id?: string;
          helper_id?: string;
          created_at?: string;
        };
        Relationships: [
          { foreignKeyName: "gig_withdrawals_gig_id_fkey"; columns: ["gig_id"]; isOneToOne: false; referencedRelation: "gigs"; referencedColumns: ["id"] },
        ];
      };
      gigs: {
        Row: {
          id: string;
          customer_id: string;
          title: string;
          description: string | null;
          service_type: string;
          budget_cents: number;
          address: string | null;
          postal_code: string | null;
          scheduled_at: string | null;
          duration_minutes: number;
          status: Database["public"]["Enums"]["gig_status"];
          exclusive_until: string | null;
          assigned_helper_id: string | null;
          allowed_age_groups: string[];
          created_at: string;
          updated_at: string;
          cancellation_reason: string | null;
          cancelled_by: string | null;
          cancelled_at: string | null;
          source_listing_id: string | null;
          district: string | null;
          original_budget_cents: number | null;
        };
        Insert: {
          id?: string;
          customer_id: string;
          title: string;
          description?: string | null;
          service_type: string;
          budget_cents: number;
          address?: string | null;
          postal_code?: string | null;
          scheduled_at?: string | null;
          duration_minutes?: number;
          status?: Database["public"]["Enums"]["gig_status"];
          exclusive_until?: string | null;
          assigned_helper_id?: string | null;
          allowed_age_groups?: string[];
          created_at?: string;
          updated_at?: string;
          cancellation_reason?: string | null;
          cancelled_by?: string | null;
          cancelled_at?: string | null;
          source_listing_id?: string | null;
          district?: string | null;
          original_budget_cents?: number | null;
        };
        Update: {
          id?: string;
          customer_id?: string;
          title?: string;
          description?: string | null;
          service_type?: string;
          budget_cents?: number;
          address?: string | null;
          postal_code?: string | null;
          scheduled_at?: string | null;
          duration_minutes?: number;
          status?: Database["public"]["Enums"]["gig_status"];
          exclusive_until?: string | null;
          assigned_helper_id?: string | null;
          allowed_age_groups?: string[];
          created_at?: string;
          updated_at?: string;
          cancellation_reason?: string | null;
          cancelled_by?: string | null;
          cancelled_at?: string | null;
          source_listing_id?: string | null;
          district?: string | null;
          original_budget_cents?: number | null;
        };
        Relationships: [
          { foreignKeyName: "gigs_source_listing_id_fkey"; columns: ["source_listing_id"]; isOneToOne: false; referencedRelation: "service_listings"; referencedColumns: ["id"] },
        ];
      };
      guardian_links: {
        Row: {
          id: string;
          child_id: string;
          guardian_user_id: string | null;
          invited_email: string | null;
          token_hash: string | null;
          status: string;
          paused_at: string | null;
          last_sent_at: string | null;
          accepted_at: string | null;
          created_at: string;
          consent_given_at: string | null;
          consent_text_version: string | null;
          ended_at: string | null;
          ended_by: string | null;
          registration_token_hash: string | null;
        };
        Insert: {
          id?: string;
          child_id: string;
          guardian_user_id?: string | null;
          invited_email?: string | null;
          token_hash?: string | null;
          status?: string;
          paused_at?: string | null;
          last_sent_at?: string | null;
          accepted_at?: string | null;
          created_at?: string;
          consent_given_at?: string | null;
          consent_text_version?: string | null;
          ended_at?: string | null;
          ended_by?: string | null;
          registration_token_hash?: string | null;
        };
        Update: {
          id?: string;
          child_id?: string;
          guardian_user_id?: string | null;
          invited_email?: string | null;
          token_hash?: string | null;
          status?: string;
          paused_at?: string | null;
          last_sent_at?: string | null;
          accepted_at?: string | null;
          created_at?: string;
          consent_given_at?: string | null;
          consent_text_version?: string | null;
          ended_at?: string | null;
          ended_by?: string | null;
          registration_token_hash?: string | null;
        };
        Relationships: [
        ];
      };
      guardian_standing_approvals: {
        Row: {
          id: string;
          guardian_user_id: string;
          child_id: string;
          scope: string;
          customer_id: string | null;
          gig_id: string | null;
          acknowledges_risky: boolean;
          created_at: string;
          revoked_at: string | null;
          ask_school_time: boolean;
        };
        Insert: {
          id?: string;
          guardian_user_id: string;
          child_id: string;
          scope: string;
          customer_id?: string | null;
          gig_id?: string | null;
          acknowledges_risky?: boolean;
          created_at?: string;
          revoked_at?: string | null;
          ask_school_time?: boolean;
        };
        Update: {
          id?: string;
          guardian_user_id?: string;
          child_id?: string;
          scope?: string;
          customer_id?: string | null;
          gig_id?: string | null;
          acknowledges_risky?: boolean;
          created_at?: string;
          revoked_at?: string | null;
          ask_school_time?: boolean;
        };
        Relationships: [
          { foreignKeyName: "guardian_standing_approvals_gig_id_fkey"; columns: ["gig_id"]; isOneToOne: false; referencedRelation: "gigs"; referencedColumns: ["id"] },
        ];
      };
      helper_recurring_blocks: {
        Row: {
          id: string;
          helper_id: string;
          weekday: number;
          start_time: string;
          end_time: string;
          label: string | null;
          valid_from: string | null;
          valid_until: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          helper_id: string;
          weekday: number;
          start_time: string;
          end_time: string;
          label?: string | null;
          valid_from?: string | null;
          valid_until?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          helper_id?: string;
          weekday?: number;
          start_time?: string;
          end_time?: string;
          label?: string | null;
          valid_from?: string | null;
          valid_until?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
        ];
      };
      id_check_codes: {
        Row: {
          user_id: string;
          code: string;
          expires_at: string;
        };
        Insert: {
          user_id: string;
          code: string;
          expires_at: string;
        };
        Update: {
          user_id?: string;
          code?: string;
          expires_at?: string;
        };
        Relationships: [
        ];
      };
      identity_fingerprints: {
        Row: {
          user_id: string;
          fingerprint: string;
          blocked: boolean;
          created_at: string;
          delete_after: string | null;
        };
        Insert: {
          user_id: string;
          fingerprint: string;
          blocked?: boolean;
          created_at?: string;
          delete_after?: string | null;
        };
        Update: {
          user_id?: string;
          fingerprint?: string;
          blocked?: boolean;
          created_at?: string;
          delete_after?: string | null;
        };
        Relationships: [
        ];
      };
      invoices: {
        Row: {
          id: string;
          escrow_id: string;
          gig_id: string;
          customer_id: string;
          helper_id: string;
          labor_cents: number;
          material_cents: number;
          total_cents: number;
          invoice_number: string;
          issued_at: string;
          para_35a_notice: boolean;
        };
        Insert: {
          id?: string;
          escrow_id: string;
          gig_id: string;
          customer_id: string;
          helper_id: string;
          labor_cents: number;
          material_cents?: number;
          total_cents: number;
          invoice_number: string;
          issued_at?: string;
          para_35a_notice?: boolean;
        };
        Update: {
          id?: string;
          escrow_id?: string;
          gig_id?: string;
          customer_id?: string;
          helper_id?: string;
          labor_cents?: number;
          material_cents?: number;
          total_cents?: number;
          invoice_number?: string;
          issued_at?: string;
          para_35a_notice?: boolean;
        };
        Relationships: [
          { foreignKeyName: "invoices_escrow_id_fkey"; columns: ["escrow_id"]; isOneToOne: true; referencedRelation: "escrow_transactions"; referencedColumns: ["id"] },
          { foreignKeyName: "invoices_gig_id_fkey"; columns: ["gig_id"]; isOneToOne: false; referencedRelation: "gigs"; referencedColumns: ["id"] },
        ];
      };
      job_consents: {
        Row: {
          id: string;
          guardian_user_id: string;
          child_id: string;
          gig_id: string;
          request_id: string | null;
          result: string;
          consent_text_version: string;
          job_snapshot: Json;
          decided_at: string;
        };
        Insert: {
          id?: string;
          guardian_user_id: string;
          child_id: string;
          gig_id: string;
          request_id?: string | null;
          result: string;
          consent_text_version: string;
          job_snapshot: Json;
          decided_at?: string;
        };
        Update: {
          id?: string;
          guardian_user_id?: string;
          child_id?: string;
          gig_id?: string;
          request_id?: string | null;
          result?: string;
          consent_text_version?: string;
          job_snapshot?: Json;
          decided_at?: string;
        };
        Relationships: [
          { foreignKeyName: "job_consents_gig_id_fkey"; columns: ["gig_id"]; isOneToOne: false; referencedRelation: "gigs"; referencedColumns: ["id"] },
          { foreignKeyName: "job_consents_request_id_fkey"; columns: ["request_id"]; isOneToOne: false; referencedRelation: "verification_requests"; referencedColumns: ["id"] },
        ];
      };
      legal_evidence_archive: {
        Row: {
          id: string;
          subject_user_id: string;
          related_user_id: string | null;
          gig_id: string | null;
          kind: string;
          text_version: string | null;
          declared_at: string | null;
          details: Json;
          archived_at: string;
          delete_after: string;
        };
        Insert: {
          id?: string;
          subject_user_id: string;
          related_user_id?: string | null;
          gig_id?: string | null;
          kind: string;
          text_version?: string | null;
          declared_at?: string | null;
          details?: Json;
          archived_at?: string;
          delete_after?: string;
        };
        Update: {
          id?: string;
          subject_user_id?: string;
          related_user_id?: string | null;
          gig_id?: string | null;
          kind?: string;
          text_version?: string | null;
          declared_at?: string | null;
          details?: Json;
          archived_at?: string;
          delete_after?: string;
        };
        Relationships: [
        ];
      };
      messages: {
        Row: {
          id: string;
          conversation_id: string;
          sender_id: string;
          body: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          sender_id: string;
          body: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          conversation_id?: string;
          sender_id?: string;
          body?: string;
          created_at?: string;
        };
        Relationships: [
          { foreignKeyName: "messages_conversation_id_fkey"; columns: ["conversation_id"]; isOneToOne: false; referencedRelation: "conversations"; referencedColumns: ["id"] },
        ];
      };
      negotiations: {
        Row: {
          id: string;
          gig_id: string;
          helper_id: string;
          bid_cents: number;
          counter_bid_cents: number | null;
          message: string | null;
          status: Database["public"]["Enums"]["negotiation_status"];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          gig_id: string;
          helper_id: string;
          bid_cents: number;
          counter_bid_cents?: number | null;
          message?: string | null;
          status?: Database["public"]["Enums"]["negotiation_status"];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          gig_id?: string;
          helper_id?: string;
          bid_cents?: number;
          counter_bid_cents?: number | null;
          message?: string | null;
          status?: Database["public"]["Enums"]["negotiation_status"];
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          { foreignKeyName: "negotiations_gig_id_fkey"; columns: ["gig_id"]; isOneToOne: false; referencedRelation: "gigs"; referencedColumns: ["id"] },
        ];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          category: string;
          title: string;
          body: string | null;
          link: string | null;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          category: string;
          title: string;
          body?: string | null;
          link?: string | null;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          category?: string;
          title?: string;
          body?: string | null;
          link?: string | null;
          read_at?: string | null;
          created_at?: string;
        };
        Relationships: [
        ];
      };
      offers: {
        Row: {
          id: string;
          listing_id: string;
          offerer_id: string;
          amount_cents: number;
          message: string | null;
          status: string;
          created_at: string;
          updated_at: string;
          counter_amount_cents: number | null;
        };
        Insert: {
          id?: string;
          listing_id: string;
          offerer_id: string;
          amount_cents: number;
          message?: string | null;
          status?: string;
          created_at?: string;
          updated_at?: string;
          counter_amount_cents?: number | null;
        };
        Update: {
          id?: string;
          listing_id?: string;
          offerer_id?: string;
          amount_cents?: number;
          message?: string | null;
          status?: string;
          created_at?: string;
          updated_at?: string;
          counter_amount_cents?: number | null;
        };
        Relationships: [
          { foreignKeyName: "offers_listing_id_fkey"; columns: ["listing_id"]; isOneToOne: false; referencedRelation: "service_listings"; referencedColumns: ["id"] },
        ];
      };
      profile_private: {
        Row: {
          id: string;
          birthdate: string | null;
          guardian_email: string | null;
          tax_id: string | null;
          updated_at: string;
        };
        Insert: {
          id: string;
          birthdate?: string | null;
          guardian_email?: string | null;
          tax_id?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: string;
          birthdate?: string | null;
          guardian_email?: string | null;
          tax_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
        ];
      };
      profiles: {
        Row: {
          id: string;
          display_name: string;
          city: string | null;
          postal_code: string | null;
          language: string;
          trust_score: number;
          business_name: string | null;
          ust_id: string | null;
          verified_at: string | null;
          available_today: boolean;
          bio: string | null;
          created_at: string;
          updated_at: string;
          hourly_rate_cents: number | null;
          categories: string[] | null;
          profile_image_url: string | null;
          vacation_mode: boolean;
          vacation_return_date: string | null;
          notification_prefs: Json;
          verification_method: string | null;
          suspended_at: string | null;
          reverification_required_at: string | null;
        };
        Insert: {
          id: string;
          display_name?: string;
          city?: string | null;
          postal_code?: string | null;
          language?: string;
          trust_score?: number;
          business_name?: string | null;
          ust_id?: string | null;
          verified_at?: string | null;
          available_today?: boolean;
          bio?: string | null;
          created_at?: string;
          updated_at?: string;
          hourly_rate_cents?: number | null;
          categories?: string[] | null;
          profile_image_url?: string | null;
          vacation_mode?: boolean;
          vacation_return_date?: string | null;
          notification_prefs?: Json;
          verification_method?: string | null;
          suspended_at?: string | null;
          reverification_required_at?: string | null;
        };
        Update: {
          id?: string;
          display_name?: string;
          city?: string | null;
          postal_code?: string | null;
          language?: string;
          trust_score?: number;
          business_name?: string | null;
          ust_id?: string | null;
          verified_at?: string | null;
          available_today?: boolean;
          bio?: string | null;
          created_at?: string;
          updated_at?: string;
          hourly_rate_cents?: number | null;
          categories?: string[] | null;
          profile_image_url?: string | null;
          vacation_mode?: boolean;
          vacation_return_date?: string | null;
          notification_prefs?: Json;
          verification_method?: string | null;
          suspended_at?: string | null;
          reverification_required_at?: string | null;
        };
        Relationships: [
        ];
      };
      rate_limit_hits: {
        Row: {
          id: number;
          bucket: string;
          created_at: string;
        };
        Insert: {
          id?: number;
          bucket: string;
          created_at?: string;
        };
        Update: {
          id?: number;
          bucket?: string;
          created_at?: string;
        };
        Relationships: [
        ];
      };
      reviews: {
        Row: {
          id: string;
          gig_id: string;
          customer_id: string;
          helper_id: string;
          rating: number;
          comment: string | null;
          created_at: string;
          direction: string;
        };
        Insert: {
          id?: string;
          gig_id: string;
          customer_id: string;
          helper_id: string;
          rating: number;
          comment?: string | null;
          created_at?: string;
          direction?: string;
        };
        Update: {
          id?: string;
          gig_id?: string;
          customer_id?: string;
          helper_id?: string;
          rating?: number;
          comment?: string | null;
          created_at?: string;
          direction?: string;
        };
        Relationships: [
          { foreignKeyName: "reviews_gig_id_fkey"; columns: ["gig_id"]; isOneToOne: false; referencedRelation: "gigs"; referencedColumns: ["id"] },
        ];
      };
      saved_addresses: {
        Row: {
          user_id: string;
          address: string;
          postal_code: string;
          district: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          address: string;
          postal_code: string;
          district: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          address?: string;
          postal_code?: string;
          district?: string;
          updated_at?: string;
        };
        Relationships: [
        ];
      };
      service_listings: {
        Row: {
          id: string;
          helper_id: string;
          title: string;
          description: string | null;
          service_type: string;
          listing_type: Database["public"]["Enums"]["listing_type"];
          price_cents: number | null;
          start_price_cents: number | null;
          current_price_cents: number | null;
          reserve_price_cents: number | null;
          buy_now_price_cents: number | null;
          auction_end_time: string | null;
          min_bid_increment_cents: number | null;
          status: Database["public"]["Enums"]["service_listing_status"];
          location: string | null;
          postal_code: string | null;
          created_at: string;
          updated_at: string;
          photos: string[];
        };
        Insert: {
          id?: string;
          helper_id: string;
          title: string;
          description?: string | null;
          service_type: string;
          listing_type?: Database["public"]["Enums"]["listing_type"];
          price_cents?: number | null;
          start_price_cents?: number | null;
          current_price_cents?: number | null;
          reserve_price_cents?: number | null;
          buy_now_price_cents?: number | null;
          auction_end_time?: string | null;
          min_bid_increment_cents?: number | null;
          status?: Database["public"]["Enums"]["service_listing_status"];
          location?: string | null;
          postal_code?: string | null;
          created_at?: string;
          updated_at?: string;
          photos?: string[];
        };
        Update: {
          id?: string;
          helper_id?: string;
          title?: string;
          description?: string | null;
          service_type?: string;
          listing_type?: Database["public"]["Enums"]["listing_type"];
          price_cents?: number | null;
          start_price_cents?: number | null;
          current_price_cents?: number | null;
          reserve_price_cents?: number | null;
          buy_now_price_cents?: number | null;
          auction_end_time?: string | null;
          min_bid_increment_cents?: number | null;
          status?: Database["public"]["Enums"]["service_listing_status"];
          location?: string | null;
          postal_code?: string | null;
          created_at?: string;
          updated_at?: string;
          photos?: string[];
        };
        Relationships: [
        ];
      };
      user_blocks: {
        Row: {
          blocker_id: string;
          blocked_id: string;
          created_at: string;
          locked: boolean;
        };
        Insert: {
          blocker_id: string;
          blocked_id: string;
          created_at?: string;
          locked?: boolean;
        };
        Update: {
          blocker_id?: string;
          blocked_id?: string;
          created_at?: string;
          locked?: boolean;
        };
        Relationships: [
        ];
      };
      user_consents: {
        Row: {
          id: string;
          user_id: string;
          kind: string;
          text_version: string;
          accepted_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          kind: string;
          text_version: string;
          accepted_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          kind?: string;
          text_version?: string;
          accepted_at?: string;
        };
        Relationships: [
        ];
      };
      user_report_events: {
        Row: {
          id: string;
          report_id: string;
          actor_id: string | null;
          action: string;
          note: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          report_id: string;
          actor_id?: string | null;
          action: string;
          note?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          report_id?: string;
          actor_id?: string | null;
          action?: string;
          note?: string | null;
          created_at?: string;
        };
        Relationships: [
          { foreignKeyName: "user_report_events_report_id_fkey"; columns: ["report_id"]; isOneToOne: false; referencedRelation: "user_reports"; referencedColumns: ["id"] },
        ];
      };
      user_reports: {
        Row: {
          id: string;
          reporter_id: string | null;
          reported_user_id: string;
          gig_id: string | null;
          context_child_id: string | null;
          reason: string;
          details: string | null;
          status: string;
          resolution_note: string | null;
          resolved_by: string | null;
          resolved_at: string | null;
          created_at: string;
          severity: string;
          message_id: string | null;
          attachments: string[];
          automatic_hold: boolean;
        };
        Insert: {
          id?: string;
          reporter_id?: string | null;
          reported_user_id: string;
          gig_id?: string | null;
          context_child_id?: string | null;
          reason: string;
          details?: string | null;
          status?: string;
          resolution_note?: string | null;
          resolved_by?: string | null;
          resolved_at?: string | null;
          created_at?: string;
          severity?: string;
          message_id?: string | null;
          attachments?: string[];
          automatic_hold?: boolean;
        };
        Update: {
          id?: string;
          reporter_id?: string | null;
          reported_user_id?: string;
          gig_id?: string | null;
          context_child_id?: string | null;
          reason?: string;
          details?: string | null;
          status?: string;
          resolution_note?: string | null;
          resolved_by?: string | null;
          resolved_at?: string | null;
          created_at?: string;
          severity?: string;
          message_id?: string | null;
          attachments?: string[];
          automatic_hold?: boolean;
        };
        Relationships: [
          { foreignKeyName: "user_reports_gig_id_fkey"; columns: ["gig_id"]; isOneToOne: false; referencedRelation: "gigs"; referencedColumns: ["id"] },
          { foreignKeyName: "user_reports_message_id_fkey"; columns: ["message_id"]; isOneToOne: false; referencedRelation: "messages"; referencedColumns: ["id"] },
        ];
      };
      user_roles: {
        Row: {
          id: string;
          user_id: string;
          role: Database["public"]["Enums"]["app_role"];
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          role: Database["public"]["Enums"]["app_role"];
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          created_at?: string;
        };
        Relationships: [
        ];
      };
      verification_requests: {
        Row: {
          id: string;
          user_id: string;
          kind: string;
          status: string;
          guardian_email: string | null;
          token_hash: string | null;
          note: string | null;
          expires_at: string | null;
          decided_at: string | null;
          created_at: string;
          gig_id: string | null;
          documents: Json | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          kind: string;
          status?: string;
          guardian_email?: string | null;
          token_hash?: string | null;
          note?: string | null;
          expires_at?: string | null;
          decided_at?: string | null;
          created_at?: string;
          gig_id?: string | null;
          documents?: Json | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          kind?: string;
          status?: string;
          guardian_email?: string | null;
          token_hash?: string | null;
          note?: string | null;
          expires_at?: string | null;
          decided_at?: string | null;
          created_at?: string;
          gig_id?: string | null;
          documents?: Json | null;
        };
        Relationships: [
          { foreignKeyName: "verification_requests_gig_id_fkey"; columns: ["gig_id"]; isOneToOne: false; referencedRelation: "gigs"; referencedColumns: ["id"] },
        ];
      };
      verification_results: {
        Row: {
          user_id: string;
          status: string;
          checked_role: string | null;
          age_status: string | null;
          checked_at: string;
          method: string;
          external_check_id: string | null;
          document_deleted_at: string | null;
          live_checked_at: string | null;
        };
        Insert: {
          user_id: string;
          status: string;
          checked_role?: string | null;
          age_status?: string | null;
          checked_at?: string;
          method: string;
          external_check_id?: string | null;
          document_deleted_at?: string | null;
          live_checked_at?: string | null;
        };
        Update: {
          user_id?: string;
          status?: string;
          checked_role?: string | null;
          age_status?: string | null;
          checked_at?: string;
          method?: string;
          external_check_id?: string | null;
          document_deleted_at?: string | null;
          live_checked_at?: string | null;
        };
        Relationships: [
        ];
      };
      youth_offer_approvals: {
        Row: {
          id: string;
          child_id: string;
          kind: string;
          listing_id: string | null;
          gig_id: string | null;
          bid_cents: number | null;
          message: string | null;
          snapshot: Json;
          status: string;
          expires_at: string | null;
          decided_at: string | null;
          decided_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          child_id: string;
          kind: string;
          listing_id?: string | null;
          gig_id?: string | null;
          bid_cents?: number | null;
          message?: string | null;
          snapshot?: Json;
          status?: string;
          expires_at?: string | null;
          decided_at?: string | null;
          decided_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          child_id?: string;
          kind?: string;
          listing_id?: string | null;
          gig_id?: string | null;
          bid_cents?: number | null;
          message?: string | null;
          snapshot?: Json;
          status?: string;
          expires_at?: string | null;
          decided_at?: string | null;
          decided_by?: string | null;
          created_at?: string;
        };
        Relationships: [
          { foreignKeyName: "youth_offer_approvals_gig_id_fkey"; columns: ["gig_id"]; isOneToOne: false; referencedRelation: "gigs"; referencedColumns: ["id"] },
          { foreignKeyName: "youth_offer_approvals_listing_id_fkey"; columns: ["listing_id"]; isOneToOne: false; referencedRelation: "service_listings"; referencedColumns: ["id"] },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_negotiation: { Args: { p_negotiation_id: string | null; p_expected_cents: number | null }; Returns: Json };
      accept_service_offer: { Args: { p_offer_id: string | null }; Returns: Database["public"]["Tables"]["gigs"]["Row"] };
      adult_contact_count: { Args: { _user_id: string | null; _a: string | null; _b: string | null }; Returns: number };
      assert_can_book: { Args: { p_buyer: string | null; p_helper: string | null }; Returns: undefined };
      assert_reschedulable: { Args: { p_gig: Database["public"]["Tables"]["gigs"]["Row"] | null; p_when: string | null }; Returns: undefined };
      booking_block_reason: { Args: { p_buyer: string | null; p_helper: string | null }; Returns: string };
      can_place_bid: { Args: { p_gig_id: string | null }; Returns: boolean };
      can_publish_listing: { Args: Record<PropertyKey, never>; Returns: boolean };
      can_view_gig_location: { Args: { p_gig_id: string | null }; Returns: boolean };
      can_view_person: { Args: { p_target: string | null }; Returns: boolean };
      cancel_gig: { Args: { p_gig_id: string | null; p_reason: string | null }; Returns: Database["public"]["Tables"]["gigs"]["Row"] };
      chat_ban_reason: { Args: { _user_id: string | null; _a: string | null; _b: string | null }; Returns: string };
      check_rate_limit: { Args: { _bucket: string | null; _max: number | null; _window_seconds: number | null }; Returns: boolean };
      close_listing_as_sold: { Args: { p_listing_id: string | null }; Returns: undefined };
      close_service_offer: { Args: { p_offer_id: string | null }; Returns: Database["public"]["Tables"]["offers"]["Row"] };
      complete_gig_and_release: { Args: { p_gig_id: string | null }; Returns: Json };
      contains_private_contact: { Args: { _text: string | null }; Returns: boolean };
      contains_street_address: { Args: { _text: string | null }; Returns: boolean };
      counter_service_offer: { Args: { p_offer_id: string | null; p_amount_cents: number | null }; Returns: Database["public"]["Tables"]["offers"]["Row"] };
      create_listing_gig: { Args: { p_listing: Database["public"]["Tables"]["service_listings"]["Row"] | null; p_buyer: string | null; p_price: number | null; p_scheduled_at: string | null; p_minutes: number | null; p_message: string | null }; Returns: Database["public"]["Tables"]["gigs"]["Row"] };
      email_login_allowed: { Args: { _user_id: string | null }; Returns: boolean };
      end_auction_listing: { Args: { p_listing_id: string | null }; Returns: { ended: boolean; winner_id: string; winning_bid_cents: number; reserve_not_met: boolean; gig_id: string }[] };
      get_open_gigs_for_helper: { Args: { _helper_id: string | null }; Returns: Database["public"]["Tables"]["gigs"]["Row"][] };
      get_public_settings: { Args: Record<PropertyKey, never>; Returns: Json };
      has_guardian_consent: { Args: { _user_id: string | null }; Returns: boolean };
      has_open_severe_report: { Args: { _user_id: string | null }; Returns: boolean };
      has_real_contact: { Args: { p_reporter: string | null; p_reported: string | null }; Returns: boolean };
      has_role: { Args: { _user_id: string | null; _role: Database["public"]["Enums"]["app_role"] | null }; Returns: boolean };
      is_helper: { Args: { _user_id: string | null }; Returns: boolean };
      is_public_holiday_bw: { Args: { _d: string | null }; Returns: boolean };
      is_public_posting: { Args: { p_gig: Database["public"]["Tables"]["gigs"]["Row"] | null }; Returns: boolean };
      is_restricted: { Args: { _user_id: string | null; _scope: string | null }; Returns: boolean };
      is_school_holiday_bw: { Args: { _d: string | null }; Returns: boolean };
      is_suspended: { Args: { _user_id: string | null }; Returns: boolean };
      is_verified: { Args: { _user_id: string | null }; Returns: boolean };
      log_account_deletion: { Args: { _deleted_user_id: string | null; _reason: string | null; _initiator?: string | null; _deleted_by?: string | null }; Returns: string };
      log_admin_action: { Args: { _action: string | null; _target_type?: string | null; _target_id?: string | null; _metadata?: Json | null }; Returns: undefined };
      make_service_offer: { Args: { p_listing_id: string | null; p_amount_cents: number | null; p_message: string | null; p_address: string | null; p_postal_code: string | null; p_district?: string | null }; Returns: Database["public"]["Tables"]["offers"]["Row"] };
      max_gig_budget: { Args: Record<PropertyKey, never>; Returns: number };
      minor_contact_allowed: { Args: { p_a: string | null; p_b: string | null }; Returns: boolean };
      my_chat_contact_state: { Args: { p_conversation_id: string | null }; Returns: Json };
      my_chat_overview: { Args: Record<PropertyKey, never>; Returns: { conversation_id: string; sender_id: string; body: string; created_at: string; unread: number }[] };
      normalize_contact_text: { Args: { _text: string | null }; Returns: string };
      open_email_login: { Args: { _link_hash: string | null; _device_hash: string | null; _code_hash: string | null }; Returns: Json };
      orphaned_files: { Args: Record<PropertyKey, never>; Returns: { bucket_id: string; name: string }[] };
      place_auction_bid: { Args: { p_listing_id: string | null; p_amount_cents: number | null; p_address: string | null; p_postal_code: string | null; p_district?: string | null }; Returns: Database["public"]["Tables"]["auction_bids"]["Row"] };
      propose_gig_date: { Args: { p_gig_id: string | null; p_scheduled_at: string | null }; Returns: Database["public"]["Tables"]["gigs"]["Row"] };
      propose_reschedule: { Args: { p_gig_id: string | null; p_scheduled_at: string | null }; Returns: Database["public"]["Tables"]["gig_reschedule_proposals"]["Row"] };
      purchase_service_listing: { Args: { p_listing_id: string | null; p_buy_now: boolean | null; p_address: string | null; p_postal_code: string | null; p_district?: string | null; p_expected_price_cents?: number | null }; Returns: Database["public"]["Tables"]["gigs"]["Row"] };
      purchase_with_schedule: { Args: { p_listing_id: string | null; p_scheduled_at: string | null; p_scheduled_end: string | null; p_message: string | null; p_address: string | null; p_postal_code: string | null; p_district?: string | null; p_expected_price_cents?: number | null }; Returns: Database["public"]["Tables"]["gigs"]["Row"] };
      purge_auction_addresses: { Args: Record<PropertyKey, never>; Returns: undefined };
      purge_expired_legal_data: { Args: Record<PropertyKey, never>; Returns: Json };
      redeem_email_login_code: { Args: { _device_hash: string | null; _code_hash: string | null }; Returns: string };
      release_source_listing: { Args: { p_gig: Database["public"]["Tables"]["gigs"]["Row"] | null }; Returns: undefined };
      respond_reschedule: { Args: { p_proposal_id: string | null; p_accept: boolean | null }; Returns: Database["public"]["Tables"]["gig_reschedule_proposals"]["Row"] };
      respond_to_booking: { Args: { p_gig_id: string | null; p_accept: boolean | null; p_expected_scheduled_at?: string | null }; Returns: Database["public"]["Tables"]["gigs"]["Row"] };
      save_booking_address: { Args: { p_listing_id: string | null; p_address: string | null; p_postal_code: string | null; p_district: string | null }; Returns: undefined };
      setting_is_true: { Args: { p_key: string | null; p_default: boolean | null }; Returns: boolean };
      start_email_login: { Args: { _email: string | null; _link_hash: string | null; _device_hash: string | null }; Returns: string };
      strip_unsafe_chars: { Args: { v: string | null; max_len: number | null }; Returns: string };
      sync_youth_to_adult: { Args: { _user_id?: string | null }; Returns: number };
      users_blocked: { Args: { _a: string | null; _b: string | null }; Returns: boolean };
      verification_required: { Args: Record<PropertyKey, never>; Returns: boolean };
      withdraw_reschedule: { Args: { p_proposal_id: string | null }; Returns: Database["public"]["Tables"]["gig_reschedule_proposals"]["Row"] };
      youth_jobs_enabled: { Args: Record<PropertyKey, never>; Returns: boolean };
      youth_machine_min_age: { Args: Record<PropertyKey, never>; Returns: number };
      youth_requires_live_check: { Args: Record<PropertyKey, never>; Returns: boolean };
    };
    Enums: {
      app_role: "customer" | "helper_youth" | "helper_adult" | "helper_pro" | "admin";
      escrow_state: "pending" | "held" | "releasing" | "paid_out" | "disputed" | "cancelled";
      gig_status: "draft" | "open" | "negotiating" | "assigned" | "in_progress" | "completed" | "cancelled" | "pending_helper";
      listing_type: "fixed_price" | "auction" | "negotiable";
      negotiation_status: "pending" | "countered" | "accepted" | "declined" | "withdrawn";
      service_listing_status: "draft" | "active" | "sold" | "expired" | "cancelled";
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
      app_role: ["customer", "helper_youth", "helper_adult", "helper_pro"],
      escrow_state: ["pending", "held", "releasing", "paid_out", "disputed"],
      gig_status: [
        "draft",
        "open",
        "negotiating",
        "assigned",
        "in_progress",
        "completed",
        "cancelled",
        "pending_helper",
      ],
      negotiation_status: ["pending", "countered", "accepted", "declined", "withdrawn"],
    },
  },
} as const;
