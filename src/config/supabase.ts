import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env.js";

if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error("Variáveis SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY não encontradas");
}

const criarClienteSupabase = (): SupabaseClient =>
  createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

export const supabaseAdmin: SupabaseClient = criarClienteSupabase();

/**
 * signInWithPassword e refreshSession trocam a credencial do cliente pela do usuário logado.
 * Por isso nunca podem ser chamados no supabaseAdmin, que é compartilhado entre as requisições.
 */
export const criarClienteAutenticacao = criarClienteSupabase;
