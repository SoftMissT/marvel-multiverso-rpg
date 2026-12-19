# Como Contribuir — Marvel Multiverso RPG

Obrigado pelo interesse em melhorar o **Marvel Multiverso RPG** para Foundry VTT v14+!

## Antes de começar

1. Leia o [README.md](README.md) e a licença [CC BY-NC-SA 4.0](LICENSE). Toda contribuição enviada a este repositório é licenciada sob **CC BY-NC-SA 4.0**.
2. **Conteúdo proprietário:** nunca inclua textos copiados integralmente de livros oficiais, PDFs, artes protegidas sem permissão, segredos, tokens ou exports de mundo.

## Reportando bugs

1. Abra uma issue em: https://github.com/SoftMissT/marvel-multiverso-rpg/issues/new
2. Informe:
   - Versão do sistema e do Foundry VTT (ex.: `0.1.0` / `14.367`).
   - Módulos ativos relevantes (além do obrigatório `dice-so-nice`).
   - Passos para reproduzir e captura de tela, se for erro visual.
   - Se possível, use a macro **Log de Erros & Relatório GM** para exportar o log do erro — **sanitizando nomes reais ou dados pessoais** antes de anexar.
3. Para falhas de segurança, siga a [Política de Segurança](SECURITY.md) em vez de abrir issue pública.

## Enviando código (Pull Requests)

### Padrões técnicos obrigatórios

- **Alvo:** Foundry VTT v14+ (`ApplicationV2`, `ActorSheetV2`, `ItemSheetV2`, `DialogV2`, `TypeDataModel`, `<prose-mirror>`).
- **Schema e idioma:** chaves internas de dados em inglês (`system.abilities.*`, `system.attributes.*`); textos visíveis em português via `MARVEL_MULTIVERSE.*` espelhados em `lang/pt-BR.json` e `lang/en.json`.
- **Estilos:** edite diretamente `styles/marvel-multiverso.css` (CSS nativo, sem Sass/etapa de build). Sempre valide contraste no tema escuro do Foundry v14.
- **Segurança:** não introduza `eval`, `new Function`, chamadas de rede externas ou HTML não escapado (`innerHTML` com dados de usuário).

### Verificação antes de abrir o PR

```bash
npm test
git diff --check
```

Valide também a sintaxe dos arquivos `.mjs` alterados com `node --check <arquivo>` e descreva no PR o que foi testado ao vivo no Foundry VTT v14+.
