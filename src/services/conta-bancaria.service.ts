import { AppError } from "../errors/AppError.js";
import { ContaBancaria } from "../types/database.js";
import { ContaBancariaComSaldoDTO, ResumoCaixaContasDTO } from "../types/dtos/conta-bancaria.dto.js";
import { z } from "zod";
import { contaBancariaSchema, updateContaBancariaSchema } from "../schemas/conta-bancaria.schema.js";
import { contaBancariaRepository } from "../repositories/conta-bancaria.repository.js";
import { caixaService } from "./caixa.service.js";
import { arredondarMoeda } from "../utils/movimentacao-conta-bancaria.helper.js";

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
    const posicao = await caixaService.getPosicaoCaixa(
      mes || new Date().getMonth() + 1,
      ano || new Date().getFullYear(),
      empresaId
    );

    return posicao.contas.map((conta) => {
      const resumo = caixaService.resumirPosicaoCaixa(posicao, conta.id);
      return {
        ...conta,
        saldo_atual: resumo.saldo_final,
        saldo_projetado: resumo.saldo_previsto_fim_mes,
        total_entradas_realizadas: resumo.total_entradas,
        total_saidas_realizadas: resumo.total_saidas,
        total_entradas_previstas: resumo.falta_receber,
        total_saidas_previstas: resumo.falta_pagar,
        total_transferencias_entrada: resumo.total_transferencias_entrada,
        total_transferencias_saida: resumo.total_transferencias_saida,
        total_transacoes: resumo.movimentacoes_periodo.length,
      };
    });
  },

  async getResumoCaixa(empresaId?: number, mes?: number, ano?: number): Promise<ResumoCaixaContasDTO> {
    const posicao = await caixaService.getPosicaoCaixa(
      mes || new Date().getMonth() + 1,
      ano || new Date().getFullYear(),
      empresaId
    );
    const resumo = caixaService.resumirPosicaoCaixa(posicao);

    return {
      total_contas: posicao.contas.length,
      saldo_inicio_mes: resumo.saldo_anterior,
      saldo_atual: resumo.saldo_final,
      entrou_no_mes: arredondarMoeda(resumo.total_entradas - resumo.total_transferencias_entrada),
      saiu_no_mes: arredondarMoeda(resumo.total_saidas - resumo.total_transferencias_saida),
      falta_receber: resumo.falta_receber,
      falta_pagar: resumo.falta_pagar,
      saldo_previsto_fim_mes: resumo.saldo_previsto_fim_mes,
    };
  },
};
