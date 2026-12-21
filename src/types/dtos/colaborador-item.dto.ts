import { SITUACAO_ALOCACAO_ITEM } from "../../constants/item-equipamento.enum.js";
import type { Tables } from "../database.types.js";

export type ColaboradorItemRow = Tables<"colaborador_itens">;

export interface UsuarioResumoDTO {
    id: string;
    nome_completo: string;
}

export interface ColaboradorResumoDTO extends UsuarioResumoDTO {
    cpf: string | null;
    status: string;
}

export interface ItemResumoDTO {
    id: number;
    nome: string;
    categoria: { id: number; nome: string } | null;
}

export type ColaboradorItemDetalhado = ColaboradorItemRow & {
    item: ItemResumoDTO | null;
    colaborador: ColaboradorResumoDTO | null;
    criado_por_usuario: UsuarioResumoDTO | null;
    devolvido_por_usuario: UsuarioResumoDTO | null;
};

export type ColaboradorItemDTO = ColaboradorItemDetalhado & {
    situacao: SITUACAO_ALOCACAO_ITEM;
};

export interface ContagemAlocacaoItemDTO {
    total_alocado: number;
    total_nao_devolvido: number;
}

export interface AlocarItensDTO {
    colaborador_id: string;
    itens_ids: number[];
    data_alocacao: string;
    observacao?: string | null;
}

export interface DevolverItemDTO {
    data_devolucao: string;
    observacao_devolucao?: string | null;
}
