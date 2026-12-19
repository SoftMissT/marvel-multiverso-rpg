# LGPD Privacy Engineering Status

**Projeto**: marvel-multiverso-rpg (Sistema Foundry VTT v14+)
**Cenário**: B (Análise estática de privacidade em sistema auto-hospedado)
**Enquadramento declarativo**: Software open-source local/auto-hospedado sem backend próprio (o mantenedor `SoftMissT` não atua como controlador de dados de mesas de terceiros; cada administrador/GM de servidor Foundry é o controlador de sua própria instância — Art. 5º, VI, LGPD).
**Início**: 2026-12-19
**Última atualização**: 2026-12-19
**Canal de privacidade/segurança**: GitHub Security Advisories (`SoftMissT/marvel-multiverso-rpg`) — ver `SECURITY.md`.

## Escopo verificado vs. fora do repositório

- **Verificado no código (`module/**/*.mjs`, `templates/**/*.hbs`, `system.json`)**:
  - `0` chamadas de rede externas (`fetch`, `XMLHttpRequest`, beacons ou URLs `http(s)://` em código de runtime).
  - `0` uso de `localStorage`, `sessionStorage`, `document.cookie` ou SDKs de analytics/rastreamento.
  - `0` transferência internacional de dados iniciada pelo sistema.
  - Único ponto de registro de metadados de usuário Foundry: `module/helpers/error-logger.mjs`, que grava localmente `user.id`, `user.name` e `user.isGM` no Journal `[LOG DE ERROS] Marvel Multiverso RPG` com `ownership.default = 0` (restrito ao GM) e exportação JSON manual apenas sob ação explícita do GM.
  - Correção de segurança aplicada em `module/documents/chat-message.mjs` (remoção de `innerHTML` sem escape em `nameText` e escape com `foundry.utils.escapeHTML` na lista de alvos).
- **Fora do repositório (responsabilidade de quem hospeda o Foundry VTT)**:
  - Configuração de HTTPS/TLS, contas de usuário, backups, retenção de logs do servidor Foundry e eventual hospedagem em nuvem (The Forge, AWS, Oracle, etc.).
  - Avaliação jurídica formal se o operador vier a hospedar serviço público/comercial ou coletar dados fora do Foundry.

## Gaps e recomendações

- [x] `SECURITY.md` criado com política de divulgação responsável e orientação de sanitização de logs exportados.
- [x] `CONTRIBUTING.md` criado proibindo envio de exports de mundo, tokens e dados pessoais em issues/PRs.
- [x] Hardening XSS em `module/documents/chat-message.mjs` (`textContent` + `foundry.utils.escapeHTML`).
- [ ] (Opcional futuro) Adicionar opção "Exportar JSON anonimizado" no `error-logger.mjs` (mascarando `user.name` e `user.id`) para facilitar envio seguro em issues públicas.
