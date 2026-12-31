---
title: "Research — efeitos-token"
type: research
spo: L3
updated: 2026-12-31
---
# Research

## Sistema (código, commit 11ca0ad)
`module/documents/item.mjs`:
```js
if (this.system.attack) {
    Hooks.callAll('marvel-multiverse.rollAttack', this, roll);
    Hooks.callAll('marvel-multiverse.calcDamage', this, roll);
}
```
- A mensagem de ataque leva flags `itemId`, `actorId` e `targets` (com `uuid` e `ac`). A mensagem só de descrição não leva flags.
- `config.mjs` define elementos (air, earth, electricity, energy, fire, force, hellfire, ice, iron, sound, water, toxin, chemical, swarm) e condições (ablaze, paralyzed, pinned, stunned, invisible, entre outras).
- **Inferência:** um hook novo no sistema, chamado em todo uso de poder, resolve os 213 poderes sem ataque.

## Dependências candidatas
| Módulo | Achado | Fonte |
|---|---|---|
| Sequencer | 4.3.0 na página de releases; 4.0.0 exige v13+, "verified on v14" | https://github.com/fantasycalendar/FoundryVTT-Sequencer/releases (cópia de 2026-11-20) |
| Token Magic FX | 0.8.4, Foundry 14 (verificado 14.363) | https://foundryvtt.com/packages/tokenmagic |
| JB2A (conteúdo grátis) | listado como verificado até v14 | https://foundrymods.com/compatibility |
| Automated Animations | listado como verificado no v14 | https://foundrymods.com/compatibility |

Fonte secundária cita Sequencer 4.3.2: https://github.com/p4535992/foundryvtt-dnd5e-support-premade-kit

## Não verificado
- API do Sequencer para crosshair, persistência e teleporte: conferir na documentação antes do Blueprint. O Context7 não tem o módulo do Foundry (só retornou o da Unity).
- Se o Automated Animations funciona com um sistema que ele não conhece.
- Nada foi executado dentro do Foundry.

## Documentos Relacionados
- [[STATE-efeitos-token]]
- [[Constitution-efeitos-token]]
