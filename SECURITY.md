# Política de Segurança

## Versões suportadas

| Versão | Foundry VTT | Suporte |
| --- | --- | --- |
| `0.1.x` | `v14+` (verificado em `14.367`) | Ativo |
| `< 0.1.0` | `v14` | Encerrado |

## Como reportar uma vulnerabilidade

**Não abra issues públicas para falhas de segurança.**

1. Utilize o canal privado de **GitHub Security Advisories**:
   - https://github.com/SoftMissT/marvel-multiverso-rpg/security/advisories/new
2. Inclua no relato:
   - Versão do sistema (`system.json`) e versão do Foundry VTT.
   - Passos objetivos para reproduzir o problema.
   - Impacto observado (ex.: XSS em ficha/chat, escalonamento de permissão jogador → GM, vazamento de dados de documento oculto).
3. Prazo estimado de triagem inicial: até **5 dias úteis**.

## Controles de segurança do sistema

- **Sem telemetria nem chamadas externas:** o código do sistema (`module/`, `templates/`, `styles/`) não executa `fetch`, `XMLHttpRequest`, beacons ou envio de dados para servidores de terceiros.
- **Sem avaliação dinâmica de código:** o sistema não utiliza `eval()` nem `new Function()`.
- **Prevenção de XSS:** campos exibidos no chat e nas fichas passam por escape de HTML (`textContent` / `foundry.utils.escapeHTML`) e `<prose-mirror>` nativo do Foundry v14.
- **Isolamento de permissões:**
  - `CONFIG.ActiveEffect.legacyTransferral = false`.
  - O Journal automático de diagnóstico (`[LOG DE ERROS] Marvel Multiverso RPG`) é criado com `ownership.default = 0` (acesso exclusivo do Mestre/GM).
  - O compêndio `inimigos` é distribuído com `PLAYER: NONE` por padrão.

## Privacidade e LGPD (Lei nº 13.709/2018)

- Este software é executado **exclusivamente na instância local/auto-hospedada do Foundry VTT** controlada pelo Mestre da mesa.
- O mantenedor (`SoftMissT`) **não coleta, armazena nem recebe dados pessoais** de jogadores ou mestres.
- O **Log de Erros & Relatório GM** registra localmente identificadores da sessão Foundry (`user.id`, `user.name`, IDs de atores/itens e stack trace) apenas no Journal exclusivo do Mestre. Ao exportar um relatório JSON para anexar em issues públicas, **remova nomes reais, IPs ou dados pessoais** antes de publicar.
- Nunca publique arquivos de exportação de mundo, senhas, chaves de API ou tokens em issues ou Pull Requests.
