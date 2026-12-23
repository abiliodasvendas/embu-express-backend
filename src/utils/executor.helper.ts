import { PERFIS_ADMINISTRATIVOS, PermissionKey, ROLES } from "../constants/permissions.enum.js";
import { AuthenticatedRequest, ExecutorAcao } from "../types/request.type.js";

export function obterExecutor(request: AuthenticatedRequest): ExecutorAcao {
    return {
        id: request.user?.id,
        perfil: request.user_profile?.perfil?.nome,
        permissoes: request.user_perms ?? [],
    };
}

export function executorPode(executor: ExecutorAcao, permissao: PermissionKey): boolean {
    return executor.perfil === ROLES.SUPER_ADMIN || executor.permissoes.includes(permissao);
}

/** Mesma hierarquia do front (canManageRole): perfis administrativos só são gerenciados por super_admin. */
export function podeGerenciarPerfil(executor: ExecutorAcao, perfilAlvo?: string): boolean {
    return executor.perfil === ROLES.SUPER_ADMIN || !perfilAlvo || !PERFIS_ADMINISTRATIVOS.includes(perfilAlvo);
}
