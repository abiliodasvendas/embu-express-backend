import { messages } from "../constants/messages.js";
import { AppError } from "../errors/AppError.js";
import { colaboradorItemRepository } from "../repositories/colaborador-item.repository.js";
import type {
    AlocarItensDTO,
    ColaboradorItemDTO,
    ColaboradorItemRow,
    DevolverItemDTO,
} from "../types/dtos/colaborador-item.dto.js";
import { comSituacaoAlocacao } from "../utils/alocacao-item.helper.js";
import { toLocalDateString } from "../utils/utils.js";

function validarDataAlocacao(dataAlocacao: string): void {
    if (dataAlocacao > toLocalDateString()) {
        throw new AppError(messages.itemEquipamento.erro.dataAlocacaoFutura, 400);
    }
}

function validarDataDevolucao(alocacoes: ColaboradorItemRow[], dataDevolucao: string): void {
    if (dataDevolucao > toLocalDateString()) {
        throw new AppError(messages.itemEquipamento.erro.dataDevolucaoFutura, 400);
    }

    if (alocacoes.some((alocacao) => dataDevolucao < alocacao.data_alocacao)) {
        throw new AppError(messages.itemEquipamento.erro.dataDevolucaoAntesDaAlocacao, 400);
    }
}

async function buscarAlocacaoOuFalhar(id: number): Promise<ColaboradorItemRow> {
    const alocacao = await colaboradorItemRepository.buscarPorId(id);
    if (!alocacao) throw new AppError(messages.itemEquipamento.erro.alocacaoNaoEncontrada, 404);
    return alocacao;
}

export const alocacaoItemService = {
    async alocarItens(dados: AlocarItensDTO, criadoPor?: string): Promise<ColaboradorItemRow[]> {
        validarDataAlocacao(dados.data_alocacao);

        return colaboradorItemRepository.inserir(
            dados.itens_ids.map((itemId) => ({
                colaborador_id: dados.colaborador_id,
                item_id: itemId,
                quantidade: 1,
                data_alocacao: dados.data_alocacao,
                observacao: dados.observacao || null,
                criado_por: criadoPor || null,
            }))
        );
    },

    async listarPorColaborador(colaboradorId: string): Promise<ColaboradorItemDTO[]> {
        const alocacoes = await colaboradorItemRepository.listarPorColaborador(colaboradorId);
        return alocacoes.map(comSituacaoAlocacao);
    },

    async listarEmAbertoPorItem(itemId: number): Promise<ColaboradorItemDTO[]> {
        const alocacoes = await colaboradorItemRepository.listarEmAbertoPorItem(itemId);
        return alocacoes.map(comSituacaoAlocacao);
    },

    async devolverItem(id: number, dados: DevolverItemDTO, devolvidoPor?: string): Promise<void> {
        const alocacao = await buscarAlocacaoOuFalhar(id);
        if (alocacao.data_devolucao) {
            throw new AppError(messages.itemEquipamento.erro.alocacaoJaDevolvida, 400);
        }

        validarDataDevolucao([alocacao], dados.data_devolucao);
        await colaboradorItemRepository.registrarDevolucao([id], {
            data_devolucao: dados.data_devolucao,
            observacao_devolucao: dados.observacao_devolucao || null,
            devolvido_por: devolvidoPor || null,
        });
    },

    async devolverTodosDoColaborador(colaboradorId: string, dados: DevolverItemDTO, devolvidoPor?: string): Promise<void> {
        const alocacoesEmAberto = await colaboradorItemRepository.listarEmAbertoPorColaborador(colaboradorId);
        if (alocacoesEmAberto.length === 0) {
            throw new AppError(messages.itemEquipamento.erro.nenhumItemEmAberto, 400);
        }

        validarDataDevolucao(alocacoesEmAberto, dados.data_devolucao);
        await colaboradorItemRepository.registrarDevolucao(
            alocacoesEmAberto.map((alocacao) => alocacao.id),
            {
                data_devolucao: dados.data_devolucao,
                observacao_devolucao: dados.observacao_devolucao || null,
                devolvido_por: devolvidoPor || null,
            }
        );
    },

    async desfazerDevolucao(id: number): Promise<void> {
        const alocacao = await buscarAlocacaoOuFalhar(id);
        if (!alocacao.data_devolucao) {
            throw new AppError(messages.itemEquipamento.erro.alocacaoNaoDevolvida, 400);
        }

        await colaboradorItemRepository.desfazerDevolucao(id);
    },
};
