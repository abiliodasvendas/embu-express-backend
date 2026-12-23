UPDATE permissoes SET descricao = 'Visualizar lista e detalhes das atividades da equipe' WHERE nome_interno = 'ponto:admin_ver';
UPDATE permissoes SET descricao = 'Inserir registro de atividade manualmente no painel' WHERE nome_interno = 'ponto:admin_criar';
UPDATE permissoes SET descricao = 'Excluir registro de atividade equivocado' WHERE nome_interno = 'ponto:admin_deletar';
UPDATE permissoes SET descricao = 'Visualizar o próprio espelho de atividade' WHERE nome_interno = 'ponto:ver_meu';
