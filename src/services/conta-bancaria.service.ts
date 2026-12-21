import { AppError } from "../errors/AppError.js";
import { ContaBancaria } from "../types/database.js";
import { ContaBancariaComSaldoDTO } from "../types/dtos/conta-bancaria.dto.js";
import { z } from "zod";
import { contaBancariaSchema, updateContaBancariaSchema } from "../schemas/conta-bancaria.schema.js";
import { contaBancariaRepository } from "../repositories/conta-bancaria.repository.js";
import { folhaContasPagarService } from "./folha-contas-pagar.service.js";
import { extratoBancarioRepository } from "../repositories/extrato-bancario.repository.js";
import {
  arredondarMoeda,
  getPeriodoMensal,
  montarMovimentacoesContaBancaria,
  resumirMovimentacoesPeriodo,
} from "../utils/movimentacao-conta-bancaria.helper.js";
import { calcularPrevisaoConta, mapearContaPadraoPorEmpresa } from "../utils/previsao-conta-bancaria.helper.js";

type CreateContaBancariaDTO = z.infer<typeof contaBancariaSchema>;
type UpdateContaBancariaDTO = z.infer<typeof updateContaBancariaSchema>;

export const contaBancariaService = {
  async list(empresaId?: number): Promise<ContaBancaria[]> {
    return contaBancariaRepository.list(empresaId);
  },

  async getById(id: string): Promise<ContaBancaria> {
    const data = await contaBancariaRepository.getById(id);
    if (!data) {
      throw new AppError("Conta bancária não encontrada", 404);
    }
    return data;
  },

  async create(data: CreateContaBancariaDTO): Promise<ContaBancaria> {
    const duplicate = await contaBancariaRepository.findDuplicate(
      data.empresa_id,
      data.banco_nome,
      data.agencia,
      data.conta
    );
    if (duplicate) {
      throw new AppError(
        "Já existe uma conta bancária cadastrada com esta agência e número de conta para esta empresa.",
        409
      );
    }
    return contaBancariaRepository.create(data);
  },

  async update(id: string, data: UpdateContaBancariaDTO): Promise<ContaBancaria> {
    const exists = await contaBancariaRepository.getById(id);
    if (!exists) {
      throw new AppError("Conta bancária não encontrada para atualização", 404);
    }
    const duplicate = await contaBancariaRepository.findDuplicate(
      data.empresa_id ?? exists.empresa_id,
      data.banco_nome ?? exists.banco_nome,
      data.agencia !== undefined ? data.agencia : exists.agencia,
      data.conta !== undefined ? data.conta : exists.conta,
      id
    );
    if (duplicate) {
      throw new AppError(
        "Já existe uma conta bancária cadastrada com esta agência e número de conta para esta empresa.",
        409
      );
    }
    return contaBancariaRepository.update(id, data);
  },

  async delete(id: string): Promise<void> {
    const exists = await contaBancariaRepository.getById(id);
    if (!exists) {
      throw new AppError("Conta bancária não encontrada para exclusão", 404);
    }
    await contaBancariaRepository.delete(id);
  },

  async listComSaldos(empresaId?: number, mes?: number, ano?: number): Promise<ContaBancariaComSaldoDTO[]> {
    const contas = await contaBancariaRepository.list(empresaId);
    if (!contas || contas.length === 0) return [];

    const mesAlvo = mes || new Date().getMonth() + 1;
    const anoAlvo = ano || new Date().getFullYear();
    const periodo = getPeriodoMensal(mesAlvo, anoAlvo);

    const [dadosRealizados, pendencias, itensColaboradores] = await Promise.all([
      extratoBancarioRepository.getMovimentacoesRealizadas(contas.map((c) => c.id)),
      contaBancariaRepository.getPendenciasParaPrevisao(),
      folhaContasPagarService.listarItensColaboradoresParaContasPagar(mesAlvo, anoAlvo, empresaId),
    ]);

    const movimentacoes = montarMovimentacoesContaBancaria(dadosRealizados, new Map(), periodo.dataInicio);
    const contextoPrevisao = {
      mes: mesAlvo,
      ano: anoAlvo,
      pendencias,
      itensColaboradores,
      contaPadraoPorEmpresa: mapearContaPadraoPorEmpresa(contas),
    };

    return contas.map((conta) => {
      const resumo = resumirMovimentacoesPeriodo(
        movimentacoes.filter((mov) => mov.conta_bancaria_id === conta.id),
        periodo
      );
      const previsao = calcularPrevisaoConta(conta, contextoPrevisao);

      return {
        ...conta,
        saldo_atual: resumo.saldo_final,
        saldo_projetado: arredondarMoeda(resumo.saldo_final + previsao.entradas_previstas - previsao.saidas_previstas),
        total_entradas_realizadas: resumo.total_entradas,
        total_saidas_realizadas: resumo.total_saidas,
        total_entradas_previstas: previsao.entradas_previstas,
        total_saidas_previstas: previsao.saidas_previstas,
        total_transferencias_entrada: resumo.total_transferencias_entrada,
        total_transferencias_saida: resumo.total_transferencias_saida,
        total_transacoes: resumo.movimentacoes_periodo.length,
      };
    });
  },
};
