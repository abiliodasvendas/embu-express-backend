import { supabaseAdmin } from "../config/supabase.js";
import type { Tables, TablesInsert } from "../types/database.types.js";

export type TentativaInicioBloqueada = Tables<"tentativas_inicio_bloqueadas">;
export type NovaTentativaInicioBloqueada = Omit<TablesInsert<"tentativas_inicio_bloqueadas">, "id" | "created_at" | "tentado_em">;

export type TentativaInicioBloqueadaDetalhada = TentativaInicioBloqueada & {
    usuario: { id: string; nome_completo: string } | null;
    colaborador_cliente: { id: number; cliente: { nome_fantasia: string } | null } | null;
};

export const tentativaInicioBloqueadaRepository = {
    async inserir(tentativa: NovaTentativaInicioBloqueada): Promise<void> {
        const { error } = await supabaseAdmin
            .from("tentativas_inicio_bloqueadas")
            .insert(tentativa);

        if (error) throw error;
    },

    async listarPorData(dataReferencia: string): Promise<TentativaInicioBloqueadaDetalhada[]> {
        const { data, error } = await supabaseAdmin
            .from("tentativas_inicio_bloqueadas")
            .select("*, usuario:usuarios(id, nome_completo), colaborador_cliente:colaborador_clientes(id, cliente:clientes(nome_fantasia))")
            .eq("data_referencia", dataReferencia)
            .order("tentado_em", { ascending: true });

        if (error) throw error;
        return data || [];
    }
};
