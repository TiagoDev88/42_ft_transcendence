# 🔄 Guia de Gestão Ágil e Kanban (ft_transcendence)

Este documento serve como manual de sobrevivência para a nossa organização no GitHub Projects.
## 1. O Básico: O que é o Kanban?
O Kanban é um sistema visual de gestão de trabalho. Em vez de uma lista infinita de tarefas, usamos um **Quadro (Board)** com colunas. Cada tarefa (Issue) é um "cartão" que viaja da esquerda (Functional Refinement) para a direita (Done). O objetivo é garantir que o trabalho flui sem gargalos.

Trabalhamos em **Sprints**: ciclos de 1 semana (de Sprint 0 a Sprint 5). Cada Sprint tem um objetivo claro e as tarefas são planeadas com antecedência.

## 2. Os Épicos (Epics)
Para não misturarmos tarefas de login com tarefas de bases de dados, dividimos o projeto em 5 grandes "temas", chamados de **Epics**:
1. **Foundation & Core Backend:** Base de dados, arquitetura e CRUD das listas.
2. **Identity & Security (IAM):** Login, OAuth, 2FA e Permissões.
3. **Real-Time Social Hub & UI/UX:** WebSockets, Notificações, Feed e Design.
4. **Infrastructure, DevOps & APIs:** Docker, Monitorização e API Pública.
5. **Analytics & Accessibility:** Dashboards, Idiomas e compatibilidade.

Quando criares uma Issue, deves **sempre** associá-la a um Epic no quadro.

## 3. O Fluxo de Trabalho (O Ciclo de Vida de uma Tarefa)
Esta é a nossa esteira de desenvolvimento. O cartão só pode avançar para a coluna seguinte quando cumprir as regras.

*   **1. Functional Refinement:** "O que vamos fazer?" A tarefa está na fase de ideia. Aqui escrevemos as regras de negócio e o que o utilizador deve ver/fazer.
*   **2. Technical Refinement:** "Como vamos fazer?" O Tech Lead ou o Developer responsável define a arquitetura técnica (rotas da API, tabelas a usar, etc.) antes de escrever código.
*   **3. Ready:** A tarefa está perfeitamente detalhada, tem uma estimativa de horas e está pronta para ser programada por alguém. *(Isto é o que vive no nosso Backlog).*
*   **4. In Progress:** O código está a ser escrito ativamente.
*   **5. Blocked:** Usa esta coluna se não conseguires avançar (ex: erro no Docker, ou precisas que a API do colega esteja pronta). Avisa a equipa no chat!
*   **6. In Testing:** O código está pronto. Quando chegares aqui, atribui (*assign*) o cartão a um colega para ele rever e testar. **Ninguém testa o próprio código.** 
*   **7. In Acceptance:** O colega testou e validou. Aguarda apenas que o Pull Request seja aceite (*merged*) na branch `main`.
*   **8. Done:** Código integrado, funcional e entregue. Missão cumprida.

## 4. Como Usar o Quadro (As Views)
Para evitar que vejas 50 cartões ao mesmo tempo, o nosso GitHub Project tem 4 vistas diferentes no topo:
*   **Backlog:** Uma lista (tabela) do que vamos fazer no futuro. Usa para planear.
*   **Sprint Atual:** O quadro com as tarefas desta semana. **É aqui que vais passar 90% do teu tempo.**
*   **Epics:** Uma visão global do projeto para ver o progresso por área.
*   **My Items:** Mostra APENAS os cartões que estão atribuídos a ti. Ideal para quando abres o GitHub e só queres focar-te no teu trabalho.
