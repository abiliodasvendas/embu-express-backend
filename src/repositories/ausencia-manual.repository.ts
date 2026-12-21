import { supabaseAdmin } from "../config/supabase.js";
import type { Tables, TablesInsert } from "../types/database.types.js";

export type AusenciaManual = Tables<"ausencias_manuais">;
export type NovaAusenciaManual = Pick<TablesInsert<"ausencias_manuais">, "usuario_id" | "colaborador_cliente_id" | "data_referencia" | "criado_por">;

const filtroTurnoOuLegado = (colaboradorClienteId: number) =>
    `colaborador_cliente_id.eq.${colaboradorClienteId},colaborador_cliente_id.is.null`;

export const ausenciaManualRepository = {
    async upsert(ausencia: NovaAusenciaManual): Promise<void> {
        const { error } = await supabaseAdmin
            .from("ausencias_manuais")
            .upsert(ausencia, { onConflict: "usuario_id,colaborador_cliente_id,data_referencia" });

        if (error) throw error;
    },

    async removerDoTurno(usuarioId: string, dataReferencia: string, colaboradorClienteId: number | null): Promise<void> {
        let query = supabaseAdmin
            .from("ausencias_manuais")
            .delete()
            .eq("usuario_id", usuarioId)
            .eq("data_referencia", dataReferencia);

        if (colaboradorClienteId) query = query.or(filtroTurnoOuLegado(colaboradorClienteId));

        const { error } = await query;
        if (error) throw error;
    },

    async listarPorData(dataReferencia: string): Promise<AusenciaManual[]> {
        const { data, error } = await supabaseAdmin
            .from("ausencias_manuais")
            .select("*")
            .eq("data_referencia", dataReferencia);

        if (error) throw error;
        return data || [];
    },

    async listarDoColaborador(usuarioId: string, dataReferencia: string): Promise<AusenciaManual[]> {
        const { data, error } = await supabaseAdmin
            .from("ausencias_manuais")
            .select("*")
            .eq("usuario_id", usuarioId)
            .eq("data_referencia", dataReferencia);

        if (error) throw error;
        return data || [];
    }
};
