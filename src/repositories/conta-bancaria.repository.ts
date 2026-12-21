import { supabaseAdmin } from "../config/supabase.js";
import { ContaBancaria } from "../types/database.js";
import { z } from "zod";
import { contaBancariaSchema, updateContaBancariaSchema } from "../schemas/conta-bancaria.schema.js";

type CreateContaBancariaDTO = z.infer<typeof contaBancariaSchema>;
type UpdateContaBancariaDTO = z.infer<typeof updateContaBancariaSchema>;

export const contaBancariaRepository = {
  async list(empresaId?: number): Promise<ContaBancaria[]> {
    let query = supabaseAdmin
      .from("contas_bancarias")
      .select("*, empresa:empresas(id, nome_fantasia, razao_social, cnpj)")
      .order("created_at", { ascending: true });

    if (empresaId) {
      query = query.eq("empresa_id", empresaId);
    }

    const { data, error } = await query;
    if (error) {
      if (error.code === "PGRST205") {
        return [];
      }
      throw error;
    }
    return (data || []) as ContaBancaria[];
  },

  async getById(id: string): Promise<ContaBancaria | null> {
    const { data, error } = await supabaseAdmin
      .from("contas_bancarias")
      .select("*, empresa:empresas(id, nome_fantasia, razao_social, cnpj)")
      .eq("id", id)
      .single();

    if (error || !data) {
      return null;
    }
    return data as ContaBancaria;
  },

  async findDuplicate(
    empresaId: number,
    bancoNome: string,
    agencia?: string | null,
    conta?: string | null,
    excludeId?: string
  ): Promise<ContaBancaria | null> {
    const contaLimpa = conta?.trim();
    if (!contaLimpa) return null;

    let query = supabaseAdmin
      .from("contas_bancarias")
      .select("*")
      .eq("empresa_id", empresaId)
      .ilike("conta", contaLimpa);

    const agenciaLimpa = agencia?.trim();
    if (agenciaLimpa) {
      query = query.ilike("agencia", agenciaLimpa);
    } else {
      query = query.ilike("banco_nome", bancoNome.trim());
    }

    if (excludeId) {
      query = query.neq("id", excludeId);
    }

    const { data, error } = await query.maybeSingle();
    if (error || !data) return null;
    return data as ContaBancaria;
  },

  async create(data: CreateContaBancariaDTO): Promise<ContaBancaria> {
    const { data: inserted, error } = await supabaseAdmin
      .from("contas_bancarias")
      .insert([data])
      .select("*, empresa:empresas(id, nome_fantasia, razao_social, cnpj)")
      .single();

    if (error) throw error;
    return inserted as ContaBancaria;
  },

  async update(id: string, data: UpdateContaBancariaDTO): Promise<ContaBancaria> {
    const { data: updated, error } = await supabaseAdmin
      .from("contas_bancarias")
      .update(data)
      .eq("id", id)
      .select("*, empresa:empresas(id, nome_fantasia, razao_social, cnpj)")
      .single();

    if (error) throw error;
    return updated as ContaBancaria;
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabaseAdmin
      .from("contas_bancarias")
      .delete()
      .eq("id", id);

    if (error) throw error;
  },
};
