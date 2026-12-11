
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '17.1'
  }
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "badges": {
                  Row: {
                    "code": string,"description": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"description": string,"name": string
                  }
                  Update: {
                    "code"?: string,"description"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"binder_badges": {
                  Row: {
                    "binder_id": string,"user_badge_id": string,"x": number,"y": number
                  }
                  ComputedFields: never
                  Insert: {
                    "binder_id": string,"user_badge_id": string,"x": number,"y": number
                  }
                  Update: {
                    "binder_id"?: string,"user_badge_id"?: string,"x"?: number,"y"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "binder_badges_binder_id_fkey"
      columns: ["binder_id"]
isOneToOne: false
      referencedRelation: "binders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "binder_badges_user_badge_id_fkey"
      columns: ["user_badge_id"]
isOneToOne: true
      referencedRelation: "user_badges"
      referencedColumns: ["id"]
    }
                  ]
                },"binder_links": {
                  Row: {
                    "binder_id": string,"created_at": string,"token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "binder_id": string,"created_at"?: string,"token": string
                  }
                  Update: {
                    "binder_id"?: string,"created_at"?: string,"token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "binder_links_binder_id_fkey"
      columns: ["binder_id"]
isOneToOne: true
      referencedRelation: "binders"
      referencedColumns: ["id"]
    }
                  ]
                },"binder_shares": {
                  Row: {
                    "binder_id": string,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "binder_id": string,"created_at"?: string,"user_id": string
                  }
                  Update: {
                    "binder_id"?: string,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "binder_shares_binder_id_fkey"
      columns: ["binder_id"]
isOneToOne: false
      referencedRelation: "binders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "binder_shares_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"binder_slots": {
                  Row: {
                    "binder_id": string,"card_id": string,"condition": string,"created_at": string,"page": number,"sleeve": string,"slot": number,"updated_at": string,"variant": string
                  }
                  ComputedFields: never
                  Insert: {
                    "binder_id": string,"card_id": string,"condition": string,"created_at"?: string,"page": number,"sleeve"?: string,"slot": number,"updated_at"?: string,"variant": string
                  }
                  Update: {
                    "binder_id"?: string,"card_id"?: string,"condition"?: string,"created_at"?: string,"page"?: number,"sleeve"?: string,"slot"?: number,"updated_at"?: string,"variant"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "binder_slots_binder_id_fkey"
      columns: ["binder_id"]
isOneToOne: false
      referencedRelation: "binders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "binder_slots_card_id_fkey"
      columns: ["card_id"]
isOneToOne: false
      referencedRelation: "cards"
      referencedColumns: ["id"]
    }
                  ]
                },"binder_targets": {
                  Row: {
                    "binder_id": string,"card_id": string,"page": number,"slot": number,"variant": string
                  }
                  ComputedFields: never
                  Insert: {
                    "binder_id": string,"card_id": string,"page": number,"slot": number,"variant": string
                  }
                  Update: {
                    "binder_id"?: string,"card_id"?: string,"page"?: number,"slot"?: number,"variant"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "binder_targets_binder_id_fkey"
      columns: ["binder_id"]
isOneToOne: false
      referencedRelation: "binders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "binder_targets_card_id_fkey"
      columns: ["card_id"]
isOneToOne: false
      referencedRelation: "cards"
      referencedColumns: ["id"]
    }
                  ]
                },"binders": {
                  Row: {
                    "cover_color": string,"cover_design": string,"created_at": string,"goal_set_id": string | null,"id": string,"is_public": boolean,"name": string,"owner_id": string,"page_count": number,"pockets": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cover_color"?: string,"cover_design"?: string,"created_at"?: string,"goal_set_id"?: string | null,"id"?: string,"is_public"?: boolean,"name": string,"owner_id"?: string,"page_count"?: number,"pockets": number,"updated_at"?: string
                  }
                  Update: {
                    "cover_color"?: string,"cover_design"?: string,"created_at"?: string,"goal_set_id"?: string | null,"id"?: string,"is_public"?: boolean,"name"?: string,"owner_id"?: string,"page_count"?: number,"pockets"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "binders_goal_set_id_fkey"
      columns: ["goal_set_id"]
isOneToOne: false
      referencedRelation: "card_sets"
      referencedColumns: ["id"]
    }
                  ]
                },"bulk_box_items": {
                  Row: {
                    "box_id": string,"card_id": string | null,"color": string | null,"condition": string | null,"created_at": string,"id": string,"kind": string,"label": string | null,"position": number,"row_index": number,"variant": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "box_id": string,"card_id"?: string | null,"color"?: string | null,"condition"?: string | null,"created_at"?: string,"id"?: string,"kind": string,"label"?: string | null,"position": number,"row_index": number,"variant"?: string | null
                  }
                  Update: {
                    "box_id"?: string,"card_id"?: string | null,"color"?: string | null,"condition"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"label"?: string | null,"position"?: number,"row_index"?: number,"variant"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "bulk_box_items_box_id_fkey"
      columns: ["box_id"]
isOneToOne: false
      referencedRelation: "bulk_boxes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bulk_box_items_card_id_fkey"
      columns: ["card_id"]
isOneToOne: false
      referencedRelation: "cards"
      referencedColumns: ["id"]
    }
                  ]
                },"bulk_boxes": {
                  Row: {
                    "color": string,"created_at": string,"id": string,"name": string,"owner_id": string,"row_count": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"id"?: string,"name": string,"owner_id"?: string,"row_count"?: number,"updated_at"?: string
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"id"?: string,"name"?: string,"owner_id"?: string,"row_count"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"card_prices": {
                  Row: {
                    "avg": number | null,"avg_foil": number | null,"avg1": number | null,"avg1_foil": number | null,"avg30": number | null,"avg30_foil": number | null,"avg7": number | null,"avg7_foil": number | null,"cardmarket_id": number,"guide_date": string,"low": number | null,"low_foil": number | null,"trend": number | null,"trend_foil": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avg"?: number | null,"avg_foil"?: number | null,"avg1"?: number | null,"avg1_foil"?: number | null,"avg30"?: number | null,"avg30_foil"?: number | null,"avg7"?: number | null,"avg7_foil"?: number | null,"cardmarket_id": number,"guide_date": string,"low"?: number | null,"low_foil"?: number | null,"trend"?: number | null,"trend_foil"?: number | null
                  }
                  Update: {
                    "avg"?: number | null,"avg_foil"?: number | null,"avg1"?: number | null,"avg1_foil"?: number | null,"avg30"?: number | null,"avg30_foil"?: number | null,"avg7"?: number | null,"avg7_foil"?: number | null,"cardmarket_id"?: number,"guide_date"?: string,"low"?: number | null,"low_foil"?: number | null,"trend"?: number | null,"trend_foil"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"card_sets": {
                  Row: {
                    "card_count_official": number | null,"card_count_total": number | null,"code": string | null,"id": string,"lang": string,"logo_url": string | null,"name": string,"release_date": string | null,"series_id": string | null,"series_name": string | null,"symbol_url": string | null,"tcgdex_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "card_count_official"?: number | null,"card_count_total"?: number | null,"code"?: string | null,"id": string,"lang": string,"logo_url"?: string | null,"name": string,"release_date"?: string | null,"series_id"?: string | null,"series_name"?: string | null,"symbol_url"?: string | null,"tcgdex_id": string,"updated_at"?: string
                  }
                  Update: {
                    "card_count_official"?: number | null,"card_count_total"?: number | null,"code"?: string | null,"id"?: string,"lang"?: string,"logo_url"?: string | null,"name"?: string,"release_date"?: string | null,"series_id"?: string | null,"series_name"?: string | null,"symbol_url"?: string | null,"tcgdex_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"cards": {
                  Row: {
                    "cardmarket_id": number | null,"category": string | null,"dex_ids": (number)[] | null,"display_name": string,"has_first_edition": boolean,"has_holo": boolean,"has_normal": boolean,"has_reverse": boolean,"hp": number | null,"id": string,"illustrator": string | null,"image_hd_url": string | null,"image_source": string,"image_url": string | null,"lang": string,"local_id": string,"name": string,"name_norm": string,"number_norm": string,"rarity": string | null,"search_text": string,"set_code": string | null,"set_id": string,"sort_number": number | null,"tcgdex_id": string,"tcgplayer_id": number | null,"types": (string)[] | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cardmarket_id"?: number | null,"category"?: string | null,"dex_ids"?: (number)[] | null,"display_name": string,"has_first_edition"?: boolean,"has_holo"?: boolean,"has_normal"?: boolean,"has_reverse"?: boolean,"hp"?: number | null,"id": string,"illustrator"?: string | null,"image_hd_url"?: string | null,"image_source"?: string,"image_url"?: string | null,"lang": string,"local_id": string,"name": string,"name_norm": string,"number_norm": string,"rarity"?: string | null,"search_text": string,"set_code"?: string | null,"set_id": string,"sort_number"?: number | null,"tcgdex_id": string,"tcgplayer_id"?: number | null,"types"?: (string)[] | null,"updated_at"?: string
                  }
                  Update: {
                    "cardmarket_id"?: number | null,"category"?: string | null,"dex_ids"?: (number)[] | null,"display_name"?: string,"has_first_edition"?: boolean,"has_holo"?: boolean,"has_normal"?: boolean,"has_reverse"?: boolean,"hp"?: number | null,"id"?: string,"illustrator"?: string | null,"image_hd_url"?: string | null,"image_source"?: string,"image_url"?: string | null,"lang"?: string,"local_id"?: string,"name"?: string,"name_norm"?: string,"number_norm"?: string,"rarity"?: string | null,"search_text"?: string,"set_code"?: string | null,"set_id"?: string,"sort_number"?: number | null,"tcgdex_id"?: string,"tcgplayer_id"?: number | null,"types"?: (string)[] | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cards_set_id_fkey"
      columns: ["set_id"]
isOneToOne: false
      referencedRelation: "card_sets"
      referencedColumns: ["id"]
    }
                  ]
                },"conversations": {
                  Row: {
                    "created_at": string,"id": string,"last_body": string | null,"last_kind": string | null,"last_message_at": string,"last_sender_id": string | null,"user_a": string,"user_a_read_at": string | null,"user_b": string,"user_b_read_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"last_body"?: string | null,"last_kind"?: string | null,"last_message_at"?: string,"last_sender_id"?: string | null,"user_a": string,"user_a_read_at"?: string | null,"user_b": string,"user_b_read_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"last_body"?: string | null,"last_kind"?: string | null,"last_message_at"?: string,"last_sender_id"?: string | null,"user_a"?: string,"user_a_read_at"?: string | null,"user_b"?: string,"user_b_read_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversations_last_sender_id_fkey"
      columns: ["last_sender_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_user_a_fkey"
      columns: ["user_a"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_user_b_fkey"
      columns: ["user_b"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"friendships": {
                  Row: {
                    "created_at": string,"requested_by": string,"responded_at": string | null,"status": string,"user_a": string,"user_b": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"requested_by": string,"responded_at"?: string | null,"status"?: string,"user_a": string,"user_b": string
                  }
                  Update: {
                    "created_at"?: string,"requested_by"?: string,"responded_at"?: string | null,"status"?: string,"user_a"?: string,"user_b"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "friendships_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "friendships_user_a_fkey"
      columns: ["user_a"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "friendships_user_b_fkey"
      columns: ["user_b"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "body": string | null,"conversation_id": string,"created_at": string,"id": string,"kind": string,"sender_id": string,"trade_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"conversation_id": string,"created_at"?: string,"id"?: string,"kind"?: string,"sender_id": string,"trade_id"?: string | null
                  }
                  Update: {
                    "body"?: string | null,"conversation_id"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"sender_id"?: string,"trade_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_sender_id_fkey"
      columns: ["sender_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_trade_id_fkey"
      columns: ["trade_id"]
isOneToOne: false
      referencedRelation: "trades"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "actor_id": string,"binder_id": string | null,"created_at": string,"id": string,"kind": string,"read_at": string | null,"trade_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"binder_id"?: string | null,"created_at"?: string,"id"?: string,"kind": string,"read_at"?: string | null,"trade_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "actor_id"?: string,"binder_id"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"read_at"?: string | null,"trade_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_binder_id_fkey"
      columns: ["binder_id"]
isOneToOne: false
      referencedRelation: "binders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_trade_id_fkey"
      columns: ["trade_id"]
isOneToOne: false
      referencedRelation: "trades"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"banner_path": string | null,"bio": string | null,"country": string | null,"created_at": string,"display_name": string | null,"id": string,"updated_at": string,"username": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"banner_path"?: string | null,"bio"?: string | null,"country"?: string | null,"created_at"?: string,"display_name"?: string | null,"id"?: string,"updated_at"?: string,"username": string
                  }
                  Update: {
                    "avatar_path"?: string | null,"banner_path"?: string | null,"bio"?: string | null,"country"?: string | null,"created_at"?: string,"display_name"?: string | null,"id"?: string,"updated_at"?: string,"username"?: string
                  }
                  Relationships: [
                    
                  ]
                },"trade_items": {
                  Row: {
                    "binder_id": string | null,"card_id": string,"condition": string,"from_sender": boolean,"page": number,"position": number,"sleeve": string,"slot": number,"trade_id": string,"variant": string
                  }
                  ComputedFields: never
                  Insert: {
                    "binder_id"?: string | null,"card_id": string,"condition": string,"from_sender": boolean,"page": number,"position": number,"sleeve": string,"slot": number,"trade_id": string,"variant": string
                  }
                  Update: {
                    "binder_id"?: string | null,"card_id"?: string,"condition"?: string,"from_sender"?: boolean,"page"?: number,"position"?: number,"sleeve"?: string,"slot"?: number,"trade_id"?: string,"variant"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trade_items_binder_id_fkey"
      columns: ["binder_id"]
isOneToOne: false
      referencedRelation: "binders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trade_items_card_id_fkey"
      columns: ["card_id"]
isOneToOne: false
      referencedRelation: "cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trade_items_trade_id_fkey"
      columns: ["trade_id"]
isOneToOne: false
      referencedRelation: "trades"
      referencedColumns: ["id"]
    }
                  ]
                },"trades": {
                  Row: {
                    "created_at": string,"id": string,"recipient_id": string,"responded_at": string | null,"sender_binder_id": string | null,"sender_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"recipient_id": string,"responded_at"?: string | null,"sender_binder_id"?: string | null,"sender_id": string,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"recipient_id"?: string,"responded_at"?: string | null,"sender_binder_id"?: string | null,"sender_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trades_recipient_id_fkey"
      columns: ["recipient_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trades_sender_binder_id_fkey"
      columns: ["sender_binder_id"]
isOneToOne: false
      referencedRelation: "binders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trades_sender_id_fkey"
      columns: ["sender_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_badges": {
                  Row: {
                    "badge_code": string,"earned_at": string,"id": string,"set_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "badge_code": string,"earned_at"?: string,"id"?: string,"set_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "badge_code"?: string,"earned_at"?: string,"id"?: string,"set_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_badges_badge_code_fkey"
      columns: ["badge_code"]
isOneToOne: false
      referencedRelation: "badges"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "user_badges_set_id_fkey"
      columns: ["set_id"]
isOneToOne: false
      referencedRelation: "card_sets"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "add_bulk_cards":
{ Args: { "p_box": string,"p_cards": Json,"p_row": number }; Returns: number
                           },
"add_bulk_divider":
{ Args: { "p_before": string,"p_box": string,"p_color": string,"p_label": string,"p_row": number }; Returns: string
                           },
"cancel_trade":
{ Args: { "p_trade": string }; Returns: undefined
                           },
"create_trade":
{ Args: { "p_offer": Json,"p_receive_binder": string,"p_recipient": string,"p_request": Json }; Returns: string
                           },
"get_shared_binder":
{ Args: { "p_token": string }; Returns: Json
                           },
"mark_conversation_read":
{ Args: { "p_conversation": string }; Returns: undefined
                           },
"mark_notifications_read":
{ Args: { "p_until": string }; Returns: undefined
                           },
"move_binder_card":
{ Args: { "p_binder": string,"p_from_page": number,"p_from_slot": number,"p_to_page": number,"p_to_slot": number }; Returns: undefined
                           },
"move_bulk_item":
{ Args: { "p_before": string,"p_item": string,"p_row": number }; Returns: undefined
                           },
"remove_friend":
{ Args: { "p_user": string }; Returns: undefined
                           },
"respond_to_friend_request":
{ Args: { "p_accept": boolean,"p_user": string }; Returns: undefined
                           },
"respond_to_trade":
{ Args: { "p_accept": boolean,"p_binder": string,"p_trade": string }; Returns: undefined
                           },
"search_cards":
{ Args: { "p_lang"?: string,"p_limit"?: number,"p_offset"?: number,"p_tokens": (string)[] }; Returns: {
              "display_name": string,"has_first_edition": boolean,"has_holo": boolean,"has_normal": boolean,"has_reverse": boolean,"id": string,"image_source": string,"image_url": string,"lang": string,"local_id": string,"name": string,"rarity": string,"score": number,"set_code": string,"set_id": string,"set_name": string
            }[]
                           },
"send_friend_request":
{ Args: { "p_user": string }; Returns: string
                           },
"send_message":
{ Args: { "p_body": string,"p_recipient": string }; Returns: string
                           },
"start_master_set":
{ Args: { "p_set_id": string }; Returns: string
                           },
"unread_conversation_count":
{ Args: Record<PropertyKey, never>; Returns: number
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
