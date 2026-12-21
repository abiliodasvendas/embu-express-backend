const TAMANHO_PAGINA_SUPABASE = 1000;

interface PaginaSupabase<T> {
  data: T[] | null;
  error: unknown;
}

export async function buscarTodasAsLinhas<T>(
  consultarPagina: (inicio: number, fim: number) => PromiseLike<PaginaSupabase<T>>
): Promise<T[]> {
  const linhas: T[] = [];

  for (let inicio = 0; ; inicio += TAMANHO_PAGINA_SUPABASE) {
    const { data, error } = await consultarPagina(inicio, inicio + TAMANHO_PAGINA_SUPABASE - 1);
    if (error) throw error;

    const pagina = data ?? [];
    linhas.push(...pagina);

    if (pagina.length < TAMANHO_PAGINA_SUPABASE) return linhas;
  }
}
