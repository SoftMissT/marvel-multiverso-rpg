# Política de Segurança — Marvel Multiverso RPG

- **Uso privado:** este sistema Foundry VTT (`marvel-multiverso-rpg`) é mantido por SoftMissT para uso privado em mesa.
- **Sem segredos no repositório:** nunca commite tokens, senhas, `.env`, exports de mundo (`worlds/`), arquivos de licença do Foundry ou dados pessoais de jogadores.
- **Segurança em código Foundry VTT:**
  - Não utilize `eval`, `new Function` ou injeção de HTML não sanitizado em templates Handlebars ou `ChatMessage`.
  - Respeite permissões de GM (`game.user.isGM`) e propriedade de documentos (`document.isOwner`) em toda mutação ou ação administrativa.
  - Valide fórmulas manuais antes de passá-las para `Roll`.
- **Sem conteúdo proprietário:** não inclua textos integrais, artes ou compêndios protegidos por direitos autorais de livros oficiais da Marvel.
