<div align="center">
  <img src="assets/ui/mmrpg-repo.jpg" alt="Marvel Multiverso RPG — Foundry VTT v14+" width="900">

# MARVEL MULTIVERSO RPG

### Sistema para Foundry VTT v14+ em Português (Brasil)

![Foundry VTT](https://img.shields.io/badge/Foundry_VTT-v14%2B-ff6400?style=for-the-badge)
![Versão](https://img.shields.io/badge/Vers%C3%A3o-0.1.0-e11c4b?style=for-the-badge)
![Idiomas](https://img.shields.io/badge/Idiomas-pt--BR_%7C_en-53f5a1?style=for-the-badge)
![Licença](https://img.shields.io/badge/Licen%C3%A7a-MIT-gold?style=for-the-badge)

</div>

---

## Sobre

**Marvel Multiverso RPG** é um sistema em Português (Brasil) para **Foundry VTT v14+**, mantido por **SoftMissT**. Construído sobre a arquitetura moderna do Foundry (`ApplicationV2`, `ActorSheetV2`, `ItemSheetV2`, `DialogV2`, `TypeDataModel` e CSS nativo), sem etapa de build e com suporte nativo a dados 3D via **Dice So Nice!**.

---

## Instalação

1. No Foundry VTT v14+, abra **Sistemas de Jogo** → **Instalar Sistema**.
2. Cole a URL abaixo em **URL do Manifesto**:
   ```text
   https://github.com/SoftMissT/marvel-multiverso-rpg/releases/latest/download/system.json
   ```
3. Instale e habilite o módulo obrigatório **Dice So Nice!** (`dice-so-nice`).
4. Crie um novo mundo selecionando **Marvel Multiverso RPG**.

---

## Recursos

- **Fichas completas:** Personagem (Atributos, Biografia, Equipamentos & Armas), NPC compacto e 7 tipos de Itens (`Item`, `Arma`, `Traço`, `Tag`, `Origem`, `Ocupação` e `Poder`).
- **Sistema d616 & Dado Marvel (`dM`):** face **M** (1) vale **6** e dispara **Rolagem Fantástica**, com suporte a **Vantagem** e **Problema** na rolagem e retroativamente no chat.
- **Combate & Dano:** cálculo automático de multiplicador, Redução de Dano (RD), Saúde/Foco, dano dobrado em Rolagem Fantástica e iniciativa `{1d6,1dm,1d6} + @attributes.init.value`.
- **Efeitos Ativos:** categorias Temporários, Passivos e Inativos em atores e itens, incluindo modificadores automáticos de Tamanho.
- **Dados 3D (`Dice So Nice!`):** preset exclusivo com `d6` marmorizado branco e dado Marvel (`dm`) vermelho com logo na face Fantástica.
- **Idiomas:** Português (Brasil) padrão e Inglês.

---

## Desenvolvimento

Requer apenas Node.js para executar os testes de contrato do manifesto e i18n:

```bash
npm test
```

---

## Licença

Distribuído sob a licença **MIT** — consulte [`LICENSE`](LICENSE) para detalhes e créditos.

> Projeto independente de fãs, sem vínculo com Marvel Entertainment, LLC ou The Walt Disney Company, e sem conteúdo proprietário dos livros oficiais.
