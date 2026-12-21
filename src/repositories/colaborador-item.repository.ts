import { supabaseAdmin } from "../config/supabase.js";
import type { TablesInsert, TablesUpdate } from "../types/database.types.js";
import type { ColaboradorItemDetalhado, ColaboradorItemRow } from "../types/dtos/colaborador-item.dto.js";
import { buscarTodasAsLinhas } from "../utils/supabase-paginacao.helper.js";

export type AlocacaoEmAbertoComStatus = Pick<ColaboradorItemRow, "item_id"> & {
    colaborador: { status: string } | null;
};

export type DadosDevolucaoAlocacao = Pick<TablesUpdate<"colaborador_itens">, "data_devolucao" | "devolvido_por" | "observacao_devolucao">;

const SELECT_ALOCACAO_DETALHADA = `
    *,
    item:itens_equipamentos(id, nome, categoria:categoria_itens(id, nome)),
    colaborador:usuarios!colaborador_id(id, nome_completo, cpf, status),
    criado_por_usuario:usuarios!criado_por(id, nome_completo),
    devolvido_por_usuario:usuarios!devolvido_por(id, nome_completo)
`;

export const colaboradorItemRepository = {
    async inserir(alocacoes: TablesInsert<"colaborador_itens">[]): Promise<ColaboradorItemRow[]> {
        const { data, error } = await supabaseAdmin
            .from("colaborador_itens")
            .insert(alocacoes)
            .select();

        if (error) throw error;
        return data || [];
    },

    async buscarPorId(id: number): Promise<ColaboradorItemRow | null> {
        const { data, error } = await supabaseAdmin
            .from("colaborador_itens")
            .select("*")
            .eq("id", id)
            .maybeSingle();

        if (error) throw error;
        return data;
    },

    async listarPorColaborador(colaboradorId: string): Promise<ColaboradorItemDetalhado[]> {
        const { data, error } = await supabaseAdmin
            .from("colaborador_itens")
            .select(SELECT_ALOCACAO_DETALHADA)
            .eq("colaborador_id", colaboradorId)
            .order("data_alocacao", { ascending: false })
            .order("id", { ascending: false });

        if (error) throw error;
        return (data || []) as ColaboradorItemDetalhado[];
    },

    async listarEmAbertoPorItem(itemId: number): Promise<ColaboradorItemDetalhado[]> {
        const { data, error } = await supabaseAdmin
            .from("colaborador_itens")
            .select(SELECT_ALOCACAO_DETALHADA)
            .eq("item_id", itemId)
            .is("data_devolucao", null)
            .order("data_alocacao", { ascending: false })
            .order("id", { ascending: false });

        if (error) throw error;
        return (data || []) as ColaboradorItemDetalhado[];
    },

    async listarEmAbertoPorColaborador(colaboradorId: string): Promise<ColaboradorItemRow[]> {
        const { data, error } = await supabaseAdmin
            .from("colaborador_itens")
            .select("*")
            .eq("colaborador_id", colaboradorId)
            .is("data_devolucao", null);

        if (error) throw error;
        return data || [];
    },

    async listarTodasEmAbertoComStatusColaborador(): Promise<AlocacaoEmAbertoComStatus[]> {
        return buscarTodasAsLinhas<AlocacaoEmAbertoComStatus>((inicio, fim) =>
            supabaseAdmin
                .from("colaborador_itens")
                .select("item_id, colaborador:usuarios!colaborador_id(status)")
                .is("data_devolucao", null)
                .order("id", { ascending: true })
                .range(inicio, fim)
                .returns<AlocacaoEmAbertoComStatus[]>()
        );
    },

    async registrarDevolucao(ids: number[], dados: DadosDevolucaoAlocacao): Promise<void> {
        const { error } = await supabaseAdmin
            .from("colaborador_itens")
            .update({ ...dados, updated_at: new Date().toISOString() })
            .in("id", ids)
            .is("data_devolucao", null);

        if (error) throw error;
    },

    async desfazerDevolucao(id: number): Promise<void> {
        const { error } = await supabaseAdmin
            .from("colaborador_itens")
            .update({
                data_devolucao: null,
                devolvido_por: null,
                observacao_devolucao: null,
                updated_at: new Date().toISOString(),
            })
            .eq("id", id)
            .not("data_devolucao", "is", null);

        if (error) throw error;
    },
};
