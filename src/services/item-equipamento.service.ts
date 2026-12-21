import { supabaseAdmin } from "../config/supabase.js";
import { CategoriaItem, ItemEquipamento } from "../types/database.js";
import { AppError } from "../errors/AppError.js";
import { colaboradorItemRepository } from "../repositories/colaborador-item.repository.js";
import { contarAlocacoesEmAbertoPorItem } from "../utils/alocacao-item.helper.js";

export const categoriaItemService = {
  async listCategorias(): Promise<CategoriaItem[]> {
    const { data, error } = await supabaseAdmin
      .from("categoria_itens")
      .select("*")
      .order("nome", { ascending: true });

    if (error) throw error;
    return data || [];
  },

  async createCategoria(nome: string): Promise<CategoriaItem> {
    const { data, error } = await supabaseAdmin
      .from("categoria_itens")
      .insert([{ nome }])
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        throw new AppError("Já existe uma categoria cadastrada com este nome.", 400);
      }
      throw error;
    }
    return data;
  },

  async updateCategoria(id: number, nome: string): Promise<CategoriaItem> {
    const { data, error } = await supabaseAdmin
      .from("categoria_itens")
      .update({ nome, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        throw new AppError("Já existe uma categoria cadastrada com este nome.", 400);
      }
      throw error;
    }
    return data;
  },

  async deleteCategoria(id: number): Promise<boolean> {
    const { error } = await supabaseAdmin
      .from("categoria_itens")
      .delete()
      .eq("id", id);

    if (error) throw error;
    return true;
  },
};

export const itemEquipamentoService = {
  async listItens(): Promise<ItemEquipamento[]> {
    const [{ data, error }, alocacoesEmAberto] = await Promise.all([
      supabaseAdmin
        .from("itens_equipamentos")
        .select(`
          *,
          categoria:categoria_itens(*)
        `)
        .order("nome", { ascending: true }),
      colaboradorItemRepository.listarTodasEmAbertoComStatusColaborador(),
    ]);

    if (error) throw error;

    const contagensPorItem = contarAlocacoesEmAbertoPorItem(alocacoesEmAberto);

    return (data || []).map((item) => ({
      ...item,
      ...(contagensPorItem.get(item.id) ?? { total_alocado: 0, total_nao_devolvido: 0 }),
    }));
  },

  async createItem(nome: string, categoriaId: number, ativo: boolean = true): Promise<ItemEquipamento> {
    const { data, error } = await supabaseAdmin
      .from("itens_equipamentos")
      .insert([{ nome, categoria_id: categoriaId, ativo }])
      .select(`
        *,
        categoria:categoria_itens(*)
      `)
      .single();

    if (error) {
      if (error.code === "23505") {
        throw new AppError("Já existe um item cadastrado com este nome.", 400);
      }
      throw error;
    }
    return data;
  },

  async updateItem(id: number, nome: string, categoriaId: number, ativo: boolean): Promise<ItemEquipamento> {
    const { data, error } = await supabaseAdmin
      .from("itens_equipamentos")
      .update({ nome, categoria_id: categoriaId, ativo, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select(`
        *,
        categoria:categoria_itens(*)
      `)
      .single();

    if (error) {
      if (error.code === "23505") {
        throw new AppError("Já existe um item cadastrado com este nome.", 400);
      }
      throw error;
    }
    return data;
  },

  async deleteItem(id: number): Promise<boolean> {
    const { error } = await supabaseAdmin
      .from("itens_equipamentos")
      .delete()
      .eq("id", id);

    if (error) throw error;
    return true;
  },
};
