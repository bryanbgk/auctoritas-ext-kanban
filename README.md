# Kanban e recorrência — extensão do Auctoritas

Quadro **Kanban** com colunas configuráveis e **tarefas recorrentes**, que se
recriam como cópia ao serem concluídas. A próxima data é contada a partir da
data limite.

## Instalar

No app Auctoritas: **Configurações → Extensões → Catálogo oficial → Ver →
Kanban e recorrência → Instalar**. O app confere o SHA-256 dos arquivos antes
de instalar.

## O que faz

- Seletor **Lista | Kanban** na tela principal.
- Colunas: renomear, reordenar, excluir e adicionar (até 12). Configurações:
  - **coluna inicial**;
  - **coluna das concluídas**: mover para ela conclui a tarefa, e concluir
    move para ela;
  - **coluna-gatilho** opcional para a recorrência.
- Mover cards pelas setas ‹ ›, pelo seletor de coluna ou arrastando (no
  computador). O "+" de cada coluna cria a tarefa nela.
- Recorrência a cada N dias, semanas, meses ou anos:
  - criada uma única vez, quando a tarefa é concluída (ou entra na coluna-gatilho);
  - a próxima data = data limite anterior + intervalo;
  - opção para pular datas que já passaram.
- A nova ocorrência copia tudo: cor, tags, fixação, horário, notificação,
  itens (desmarcados) e dados de outras extensões.

## Desenvolvimento

Requer Node 24+.

```bash
npm install
npm test
npm run dev   # mostra a URL do manifest.json para instalar no app
```

No app: **Configurações → Extensões → Desenvolvedor**, cole a URL mostrada,
toque em **Instalar da URL** e, a cada mudança, em **Recarregar**.

### Estrutura

| Caminho | Conteúdo |
|---|---|
| `extension.json` | manifesto (id, nome, versão, apiVersion) |
| `src/` | código da extensão |
| `test/` | testes com `sdk/testing.ts` (sem precisar do app) |
| `sdk/` | cópia do SDK do app (tipos, shims de React, config do Vite, testes). **Não editar** |
| `dist/` | build publicado. É commitado, porque o catálogo aponta para ele |

### Publicar uma versão

1. Numa branch `feature/...` ou `fix/...`, suba a versão em `extension.json`
   e `package.json`, rode `npm run build` e commite o código e o `dist/`.
2. Abra o PR. Depois do merge, rode `npm run release-info` na `main`.
3. Abra um PR em
   [auctoritas-extensions](https://github.com/bryanbgk/auctoritas-extensions)
   com o bloco impresso.

Guia completo de extensões: `docs/EXTENSOES.md` no
[repositório do app](https://github.com/bryanbgk/auctoritas).
