import { supabaseAdmin } from "../config/supabase.js";
import { POSTGRES_REGISTRO_DUPLICADO } from "../constants/ativmob-webhook.enum.js";
import { AtivMobWebhookEvent } from "../types/database.js";
import { TablesInsert } from "../types/database.types.js";

export const ativMobWebhookRepository = {
  async insertEvent(record: TablesInsert<"ativmob_webhook_events">): Promise<void> {
    const { error } = await supabaseAdmin.from("ativmob_webhook_events").insert([record]);

    if (error && error.code !== POSTGRES_REGISTRO_DUPLICADO) throw error;
  },

  async listRecent(limit = 50): Promise<AtivMobWebhookEvent[]> {
    const { data, error } = await supabaseAdmin
      .from("ativmob_webhook_events")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) return [];
    return (data || []) as AtivMobWebhookEvent[];
  },
};
