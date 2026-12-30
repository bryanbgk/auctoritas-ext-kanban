# Instruções para agentes — extensão Kanban (Auctoritas)

Extensão **externa** do app Auctoritas (github.com/bryanbgk/auctoritas).
Ela é compilada aqui e instalada no app pelo catálogo oficial
(github.com/bryanbgk/auctoritas-extensions). Idioma: **português do Brasil**.

## Fluxo obrigatório: branch + Pull Request

- **Nunca commite direto na `main`.** Crie a branch a partir da `main`:
  `feature/xxxx` para funções novas e `fix/xxxx` para correções.
- Envie a branch e abra um PR para a `main`. **Só o usuário aprova e faz o
  merge.** Sem merge e sem force push na `main`.
- Se não der para abrir o PR, passe o link
  `https://github.com/bryanbgk/auctoritas-ext-kanban/compare/main...<branch>`.

## Antes de começar

1. Leia `HISTORICO.md`.
2. A API e as regras de extensões estão no guia do app:
   `docs/EXTENSOES.md` em github.com/bryanbgk/auctoritas (cópia dos tipos em
   `sdk/auctoritas.ts`).

## Regras desta extensão

- Importe só de `auctoritas` (alias do `sdk/`), `react`, `lucide-react` e de
  arquivos da própria extensão. CSS só com classes `.ext-kanban-*`.
- **`sdk/` não é editado aqui**: é cópia do `sdk/` do app. Para atualizar,
  copie de novo do repositório do app.
- O manifesto fica em `extension.json` (id, nome, versão, apiVersion). A
  versão do `package.json` acompanha a do `extension.json`.
- **`dist/` é commitado**: o catálogo aponta para os arquivos de `dist/` num
  commit. Depois de mudar o código, rode `npm run build` e commite o `dist/`.
  O CI falha se ele estiver desatualizado.

## Ao terminar uma alteração

1. Suba a versão em `extension.json` e `package.json`: minor para funções,
   patch para correções.
2. Rode `npm test` e `npm run build`, e commite o código e o `dist/`.
3. Adicione uma entrada no topo de `HISTORICO.md`.
4. Abra o PR.
5. **Depois do merge**, publique no catálogo: na `main` atualizada, rode
   `npm run release-info`. Ele imprime o bloco da versão (commit + SHA-256).
   Abra um PR no `auctoritas-extensions` adicionando esse bloco em
   `versions` da entrada `kanban`.

## Comandos (Node 24+)

```bash
npm install
npm test             # vitest (usa sdk/testing.ts, sem o app)
npm run build        # gera dist/extension.js, dist/extension.css, dist/manifest.json
npm run dev          # recompila ao salvar e serve dist/ em :5174 com CORS
npm run release-info # bloco de versão para o catálogo
```

Para testar no app durante o desenvolvimento: **Configurações → Extensões →
Desenvolvedor**, cole `http://<ip-do-pc>:5174/manifest.json`, toque em
"Instalar da URL" e depois em "Recarregar" a cada mudança.
