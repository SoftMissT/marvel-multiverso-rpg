---
title: "Requirements — efeitos-token"
type: requirements
spo: L2
status: proposta
created: 2026-12-31
updated: 2026-12-31
tags: [sdd, requirements, product-requirements, marvel-multiverso-rpg, vfx]
---

# Requirements: Efeitos de Token (`efeitos-token`)

> [!warning] Proposta — Gate 2 pendente. Só avança para PDR/Blueprint após aprovação explícita do operador.

## Clarifications
> [!question] Decisões fechadas no passo de Clarify (2026-12-31)
- [x] **Entrega (Gate 1):** Pasta isolada dentro do sistema `marvel-multiverso-rpg`, com opção de desligar (Cenário B — Art. 10 da [[Constitution-efeitos-token]]).
- [x] **Teleporte (estilo Noturno):** Ao usar um poder de teleporte, o usuário escolhe o destino no cenário; toca efeito de saída na origem, o token desaparece, move-se para o destino e reaparece com efeito de chegada (cancelável com ESC/clique direito, sem alterar regras ou Foco).
- [x] **Cobertura de elementos (v1):** Todos os **14 elementos** do sistema (`Air`, `Earth`, `Electricity`, `Energy`, `Fire`, `Force`, `Hellfire`, `Ice`, `Iron`, `Sound`, `Water`, `Chemical`, `Toxin`, `Swarm`) mapeados na tabela de dados, com fallback genérico se o asset não existir no pacote JB2A instalado.
- [x] **Override por poder (v1):** Resolução automática pela tabela de dados + campo opcional na ficha do poder para escolher um preset específico ou desativar o efeito daquele poder.
- [x] **Áudio (v1):** Suporte a **SFX opcional** quando o preset ou override possuir arquivo de áudio configurado, sem obrigatoriedade de assets próprios no repositório.

## 1. Introdução e Visão Geral
> [!abstract] Resumo Executivo
> Camada visual opcional integrada ao sistema **Marvel Multiverso RPG** (Foundry VTT v14+) que dispara animações no mapa (Sequencer + JB2A) e filtros persistentes nos tokens (Token Magic FX) automaticamente ao usar poderes ou aplicar/remover condições — sem interferir em regras, Foco, dano ou rolagens.

### 1.1. Problema
Atualmente, usar poderes como **Teleporte**, **Controle Elemental** (Gelo, Fogo, Eletricidade, etc.) ou aplicar condições (`ablaze`, `bleeding`, `invisible`, `paralyzed`, etc.) gera apenas texto no chat e ícones de status. Além disso, os **213 poderes sem ataque** (incluindo quase todo o conjunto de Teleporte) não emitem nenhum hook hoje em `item.roll()`.

### 1.2. Visão
Tornar o combate e a exploração visualmente imediatos no estilo quadrinhos/cinema (ex.: Noturno desaparecendo em fumaça num canto do mapa e surgindo no outro; rajada de gelo cruzando do atacante ao alvo; aura de chamas persistindo enquanto `ablaze` estiver ativa), mantendo degradação silenciosa quando os módulos visuais não estiverem instalados.

## 2. Metas e Objetivos
- **Meta 1 (Cobertura de disparo):** 100% dos 321 poderes do compêndio (108 com ataque + 213 sem ataque) emitem o hook único de uso de poder.
- **Meta 2 (Cobertura elemental):** 14/14 elementos oficiais do sistema mapeados na tabela de dados com resolução determinística testada em Node.
- **Meta 3 (Segurança operacional):** 0 erros ou travamentos quando Sequencer, JB2A ou Token Magic FX estiverem ausentes ou desativados.
- **Meta 4 (Confiabilidade de rede):** exatamente 1 execução visual por uso de poder (sem duplicação em mesas com múltiplos clientes conectados).

## 3. User Stories

### US-001: Teleporte cinematográfico (estilo Noturno)
**Descrição**: Como jogador ou Mestre, quero usar um poder de Teleporte, clicar no ponto de destino no mapa e ver meu token desaparecer com efeito visual na origem e surgir no destino, para que o teleporte tenha impacto visual imediato na mesa.

**Critérios de Aceitação**:
- [ ] Ao usar um poder de Teleporte com um token ativo no cenário, o cursor permite escolher o ponto de destino.
- [ ] Ao confirmar o destino, toca o efeito de saída na origem, o token fica oculto/desaparece, move-se para o destino e reaparece com efeito de chegada.
- [ ] Cancelar a seleção (ESC ou clique direito) aborta o efeito e não move o token.

### US-002: Poderes elementais e de ataque no mapa
**Descrição**: Como jogador, quero que poderes elementais (Gelo, Fogo, Eletricidade, etc.) e poderes de ataque disparem automaticamente o efeito visual correspondente entre meu token e o(s) alvo(s) selecionado(s), respeitando o elemento do poder ou o elemento padrão do personagem.

**Critérios de Aceitação**:
- [ ] Poderes com `isElemental` resolvem o elemento em `item.system.element || actor.system.defaultElement`.
- [ ] Com alvos marcados (`game.user.targets`), projéteis/rajadas saem do token do usuário até cada alvo; sem alvo, toca efeito local no token do usuário (ou conforme o tipo do preset).
- [ ] Todos os 14 elementos possuem entrada mapeada na tabela de dados.

### US-003: Condições persistentes no token
**Descrição**: Como Mestre, quero que condições oficiais (`ablaze`, `invisible`, `paralyzed`, `bleeding`, etc.) apliquem um filtro visual persistente no token (via Token Magic FX) e removam o filtro automaticamente quando a condição terminar.

**Critérios de Aceitação**:
- [ ] Aplicar uma condição mapeada adiciona o filtro visual correspondente ao(s) token(s) do ator.
- [ ] Remover a condição limpa automaticamente apenas o filtro criado por ela, sem apagar outros filtros ativos.

### US-004: Override na ficha do poder e controle de SFX
**Descrição**: Como Mestre ou jogador dono do ator, quero poder escolher um preset visual diferente (ou desligar o efeito) diretamente na ficha de um poder específico, e opcionalmente tocar um SFX configurado.

**Critérios de Aceitação**:
- [ ] A ficha de `power` oferece seleção de modo (`Automático`, preset específico ou `Desativado`).
- [ ] Quando um preset/override define um arquivo de áudio válido e o SFX estiver habilitado, o som toca junto com a animação.

### US-005: Mesa sem módulos visuais instalados
**Descrição**: Como Mestre com instalação limpa do sistema, quero que o sistema abra e execute todos os poderes normalmente mesmo sem Sequencer, JB2A ou Token Magic FX instalados.

**Critérios de Aceitação**:
- [ ] O sistema carrega sem erro de console quando nenhum módulo visual está ativo.
- [ ] O Mestre recebe no máximo 1 notificação informativa por sessão se os efeitos estiverem ligados e faltarem módulos recomendados.

## 4. Requisitos Funcionais (notação EARS)

### Ubiquitous
- **RF-001**: The token-effects subsystem shall operate strictly as a visual and audio layer without modifying damage, Focus, Karma, conditions, or roll outcomes.
- **RF-002**: The token-effects subsystem shall resolve effect presets through a pure, data-driven mapping table covering powers, all 14 official elements, power sets, and official conditions, testable outside Foundry VTT.
- **RF-003**: The token-effects subsystem shall resolve power identity in priority order: explicit item override flag/field, compendium source identifier (`_stats.compendiumSource` / `flags`), power set + element, and localized/canonical name only as last fallback, with zero hardcoded world IDs.
- **RF-004**: The system shall expose a single world/client toggle setting allowing the GM or user to disable token effects completely.

### Event-Driven
- **RF-005**: When any Actor uses a `power` item via `item.roll()` (with or without an attack roll), the system shall emit a dedicated hook `marvel-multiverse.usePower` carrying `{ actor, item, token, targets, element, roll }` once from the triggering client.
- **RF-006**: When `marvel-multiverse.usePower` fires and effects are enabled, the token-effects subsystem shall resolve the matching preset and execute the animation once from the triggering client (replicated to other clients by Sequencer), never duplicating playback per connected user.
- **RF-007**: When a Teleport power is triggered and the user has permission to update the source token, the token-effects subsystem shall prompt for a destination point on the active canvas, play the departure effect at the origin, hide/move the token to the destination, and play the arrival effect at the destination.
- **RF-008**: When an elemental power is triggered, the token-effects subsystem shall resolve the element from `item.system.element`, falling back to `actor.system.defaultElement`, and select the corresponding preset among the 14 official elements.
- **RF-009**: When an official status condition is applied to an Actor with active tokens on a scene, the token-effects subsystem shall apply the mapped persistent Token Magic FX filter (tagged with a deterministic filter ID) to those tokens.
- **RF-010**: When an official status condition is removed from an Actor, the token-effects subsystem shall remove the corresponding deterministic Token Magic FX filter from the Actor's tokens.

### State-Driven
- **RF-011**: While a mapped condition or sustained effect remains active on an Actor, the token-effects subsystem shall preserve its persistent visual filter on the token without stacking duplicate instances of the same filter ID.

### Optional Feature
- **RF-012**: Where a `power` item defines an explicit effect override (`disabled` or a chosen preset ID), the token-effects subsystem shall honor that override instead of the automatic lookup table.
- **RF-013**: Where a resolved preset or override includes an audio file path and SFX playback is enabled in settings, the token-effects subsystem shall play the configured sound synchronized with the visual sequence.

### Unwanted Behavior
- **RF-014**: If Sequencer, JB2A, or Token Magic FX is not installed or inactive, then the token-effects subsystem shall skip the unavailable layer gracefully without throwing errors or blocking `item.roll()`, and shall display at most one informational warning per session to the GM.
- **RF-015**: If a resolved asset path does not exist in the installed Sequencer/JB2A database, then the token-effects subsystem shall fall back to a generic available preset or skip silently without throwing console errors.
- **RF-016**: If the user cancels Teleport destination targeting (ESC or right-click) or lacks permission to move the token, then the token-effects subsystem shall abort cleanly without moving the token or playing arrival effects.
- **RF-017**: If an Actor has no placed token on the active canvas when a power is used, then the token-effects subsystem shall skip canvas playback cleanly without errors.

## 5. Requisitos Não Funcionais

| ID | Descrição | Categoria | Prioridade |
| :--- | :--- | :--- | :--- |
| RNF-001 | A resolução pura de preset (lookup na tabela) deve executar em < 5 ms e rodar via `node --test` sem dependência do Foundry. | Performance / Testabilidade | Alta |
| RNF-002 | Nenhum asset proprietário ou de terceiros (JB2A, sons pagos) pode ser commitado no repositório (Art. 8 da Constitution). | Licenciamento / Segurança | Crítica |
| RNF-003 | Toda nova chave de interface (settings, override na ficha de poder, avisos) deve existir espelhada em `lang/pt-BR.json` e `lang/en.json`. | Internacionalização | Alta |
| RNF-004 | O subsistema deve viver isolado em pasta própria dentro do sistema (ex.: `module/fx/`) sem acoplar lógica visual aos DataModels de combate (Art. 10). | Manutenibilidade | Alta |

## 6. Não-Objetivos (Out of Scope na v1)
- Editor visual completo de sequências/timelines (estilo Automated Animations completo) — na v1 o override escolhe presets prontos ou desliga o efeito.
- Criação ou empacotamento de sprites/vídeos/áudios próprios no repositório.
- Modificação mecânica de distância máxima de teleporte, linha de visão ou colisão de paredes como regra bloqueante (o controle tático permanece com o jogador/Mestre; opcionalmente apenas visualização).
- Compatibilidade com Foundry v12 ou v13 (Art. 1: alvo único Foundry v14+).

## 7. Glossário
- **Preset:** Entrada declarativa na tabela de dados descrevendo tipo de efeito (`beam`, `burst`, `teleport`, `self`, `persistent`), caminhos de asset JB2A/Sequencer, parâmetros de filtro Token Magic FX e caminho opcional de SFX.
- **Filtro determinístico:** Filtro Token Magic FX identificado por `filterId` previsível (ex.: `mm-fx-status-ablaze`) para permitir remoção limpa e evitar empilhamento duplicado.

---
**Conformidade**: este documento adere integralmente aos 10 artigos da [[Constitution-efeitos-token]].

**Documentos Relacionados**:
- [[STATE-efeitos-token]]
- [[Constitution-efeitos-token]]
- [[Research-efeitos-token]]
- [[PDR-efeitos-token]]
- [[Blueprint-efeitos-token]]
- [[Specs-efeitos-token]]
