import { CADASTRO_STATUS } from "../constants/cadastro.enum.js";
import { SITUACAO_ALOCACAO_ITEM } from "../constants/item-equipamento.enum.js";
import type { AlocacaoEmAbertoComStatus } from "../repositories/colaborador-item.repository.js";
import type { ColaboradorItemDetalhado, ColaboradorItemDTO, ContagemAlocacaoItemDTO } from "../types/dtos/colaborador-item.dto.js";

export function obterSituacaoAlocacao(
    dataDevolucao: string | null,
    statusColaborador: string | null | undefined
): SITUACAO_ALOCACAO_ITEM {
    if (dataDevolucao) return SITUACAO_ALOCACAO_ITEM.DEVOLVIDO;
    if (statusColaborador === CADASTRO_STATUS.INATIVO) return SITUACAO_ALOCACAO_ITEM.NAO_DEVOLVIDO;
    return SITUACAO_ALOCACAO_ITEM.ALOCADO;
}

export function comSituacaoAlocacao(alocacao: ColaboradorItemDetalhado): ColaboradorItemDTO {
    return {
        ...alocacao,
        situacao: obterSituacaoAlocacao(alocacao.data_devolucao, alocacao.colaborador?.status),
    };
}

export function contarAlocacoesEmAbertoPorItem(
    alocacoes: AlocacaoEmAbertoComStatus[]
): Map<number, ContagemAlocacaoItemDTO> {
    const contagens = new Map<number, ContagemAlocacaoItemDTO>();

    for (const alocacao of alocacoes) {
        const contagem = contagens.get(alocacao.item_id) ?? { total_alocado: 0, total_nao_devolvido: 0 };
        const situacao = obterSituacaoAlocacao(null, alocacao.colaborador?.status);

        if (situacao === SITUACAO_ALOCACAO_ITEM.NAO_DEVOLVIDO) {
            contagem.total_nao_devolvido += 1;
        } else {
            contagem.total_alocado += 1;
        }

        contagens.set(alocacao.item_id, contagem);
    }

    return contagens;
}

