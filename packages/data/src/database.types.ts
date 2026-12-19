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
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          new_data: Json | null
          old_data: Json | null
          reason: string | null
          record_id: string
          shop_id: string
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          reason?: string | null
          record_id: string
          shop_id: string
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          reason?: string | null
          record_id?: string
          shop_id?: string
          table_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      corrections: {
        Row: {
          count: number
          corrected_value: string | null
          created_at: string
          field: string | null
          fixed_json: NonNullable<Json>
          id: string
          last_used: string
          layer: string
          learned_aliases: NonNullable<Json>
          raw_phrase: string | null
          raw_text: string
          shop_id: string
          wrong_json: NonNullable<Json>
          wrong_value: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fixed_json: NonNullable<Json>
          id?: string
          layer: string
          learned_aliases?: NonNullable<Json>
          raw_text: string
          shop_id: string
          wrong_json: NonNullable<Json>
          count?: number
          corrected_value?: string | null
          field?: string | null
          last_used?: string
          raw_phrase?: string | null
          wrong_value?: string | null
        }
        Update: {
          created_at?: string
          fixed_json?: NonNullable<Json>
          id?: string
          layer?: string
          learned_aliases?: NonNullable<Json>
          raw_text?: string
          shop_id?: string
          wrong_json?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "corrections_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      items: {
        Row: {
          active: boolean
          aliases: string[]
          buy_price: number | null
          created_at: string
          id: string
          last_bought_at: string | null
          last_khatam_at: string | null
          name: string
          pack_sizes: NonNullable<Json>
          sell_price: number | null
          shop_id: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          aliases?: string[]
          buy_price?: number | null
          created_at?: string
          id?: string
          last_bought_at?: string | null
          last_khatam_at?: string | null
          name: string
          pack_sizes?: NonNullable<Json>
          sell_price?: number | null
          shop_id: string
          unit?: string
        }
        Update: {
          active?: boolean
          aliases?: string[]
          buy_price?: number | null
          created_at?: string
          id?: string
          last_bought_at?: string | null
          last_khatam_at?: string | null
          name?: string
          pack_sizes?: NonNullable<Json>
          sell_price?: number | null
          shop_id?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "items_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          item_id: string | null
          item_name: string
          last_price: number | null
          order_id: string
          qty: number
          shop_id: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          item_id?: string | null
          item_name: string
          last_price?: number | null
          order_id: string
          qty: number
          shop_id: string
          unit: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string | null
          item_name?: string
          last_price?: number | null
          order_id?: string
          qty?: number
          shop_id?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "reorder_cycle_stats"
            referencedColumns: ["item_id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "supplier_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          bill_total: number | null
          created_at: string
          id: string
          notes: string | null
          received_at: string | null
          sent_at: string | null
          shop_id: string
          status: string
          supplier_id: string
        }
        ComputedFields: never
        Insert: {
          bill_total?: number | null
          created_at?: string
          id?: string
          notes?: string | null
          received_at?: string | null
          sent_at?: string | null
          shop_id: string
          status?: string
          supplier_id: string
        }
        Update: {
          bill_total?: number | null
          created_at?: string
          id?: string
          notes?: string | null
          received_at?: string | null
          sent_at?: string | null
          shop_id?: string
          status?: string
          supplier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "customer_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "party_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      parties: {
        Row: {
          aliases: string[]
          created_at: string
          credit_limit: number | null
          id: string
          khata_token: string
          name: string
          phone: string | null
          shop_id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          aliases?: string[]
          created_at?: string
          credit_limit?: number | null
          id?: string
          khata_token?: string
          name: string
          phone?: string | null
          shop_id: string
          type: string
        }
        Update: {
          aliases?: string[]
          created_at?: string
          credit_limit?: number | null
          id?: string
          khata_token?: string
          name?: string
          phone?: string | null
          shop_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "parties_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_splits: {
        Row: {
          amount: number
          created_at: string
          id: string
          method: string
          paid_at: string
          shop_id: string
          transaction_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          method: string
          paid_at?: string
          shop_id: string
          transaction_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          method?: string
          paid_at?: string
          shop_id?: string
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_splits_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_splits_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "ledger_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_splits_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_splits_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      price_history: {
        Row: {
          at: string
          created_at: string
          id: string
          item_id: string
          price: number
          shop_id: string
          side: string
          source: string
          supplier_id: string | null
          unit: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          created_at?: string
          id?: string
          item_id: string
          price: number
          shop_id: string
          side: string
          source?: string
          supplier_id?: string | null
          unit: string
        }
        Update: {
          at?: string
          created_at?: string
          id?: string
          item_id?: string
          price?: number
          shop_id?: string
          side?: string
          source?: string
          supplier_id?: string | null
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_history_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "reorder_cycle_stats"
            referencedColumns: ["item_id"]
          },
          {
            foreignKeyName: "price_history_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "customer_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "party_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      reminders: {
        Row: {
          amount: number
          channel: string
          created_at: string
          id: string
          next_at: string | null
          party_id: string
          sent_at: string
          shop_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          channel?: string
          created_at?: string
          id?: string
          next_at?: string | null
          party_id: string
          sent_at?: string
          shop_id: string
          status?: string
        }
        Update: {
          amount?: number
          channel?: string
          created_at?: string
          id?: string
          next_at?: string | null
          party_id?: string
          sent_at?: string
          shop_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminders_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "customer_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "party_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_members: {
        Row: {
          active: boolean
          created_at: string
          display_name: string
          id: string
          phone: string | null
          role: string
          shop_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          display_name: string
          id?: string
          phone?: string | null
          role: string
          shop_id: string
          user_id?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          display_name?: string
          id?: string
          phone?: string | null
          role?: string
          shop_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shop_members_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      shops: {
        Row: {
          confirm_limit: number
          created_at: string
          employee_limit: number
          id: string
          language: string
          name: string
          owner_phone: string | null
          upi_id: string | null
        }
        ComputedFields: never
        Insert: {
          confirm_limit?: number
          created_at?: string
          employee_limit?: number
          id?: string
          language?: string
          name: string
          owner_phone?: string | null
          upi_id?: string | null
        }
        Update: {
          confirm_limit?: number
          created_at?: string
          employee_limit?: number
          id?: string
          language?: string
          name?: string
          owner_phone?: string | null
          upi_id?: string | null
        }
        Relationships: []
      }
      stock_events: {
        Row: {
          at: string
          created_at: string
          cycle_days: number | null
          id: string
          item_id: string
          kind: string
          party_id: string | null
          qty: number | null
          shop_id: string
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          at?: string
          created_at?: string
          cycle_days?: number | null
          id?: string
          item_id: string
          kind: string
          party_id?: string | null
          qty?: number | null
          shop_id: string
          unit?: string | null
        }
        Update: {
          at?: string
          created_at?: string
          cycle_days?: number | null
          id?: string
          item_id?: string
          kind?: string
          party_id?: string | null
          qty?: number | null
          shop_id?: string
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_events_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_events_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "reorder_cycle_stats"
            referencedColumns: ["item_id"]
          },
          {
            foreignKeyName: "stock_events_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "customer_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_events_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_events_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_events_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "party_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_events_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_events_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_events_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      transaction_items: {
        Row: {
          amount: number | null
          created_at: string
          id: string
          item_id: string | null
          item_name: string
          qty: number
          shop_id: string
          transaction_id: string
          unit: string
          unit_price: number | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string
          id?: string
          item_id?: string | null
          item_name: string
          qty: number
          shop_id: string
          transaction_id: string
          unit: string
          unit_price?: number | null
        }
        Update: {
          amount?: number | null
          created_at?: string
          id?: string
          item_id?: string | null
          item_name?: string
          qty?: number
          shop_id?: string
          transaction_id?: string
          unit?: string
          unit_price?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "transaction_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "reorder_cycle_stats"
            referencedColumns: ["item_id"]
          },
          {
            foreignKeyName: "transaction_items_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_items_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "ledger_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_items_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_items_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          bill_ref: string | null
          card_text: string
          created_at: string
          created_by: string | null
          id: string
          kind: string
          parsed_by: string
          party_id: string | null
          raw_text: string
          shop_id: string
          source: string
          status: string
          total: number
        }
        ComputedFields: never
        Insert: {
          bill_ref?: string | null
          card_text?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          parsed_by?: string
          party_id?: string | null
          raw_text?: string
          shop_id: string
          source?: string
          status?: string
          total?: number
        }
        Update: {
          bill_ref?: string | null
          card_text?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          parsed_by?: string
          party_id?: string | null
          raw_text?: string
          shop_id?: string
          source?: string
          status?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "customer_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "party_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      customer_balances: {
        Row: {
          balance: number | null
          credit_limit: number | null
          id: string | null
          khata_token: string | null
          last_activity_at: string | null
          name: string | null
          oldest_due: string | null
          phone: string | null
          shop_id: string | null
          type: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "parties_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          aliases: string[] | null
          created_at: string | null
          credit_limit: number | null
          id: string | null
          khata_token: string | null
          name: string | null
          phone: string | null
          shop_id: string | null
          type: string | null
        }
        ComputedFields: never
        Insert: {
          aliases?: string[] | null
          created_at?: string | null
          credit_limit?: number | null
          id?: string | null
          khata_token?: string | null
          name?: string | null
          phone?: string | null
          shop_id?: string | null
          type?: string | null
        }
        Update: {
          aliases?: string[] | null
          created_at?: string | null
          credit_limit?: number | null
          id?: string | null
          khata_token?: string | null
          name?: string | null
          phone?: string | null
          shop_id?: string | null
          type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parties_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      day_summary: {
        Row: {
          card: number | null
          cash: number | null
          entries: number | null
          payments_out_total: number | null
          purchases_total: number | null
          shop_id: string | null
          summary_date: string | null
          total: number | null
          udhaar_back: number | null
          udhaar_given: number | null
          upi: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "transactions_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_entries: {
        Row: {
          card_text: string | null
          created_at: string | null
          id: string | null
          kind: string | null
          parsed_by: string | null
          party_id: string | null
          party_name: string | null
          party_type: string | null
          raw_text: string | null
          shop_id: string | null
          source: string | null
          splits: Json | null
          status: string | null
          total: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "customer_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "party_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_analytics: {
        Row: {
          active_entries: number | null
          collections_total: number | null
          l1_count: number | null
          l2_count: number | null
          l3_count: number | null
          month_start: string | null
          payments_out_total: number | null
          purchases_total: number | null
          sales_total: number | null
          shop_id: string | null
          undone_entries: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "transactions_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      party_balances: {
        Row: {
          balance: number | null
          credit_limit: number | null
          id: string | null
          khata_token: string | null
          last_activity_at: string | null
          name: string | null
          oldest_due: string | null
          phone: string | null
          shop_id: string | null
          type: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "parties_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number | null
          id: string | null
          kind: string | null
          method: string | null
          paid_at: string | null
          party_id: string | null
          shop_id: string | null
          status: string | null
          transaction_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "payment_splits_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_splits_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "ledger_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_splits_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_splits_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "customer_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "party_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      purchases: {
        Row: {
          bill_ref: string | null
          card_text: string | null
          created_at: string | null
          id: string | null
          raw_text: string | null
          shop_id: string | null
          source: string | null
          status: string | null
          supplier_id: string | null
          supplier_name: string | null
          total: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "customer_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "party_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      reorder_cycle_stats: {
        Row: {
          avg_cycle_days: number | null
          item_id: string | null
          item_name: string | null
          khatam_count: number | null
          last_bought_at: string | null
          last_khatam_at: string | null
          needs_reorder: boolean | null
          predicted_next_order_at: string | null
          purchase_count: number | null
          shop_id: string | null
          unit: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "items_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_memory: {
        Row: {
          created_at: string | null
          fixed_json: Json | null
          id: string | null
          layer: string | null
          learned_aliases: Json | null
          raw_text: string | null
          shop_id: string | null
          wrong_json: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          fixed_json?: Json | null
          id?: string | null
          layer?: string | null
          learned_aliases?: Json | null
          raw_text?: string | null
          shop_id?: string | null
          wrong_json?: Json | null
        }
        Update: {
          created_at?: string | null
          fixed_json?: Json | null
          id?: string | null
          layer?: string | null
          learned_aliases?: Json | null
          raw_text?: string | null
          shop_id?: string | null
          wrong_json?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "corrections_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_balances: {
        Row: {
          balance: number | null
          credit_limit: number | null
          id: string | null
          khata_token: string | null
          last_activity_at: string | null
          name: string | null
          oldest_due: string | null
          phone: string | null
          shop_id: string | null
          type: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "parties_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_orders: {
        Row: {
          bill_total: number | null
          created_at: string | null
          id: string | null
          notes: string | null
          received_at: string | null
          sent_at: string | null
          shop_id: string | null
          status: string | null
          supplier_id: string | null
          supplier_name: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "orders_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "customer_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "party_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_price_comparison: {
        Row: {
          buy_price: number | null
          item_id: string | null
          item_name: string | null
          recorded_at: string | null
          shop_id: string | null
          source: string | null
          supplier_id: string | null
          supplier_name: string | null
          unit: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "price_history_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "reorder_cycle_stats"
            referencedColumns: ["item_id"]
          },
          {
            foreignKeyName: "price_history_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "customer_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "party_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          aliases: string[] | null
          created_at: string | null
          credit_limit: number | null
          id: string | null
          khata_token: string | null
          name: string | null
          phone: string | null
          shop_id: string | null
          type: string | null
        }
        ComputedFields: never
        Insert: {
          aliases?: string[] | null
          created_at?: string | null
          credit_limit?: number | null
          id?: string | null
          khata_token?: string | null
          name?: string | null
          phone?: string | null
          shop_id?: string | null
          type?: string | null
        }
        Update: {
          aliases?: string[] | null
          created_at?: string | null
          credit_limit?: number | null
          id?: string | null
          khata_token?: string | null
          name?: string | null
          phone?: string | null
          shop_id?: string | null
          type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parties_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      can_access_shop: { Args: { p_shop_id: string }; Returns: boolean }
      is_shop_owner: { Args: { p_shop_id: string }; Returns: boolean }
      receive_supplier_order: {
        Args: { p_bill_total?: number; p_order_id: string; p_shop_id: string }
        Returns: string
      }
      save_action: {
        Args: { p_envelope: Json; p_shop_id: string }
        Returns: Json
      }
      record_correction: {
        Args: {
          p_corrected_value: string
          p_field: string
          p_fixed: Json
          p_layer: string
          p_raw_phrase: string
          p_raw_text: string
          p_shop_id: string
          p_wrong: Json
          p_wrong_value: string | null
        }
        Returns: number
      }
      save_correction: {
        Args: {
          p_fixed: Json
          p_layer: string
          p_learned?: Json
          p_raw_text: string
          p_shop_id: string
          p_wrong: Json
        }
        Returns: string
      }
      save_memory_alias: {
        Args: {
          p_alias: string
          p_entity_id: string
          p_kind: string
          p_shop_id: string
        }
        Returns: boolean
      }
      undo_by_id: {
        Args: { p_shop_id: string; p_tx_id: string }
        Returns: string
      }
      undo_last: { Args: { p_shop_id: string }; Returns: string }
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
