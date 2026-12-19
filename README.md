<div align="center">
  <img src="assets/ui/mmrpg-repo.jpg" alt="Marvel Multiverso RPG — Foundry VTT v14+" width="900">

# MARVEL MULTIVERSO RPG

### Sistema para Foundry VTT v14+ em Português (Brasil)

![Foundry VTT](https://img.shields.io/badge/Foundry_VTT-v14%2B-ff6400?style=for-the-badge)
![Versão](https://img.shields.io/badge/Vers%C3%A3o-0.1.1-e11c4b?style=for-the-badge)
![Idiomas](https://img.shields.io/badge/Idiomas-pt--BR_%7C_en-53f5a1?style=for-the-badge)
![Licença](https://img.shields.io/badge/Licen%C3%A7a-CC_BY--NC--SA_4.0-gold?style=for-the-badge)

</div>

---

Sistema de mesa para **Foundry VTT 14+**, em português do Brasil. Crie heróis por ranque, role o d616 com dados 3D e acompanhe ataques, defesas, condições e manobras pelo chat.

[Instalação](#instalação) · [O que vem no sistema](#o-que-vem-no-sistema) · [Ferramentas do mestre](#ferramentas-do-mestre) · [Contribuir](CONTRIBUTING.md) · [Segurança](SECURITY.md) · [Licença](#licença) · [Versões publicadas](https://github.com/SoftMissT/marvel-multiverso-rpg/releases)

<p align="center">
  <img src="docs/screenshots/ficha-personagem.png" alt="Ficha de personagem com Saúde, Foco, Deslocamento, Atributos e controles de Karma" width="430">
  <img src="docs/screenshots/rolagem-chat.png" alt="Resultado de um teste de Agilidade com Edge, três dados d616, botões Edge e Trouble e total 15" width="240">
</p>

*Capturas do Foundry VTT 14.367 em tema escuro. O card de chat exibe os rótulos `Edge` e `Trouble`.*

## Instalação

**Requisitos:** Foundry VTT 14 ou superior e o módulo **Dice So Nice!** (`dice-so-nice`).

1. No Foundry, abra **Sistemas de Jogo**, clique em **Instalar Sistema** e cole a URL do manifesto:

   ```text
   https://github.com/SoftMissT/marvel-multiverso-rpg/releases/latest/download/system.json
   ```

2. Instale o **Dice So Nice!** pela aba **Módulos**.
3. Crie um mundo com **Marvel Multiverso RPG**. Entre como mestre e habilite o **Dice So Nice!** no mundo.
4. Crie um ator do tipo **Personagem** e clique em **Assistente** na ficha para começar a montagem por ranque.

## O que vem no sistema

| Recurso | Na mesa |
| --- | --- |
| **Fichas de personagem** | Assistente de criação por ranque (1–6 e Ranque X), cor personalizável, poderes, traços, equipamentos, Karma e descanso. |
| **d616 e dados 3D** | Dois d6 e um Dado Marvel. A face M conta como 6 e marca o resultado Fantástico. `Edge` e `Trouble` podem ser aplicados em rerrolagens pelo chat. |
| **Combate e condições** | O chat compara o ataque à defesa do alvo. O mestre pode aplicar dano à Saúde ou ao Foco com Redução de Dano e desfazer a aplicação. A ficha reúne as 16 condições oficiais e manobras em equipe. |
| **Compêndios** | Nove compêndios em PT-BR com poderes, origens, ocupações, traços, tags, armas, objetos, inimigos e macros. |
| **Idiomas** | Português do Brasil e inglês. |

<p align="center">
  <img src="docs/screenshots/assistente-criacao.png" alt="Assistente de Criação de Personagem em 4 passos com cálculo de pontos por Ranque" width="480">
</p>

<p align="center">
  <img src="docs/screenshots/condicoes-efeitos.png" alt="Aba Efeitos com grade 4x4 das 16 condições oficiais e efeitos ativos" width="600">
</p>

## Ferramentas do mestre

A **ficha tática de NPC** reúne atributos, defesas, recursos, armas, poderes e notas de combate. Use **Restaurar** para repor Saúde e Foco e **Forja Marvel**, no diretório de itens, para criar poderes, origens, ocupações, traços, tags e armas com efeitos ativos.

<p align="center">
  <img src="docs/screenshots/ficha-npc.png" alt="Ficha tática de NPC com atributos, dano, poderes e notas do mestre" width="640">
</p>

<p align="center">
  <img src="docs/screenshots/forja-marvel.png" alt="Forja Marvel para criação automatizada de poderes, armas e demais itens do sistema" width="520">
</p>

O **Painel do Mestre**, disponível pelo compêndio de macros, reúne a Tabela de Números-Alvo, Queda e Knockback, Objetos, Árvore de Poderes e Balanceador de Combates. O sistema também inclui um **Log de Erros automático** exclusivo do mestre para diagnóstico em mesa.

<p align="center">
  <img src="docs/screenshots/painel-mestre.png" alt="Painel do Mestre com cinco ferramentas de consulta e preparação de encontros" width="560">
</p>

## Desenvolvimento

O sistema usa JavaScript, Handlebars e CSS nativo. Execute a suíte automatizada com Node.js:

```bash
npm test
```

Encontrou um problema? Inclua a versão do Foundry, a versão do sistema e os passos para reproduzir. [Relatar um problema no GitHub](https://github.com/SoftMissT/marvel-multiverso-rpg/issues/new) · [Guia de Contribuição](CONTRIBUTING.md) · [Política de Segurança](SECURITY.md)

## Licença

Projeto independente mantido por **SoftMissT** e distribuído sob a licença **[CC BY-NC-SA 4.0](LICENSE)** (Creative Commons Atribuição-NãoComercial-CompartilhaIgual 4.0 Internacional):

- **Atribuição obrigatória (BY):** qualquer redistribuição ou trabalho derivado deve creditar **SoftMissT**, incluir o link para este repositório e manter os avisos de autoria e licença.
- **Uso não comercial (NC):** é proibido comercializar este sistema ou suas adaptações.
- **CompartilhaIgual (SA):** adaptações devem ser distribuídas sob a mesma licença `CC BY-NC-SA 4.0`.

## Aviso legal e propriedade intelectual

- **Marvel e Disney:** *Marvel*, *Marvel Multiverse Role-Playing Game* e todos os nomes, personagens, logotipos, termos e marcas associadas são marcas registradas e propriedade intelectual de **Marvel Characters, Inc.**, **Marvel Entertainment, LLC** e **The Walt Disney Company**. Este é um projeto não oficial feito por fãs, sem fins lucrativos, e não possui vínculo, patrocínio, aprovação ou endosso da Marvel ou da Disney. Para jogar, adquira os livros oficiais do *Marvel Multiverse Role-Playing Game*.
- **Foundry VTT:** *Foundry Virtual Tabletop* é marca registrada da **Foundry Gaming, LLC**.
- **Dice So Nice!:** módulo comunitário independente desenvolvido por seus respectivos autores, utilizado como dependência para renderização de dados 3D.
