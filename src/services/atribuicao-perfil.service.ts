import { supabaseAdmin } from "../config/supabase.js";
import { messages } from "../constants/messages.js";
import { PERFIS_ADMINISTRATIVOS, PERMISSIONS, ROLES } from "../constants/permissions.enum.js";
import { AppError } from "../errors/AppError.js";
import { ExecutorAcao } from "../types/request.type.js";

async function isPerfilAdministrativo(perfilId: number): Promise<boolean> {
    const { data, error } = await supabaseAdmin
        .from("perfis")
        .select("nome")
        .eq("id", perfilId)
        .single();
    if (error) throw error;

    return PERFIS_ADMINISTRATIVOS.includes(data.nome);
}

function negarAtribuicao(perfilId: number): never {
    throw new AppError(messages.usuario.erro.atribuirPerfil, 403, { perfilId });
}

export const atribuicaoPerfilService = {
    async validarNovoUsuario(perfilId: number, executor: ExecutorAcao): Promise<void> {
        if (executor.perfil === ROLES.SUPER_ADMIN) return;
        if (executor.permissoes.includes(PERMISSIONS.PERFIS.VER)) return;
        if (await isPerfilAdministrativo(perfilId)) negarAtribuicao(perfilId);
    },

    /** O acesso ao próprio cadastro dispensa USUARIOS.EDITAR na rota, mas não autoriza trocar o próprio cargo. */
    async validarTroca(perfilAtualId: number, novoPerfilId: number, executor: ExecutorAcao): Promise<void> {
        if (perfilAtualId === novoPerfilId) return;
        if (executor.perfil === ROLES.SUPER_ADMIN) return;
        if (!executor.permissoes.includes(PERMISSIONS.USUARIOS.EDITAR)) negarAtribuicao(novoPerfilId);

        await this.validarNovoUsuario(novoPerfilId, executor);
    },
};
