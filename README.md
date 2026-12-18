<div align="center">
  <img src="assets/ui/mmrpg-repo.jpg" alt="Marvel Multiverso RPG Foundry VTT v14+" width="900">

# MARVEL MULTIVERSO RPG

### Sistema de RPG para Foundry VTT v14+

**Fichas • Dado Marvel dM • Vantagem & Problema • Dano • Efeitos Ativos**

![Foundry VTT](https://img.shields.io/badge/Foundry_VTT-v14%2B-ff6400?style=for-the-badge)
![Versão](https://img.shields.io/badge/Sistema-2.2.0-e11c4b?style=for-the-badge)
![Idiomas](https://img.shields.io/badge/i18n-pt--BR_%7C_en-53f5a1?style=for-the-badge)
![Licença](https://img.shields.io/badge/Licen%C3%A7a-MIT-gold?style=for-the-badge)
![Uso](https://img.shields.io/badge/Uso-Privado-555555?style=for-the-badge)

[Visão geral](#visão-geral) · [Recursos](#recursos) · [Instalação](#instalação) · [Como usar](#como-usar) · [Desenvolvimento](#desenvolvimento-e-testes) · [Estado](#estado-do-desenvolvimento) · [Segurança](#segurança) · [Licença](#licença-e-créditos)
</div>

> [!WARNING]
> **Uso privado, validação estática nesta rodada.** Compatibilidade declarada no manifesto: Foundry VTT v14+ (verificado em `14.367`). Os testes automatizados cobrem manifesto, i18n e estrutura; fichas, rolagens e `dice-so-nice` ainda não foram exercitados em runtime nesta rodada.

---

## Visão geral

**Marvel Multiverso RPG** é um sistema privado em Português (Brasil) para **Foundry VTT v14+**, mantido por **SoftMissT**, reestruturado a partir da implementação MIT de `mjording/marvel-multiverse` para a arquitetura moderna do Foundry v14 (`ApplicationV2`, `ActorSheetV2`, `ItemSheetV2`, `DialogV2`, `DataModel`).

- **Idioma padrão:** `pt-BR` (`lang/pt-BR.json`), com base em inglês em `lang/en.json`.
- **Sem etapa de build:** JavaScript ES modules, Handlebars e CSS nativos.
- **Sem compêndios/packs:** nenhum pack é declarado em `system.json`.
- **Sem sockets:** `socket: false` no manifesto.
- **Não afiliado:** sem vínculo com Marvel Entertainment, LLC ou The Walt Disney Company e sem conteúdo proprietário dos livros oficiais.

---

## Recursos

| Área                    | O que o sistema entrega                                                                                                                                                                                                                                                                                                                                           |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Ficha de Personagem** | Cabeçalho com retrato, codename, ranque, karma, saúde/foco com RD, deslocamento, iniciativa, manobra de equipe, atributos e multiplicadores de dano. Três abas: **Atributos** (poderes, traços & tags, elemento padrão), **Biografia** (ocupação, origem, dados físicos, equipe, base, histórico, personalidade, características marcantes) e **Equip. & Armas**. |
| **Ficha de NPC**        | Painel compacto (690×500) com codename, ranque, saúde/foco/RD, atributos, multiplicadores de dano, poderes, traços e tags.                                                                                                                                                                                                                                        |
| **7 tipos de Item**     | `item` (Item), `weapon` (Arma), `trait` (Traço), `tag` (Tag), `origin` (Origem), `occupation` (Ocupação) e `power` (Poder). Cada tipo usa sua própria ficha em `templates/item/item-${type}-sheet.hbs`.                                                                                                                                                           |
| **Dado Marvel (dM)**    | Termo de dado customizado com denominação `m`; a face **M** (resultado 1) vale **6** e marca **Rolagem Fantástica**. Modos **Normal**, **Vantagem** e **Problema**.                                                                                                                                                                                               |
| **Ataque e dano**       | Com alvos marcados, o card de ataque do GM mostra acerto/erro contra a defesa. O botão **Dano** publica no chat o cálculo: Dado Marvel × multiplicador do atributo (menos a RD do alvo, quando houver) + valor do atributo, em dano de Saúde ou Foco; resultado Fantástico dobra o dano.                                                                          |
| **Iniciativa**          | Fórmula em `CONFIG.Combat.initiative`: `{1d6,1dm,1d6} + @attributes.init.value`.                                                                                                                                                                                                                                                                                  |
| **Efeitos ativos**      | Categorias **Temporários**, **Passivos** e **Inativos** via `module/helpers/effects.mjs`; efeitos de tamanho definidos em `module/config.mjs`.                                                                                                                                                                                                                    |
| **Dice So Nice**        | Preset do dado `dm` (faces `m`, 2–6, cor vermelha) e do `d6` branco registrados no hook `diceSoNiceReady`.                                                                                                                                                                                                                                                        |
| **i18n**                | `pt-BR` e `en` com chaves alinhadas (coberto por teste).                                                                                                                                                                                                                                                                                                          |
| **Hot reload**          | Extensões `css`, `hbs` e `json` em `styles/marvel-multiverso.css`, `templates/` e `lang/`.                                                                                                                                                                                                                                                                        |
| **Recursos Foundry**    | Grid de 1,5 m; atributos primário/secundário de token `health`/`focus`; macros de itens via arrastar para a hotbar; fontes Roboto, Roboto Condensed e Roboto Slab incluídas em `assets/fonts/`.                                                                                                                                                                   |

---

## Tipos de documento

| Documento | Tipo         | Nome pt-BR | Template                                    |
| --------- | ------------ | ---------- | ------------------------------------------- |
| Actor     | `character`  | Personagem | `templates/actor/actor-character-sheet.hbs` |
| Actor     | `npc`        | NPC        | `templates/actor/actor-npc-sheet.hbs`       |
| Item      | `item`       | Item       | `templates/item/item-item-sheet.hbs`        |
| Item      | `weapon`     | Arma       | `templates/item/item-weapon-sheet.hbs`      |
| Item      | `trait`      | Traço      | `templates/item/item-trait-sheet.hbs`       |
| Item      | `tag`        | Tag        | `templates/item/item-tag-sheet.hbs`         |
| Item      | `origin`     | Origem     | `templates/item/item-origin-sheet.hbs`      |
| Item      | `occupation` | Ocupação   | `templates/item/item-occupation-sheet.hbs`  |
| Item      | `power`      | Poder      | `templates/item/item-power-sheet.hbs`       |

Os seis atributos são **Mel** (Corpo a Corpo), **Agl** (Agilidade), **Res** (Resiliência), **Vig** (Vigilância), **Ego** e **Log** (Lógica), cada um com valor, defesa, testes fora de combate, Vantagem/Problema e multiplicador de dano.

---

## Instalação

O repositório é privado e não há URL pública de manifesto/release. A instalação é manual, por checkout local.

1. Copie ou clone o repositório para a pasta de sistemas do seu Foundry:
    ```text
    <FoundryData>/Data/systems/marvel-multiverso-rpg/
    ```
    No ambiente de teste local, `D:\FoundryData-Test\Data\systems\marvel-multiverso-rpg` é uma junção para `D:\GIthub\marvel-multiverso-rpg`.
2. Inicie o Foundry VTT v14+ (no ambiente local: `foundry-teste.bat`, porta `30001`).
3. Instale e habilite o módulo obrigatório **Dice So Nice** (`dice-so-nice`).
4. Crie um mundo novo com o sistema **Marvel Multiverso RPG**.

---

## Como usar

- **Atores:** crie um Ator do tipo **Personagem** ou **NPC** e arraste Itens (armas, poderes, traços, tags, origens, ocupações) para a ficha.
- **Rolagens:** clique em um atributo, arma ou poder para rolar o d616. O diálogo permite ajustar a fórmula, o modificador do atributo e um bônus situacional. No card, os botões **Vantagem** e **Problema** reavaliam os dados da rolagem.
- **Dano:** no card da rolagem de ataque, clique em **Dano**. Com alvos marcados, o cálculo considera a RD de cada alvo; sem alvos, usa o multiplicador puro do ator.
- **Efeitos ativos:** gerencie efeitos nas fichas de ator e de item nas categorias **Temporários**, **Passivos** e **Inativos**.
- **Iniciativa:** use o botão de iniciativa da ficha ou o combate; a fórmula padrão é `{1d6,1dm,1d6} + @attributes.init.value`.

---

## Desenvolvimento e testes

Requer apenas Node.js (sem dependências instaladas) e Foundry VTT v14+ com `dice-so-nice` para teste real.

```bash
npm test
```

`npm test` executa `node --test tests/*.test.mjs` com 5 testes de contrato:

1. `system.json` declara id, tipo, compatibilidade v14, entrypoint em `module/`, estilos em `styles/`, `documentTypes` e `dice-so-nice`.
2. `package.json` e `system.json` têm a mesma versão (`2.2.0`).
3. `lang/pt-BR.json` e `lang/en.json` são JSON válidos com chaves alinhadas.
4. Estrutura limpa v14: sem `template.json`, `lib/`, `src/scss` ou entrypoint na raiz; `assets/` e `styles/` presentes.
5. Nenhum arquivo de código ou template usa caminhos legados ou APIs v12 removidas.

Checagens adicionais usadas no desenvolvimento:

```bash
node --check module/marvel-multiverso-rpg.mjs
git diff --check
```

- **Sem build:** edite `styles/marvel-multiverso.css` diretamente; não há Sass nem bundler.
- **Hot reload:** `styles/marvel-multiverso.css`, `templates/` e `lang/` recarregam com o mundo aberto (flag `hotReload` no manifesto).
- **Validação real:** exige abrir fichas de personagem/NPC/item, rolar iniciativa/ataque/dano, aplicar efeitos e conferir o console no Foundry v14 com `dice-so-nice`.

### Estrutura do repositório

```text
marvel-multiverso-rpg/
├── module/
│   ├── marvel-multiverso-rpg.mjs   # entrada: registro de documentos, fichas, dados, Dice So Nice e hotbar
│   ├── config.mjs                  # atributos, tamanhos, elementos, manobras de equipe e efeitos de tamanho
│   ├── data/                       # DataModels (Actor, NPC, Item e os 7 tipos de Item)
│   ├── dice/                       # MarvelDie (dM) e MarvelMultiverseRoll
│   ├── documents/                  # Actor, Item e ChatMessage customizados
│   ├── helpers/                    # efeitos ativos e helpers de template
│   └── sheets/                     # ActorSheetV2, ItemSheetV2 e base compartilhada
├── templates/
│   ├── actor/                      # fichas de Personagem e NPC + partials
│   ├── item/                       # fichas por tipo de Item + partial de efeitos
│   ├── chat/                       # diálogos de rolagem/dano e cards
│   └── dice/                       # card de rolagem
├── styles/marvel-multiverso.css    # CSS nativo (sem Sass/build)
├── lang/                           # pt-BR.json (padrão) e en.json
├── assets/                         # fontes, ícones, arte de UI e mídia do sistema
├── tests/smoke.test.mjs            # contrato Foundry v14 (node --test)
├── system.json                     # manifesto Foundry
├── package.json                    # metadados e script de teste
├── SECURITY.md                     # política de segurança
└── README.md
```

---

## Estado do desenvolvimento

| Recurso                                                      | Estado                                          |
| ------------------------------------------------------------ | ----------------------------------------------- |
| Manifesto v14 e contrato de infraestrutura                   | Funcional `npm test` 5/5                        |
| i18n pt-BR/en com chaves alinhadas                           | Funcional coberto por teste                     |
| Fichas ApplicationV2 (Personagem, NPC, 7 Itens)              | Implementado no código                          |
| Dado Marvel dM, Vantagem/Problema e Rolagem Fantástica       | Implementado no código                          |
| Ataque, dano com multiplicador/RD/Saúde-Foco e Fantástica ×2 | Implementado no código                          |
| Iniciativa `{1d6,1dm,1d6} + @attributes.init.value`          | Implementado no código                          |
| Efeitos ativos (Temporários/Passivos/Inativos)               | Implementado no código                          |
| Preset Dice So Nice (`dm` + `d6`)                            | Implementado no código                          |
| Compêndios / packs                                           | Não declarados                                  |
| Capturas de tela das fichas                                  | Pendente não há prints no repositório           |
| Validação em runtime no Foundry v14.367                      | Pendente nesta rodada apenas validação estática |
| Manifesto/release público                                    | Não publicado repositório privado               |

> Itens marcados como "Implementado no código" foram conferidos por leitura de código e `npm test`, não por execução no Foundry nesta rodada.

---

## Segurança

Consulte [`SECURITY.md`](SECURITY.md). Resumo:

- **Uso privado:** sistema mantido por SoftMissT para uso privado em mesa.
- **Sem segredos no repositório:** não commite tokens, senhas, `.env`, exports de mundo, arquivos de licença do Foundry ou dados pessoais de jogadores.
- **Código Foundry:** sem `eval`, `new Function` ou HTML não sanitizado; respeite `game.user.isGM` e `document.isOwner`; valide fórmulas manuais antes de passar para `Roll`.
- **Sem conteúdo proprietário:** não inclua textos integrais, artes ou compêndios protegidos por direitos autorais de livros oficiais da Marvel.

---

## Licença e créditos

- **Licença:** MIT.
- **Base original:** implementação MIT `mjording/marvel-multiverse` (© 2024 Rollbones Projects / Foundry Systems & Mods), reestruturada para Foundry VTT v14 e traduzida para pt-BR por **SoftMissT**.
- **Fontes:** Roboto e Roboto Slab sob Apache-2.0; Roboto Condensed sob SIL Open Font License 1.1 (textos em `assets/fonts/`).
- **Isenção:** este projeto não possui vínculo com Marvel Entertainment, LLC ou The Walt Disney Company e não inclui conteúdo proprietário dos livros oficiais.
