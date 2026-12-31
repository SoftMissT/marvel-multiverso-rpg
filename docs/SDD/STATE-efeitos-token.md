---
title: "STATE — efeitos-token"
type: state
spo: L1
status: aguardando-gate
fase: requirements
updated: 2026-12-31
---
# STATE — efeitos-token

## Onde estamos
- Fase: **Requirements (proposta gerada, aguardando aprovação do Gate 2)**.
- Gates cruzados:
  - [x] **Gate 1 — Constitution** aprovado em 2026-12-31 (10 artigos mantidos; Cenário B confirmado: pasta isolada dentro do sistema).
  - [ ] **Gate 2 — Requirements (EARS)** aguardando aprovação em [[Requirements-efeitos-token]].
- Sistema: `SoftMissT/marvel-multiverso-rpg` v0.2.1, commit `11ca0ad`, Foundry mínimo 14, verificado 14.367.

## Fatos verificados no código
- `item.roll()` só dispara `marvel-multiverse.rollAttack` e `calcDamage` quando há rolagem **e** `system.attack` é true.
- Compêndio: 321 poderes, 108 de ataque e 213 sem ataque (inclui quase todo o teleporte). Os 213 não disparam hook.
- Os 18 poderes com `isElemental` vêm sem elemento no compêndio. A ficha já permite escolher (`system.element`, `actor.system.defaultElement`).

## Decisões
- Motor: Sequencer + JB2A na ação, Token Magic FX no estado que fica.
- Entrega: dentro do sistema (pasta isolada `module/fx/`), com hook `marvel-multiverse.usePower` em todo uso de poder.
- Escopo v1: teleporte estilo Noturno (origem → esconde/move → chegada, cancelável), todos os 14 elementos mapeados, condições persistentes (TMFX), override opcional na ficha do poder e SFX opcional.
- Gatilho: automático ao usar o poder.

## Próximo passo exato
Aprovar [[Requirements-efeitos-token]] (Gate 2 — 17 RFs em EARS). Depois, avançar para PDR / verificação do Research + Blueprint.

## Lições
- (vazio)

## Documentos Relacionados
- [[Constitution-efeitos-token]]
- [[Requirements-efeitos-token]]
- [[Research-efeitos-token]]
