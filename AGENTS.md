# AGENTS.md

As instruções estão em [CLAUDE.md](CLAUDE.md). Resumo:

- Nunca commite na `main`: use `feature/xxxx` ou `fix/xxxx` e abra um Pull
  Request. Só o usuário faz o merge.
- `sdk/` é cópia do app: não edite aqui.
- Depois de mudar o código, rode `npm run build` e commite o `dist/`.
- Registre cada alteração em `HISTORICO.md`.
