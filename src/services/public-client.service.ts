import { supabaseAdmin } from "../config/supabase.js";
import { AppError } from "../errors/AppError.js";
import { controleAtividadeService } from "./controle-atividade.service.js";
import { Client, RegistroPonto } from "../types/database.js";

export const publicClientService = {
    /**
     * Valida se um cliente existe e está ativo pelo public_id
     */
    async getClientByPublicId(publicId: string): Promise<Partial<Client>> {
        const { data, error } = await supabaseAdmin
            .from("clientes")
            .select("id, nome_fantasia, ativo")
            .eq("public_id", publicId)
            .maybeSingle();

        if (error) throw error;
        if (!data) throw new AppError("Link inválido ou cliente não encontrado.", 404);
        if (!data.ativo) throw new AppError("A visualização está indisponível. Entre em contato com o administrativo.", 403);

        return data;
    },

    /**
     * Lista colaboradores vinculados ao cliente
     */
    async listCollaborators(clienteId: number): Promise<{
        id: string;
        nome_completo: string;
        links: {
            id: number;
            cliente_id: number;
            horarios?: { dia_semana: number; hora_inicio: string; hora_fim: string; }[];
        }[];
    }[]> {
        const { data, error } = await supabaseAdmin
            .from("usuarios")
            .select(`
                id, 
                nome_completo, 
                links:colaborador_clientes!inner(
                    id, 
                    cliente_id,
                    horarios:colaborador_cliente_horarios(
                        dia_semana,
                        hora_inicio,
                        hora_fim
                    )
                )
            `)
            .eq("links.cliente_id", clienteId)
            .eq("status", "ATIVO")
            .order("nome_completo", { ascending: true });

        if (error) throw error;
        return (data || []) as { id: string; nome_completo: string; links: { id: number; cliente_id: number; horarios?: { dia_semana: number; hora_inicio: string; hora_fim: string; }[] }[] }[];
    },

    /**
     * Controle de Ponto Público (Scoped by client)
     */
    async getControlePonto(clienteId: number, dataReferencia: string): Promise<RegistroPonto[]> {
        return controleAtividadeService.listarDoDia({ data_referencia: dataReferencia, cliente_id: clienteId });
    },

    /**
     * Espelho de Ponto Público (Scoped by client and user)
     */
    async getEspelhoPonto(clienteId: number, usuarioId: string, mes: number, ano: number): Promise<any> {
        // Aproveita a lógica consolidada de relatório, mas filtrando pelo cliente do link público
        const { pontoRelatorioService } = await import("./ponto-relatorio.service.js");
        const reports = await pontoRelatorioService.getEspelhoPonto(usuarioId, mes, ano);
        
        // Filtra para manter o consolidado (index 0) e os turnos pertencentes a este cliente
        return reports.filter(r => r.shift_id === 0 || String(r.cliente_id) === String(clienteId));
    }
};
