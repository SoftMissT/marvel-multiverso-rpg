---
title: "Constitution — efeitos-token"
type: constitution
spo: L1
status: aprovado
updated: 2026-12-31
---
# Constitution — Efeitos de token (Marvel Multiverso RPG)

> [!success] Aprovada em 2026-12-31 (Gate 1 cruzado — Cenário B confirmado: pasta isolada dentro do sistema).

1. **Alvo único:** Foundry v14+ e o sistema `marvel-multiverso-rpg`. Sem camada de compatibilidade com v12/v13.
2. **Só visual:** o código de efeitos não calcula dano, não gasta Foco, não aplica condição e não altera a rolagem.
3. **Dependências opcionais:** Sequencer, JB2A e Token Magic FX são recomendados, nunca obrigatórios para o sistema abrir. Sem eles ou sem asset, o poder é usado normalmente. No máximo um aviso por sessão ao Mestre.
4. **Sem duplicata:** cada efeito toca uma vez por uso, disparado só pelo cliente de quem usou o poder.
5. **Efeito persistente limpa sozinho:** termina quando a condição ou a concentração termina.
6. **Mapa em dados:** poder, elemento e condição apontam para efeitos numa tabela editável. Nada de um `if` por poder.
7. **Identidade estável:** casar por origem do compêndio ou flag; nome só como último recurso. Sem ID de mundo fixo no código.
8. **Sem assets de terceiros no repositório.** Usar os de módulos instalados ou arquivos que você fornecer.
9. **Testável:** a escolha do efeito é função pura, com teste fora do Foundry.
10. **Isolado:** fica em pasta própria dentro do sistema, ligado por um hook, com opção para desligar.

## Documentos Relacionados
- [[STATE-efeitos-token]]
- [[Research-efeitos-token]]
