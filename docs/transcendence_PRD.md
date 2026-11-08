# 🎬 Transcendence: gestor de filmes e series

## 1. Visão do Produto (Product Vision)
Uma plataforma web completa de gestão de catálogo pessoal de entretenimento (filmes e séries) e rede social para fãs de cultura pop. O sistema permite aos utilizadores pesquisar obras, gerir 4 listas de estado (*watching, to be watched, watched, dropped*), avaliar episódios e interagir num ecossistema social em tempo real.

## 2. Arquitetura e Tech Stack
* **Frontend & Core Backend:** Next.js (React) + TypeScript.
* **Microserviço Real-Time:** Node.js + Express + Socket.io (Isolado).
* **Base de Dados:** PostgreSQL (via Supabase).
* **ORM:** Prisma.
* **Infraestrutura / DevOps:** Docker & docker-compose.
* **Monitorização:** Prometheus + Grafana.

## 3. Organização da Equipa (Roles & Personas)
Para cumprir as diretrizes da 42 e maximizar o tempo de desenvolvimento isolado, a equipa organiza-se pelas seguintes responsabilidades técnicas:

1. **Persona 1: UI/UX & Frontend Core (Product Owner)**
   * *Foco:* Design System, Acessibilidade, Interface de Listas e Ratings.
   * *Papel PO:* Garante a visão do produto, refina o backlog funcional e valida a UX.
2. **Persona 2: Dados & Core Backend (Tech Lead / Architect)**
   * *Foco:* ORM (Prisma), CRUD Base, API TMDB, API Pública, Pesquisa.
   * *Papel Tech Lead:* Define a viabilidade técnica e revê código crítico.
3. **Persona 3: Segurança & IAM (Developer)**
   * *Foco:* OAuth 2.0, 2FA, Sessões, Permissões (Roles).
4. **Persona 4: Eventos Síncronos & Motor Social (Developer)**
   * *Foco:* Microserviço Socket.io isolado, WebSockets, Notificações e Feed.
5. **Persona 5: DevOps, Infraestrutura & Analytics (Project Manager / Scrum Master)**
   * *Foco:* `docker-compose`, Prometheus, Grafana, Analytics, Health Checks.
   * *Papel PM:* Gere o Kanban, orquestra as Sprints e lidera o *Cross-Testing*.

## 4. Escopo do Projeto (Os 24 Pontos 42)

**🏆 O MVP (15 Pontos - Foco Absoluto nas Sprints 2, 3 e 4):**
* [ ] (Major - 2 pts) Framework for backend/frontend (Next.js)
* [ ] (Major - 2 pts) Standard user management and authentication
* [ ] (Major - 2 pts) Real-time features using WebSockets
* [ ] (Major - 2 pts) User interaction (Feed/Followers)
* [ ] (Major - 2 pts) Public API with API Key, rate limiting (5 endpoints)
* [ ] (Major - 2 pts) Monitoring system (Prometheus/Grafana)
* [ ] (Minor - 1 pt) ORM for the database (Prisma)
* [ ] (Minor - 1 pt) Complete notification system
* [ ] (Minor - 1 pt) Advanced search functionality (Filters, sorting, pagination)

**🛡️ Módulos Adicionais / Buffer (9 Pontos - Sprint 5):**
* [ ] (Major - 2 pts) Advanced permissions system (Roles / Admin)
* [ ] (Minor - 1 pt) Custom-made design system
* [ ] (Minor - 1 pt) Support for additional browsers
* [ ] (Minor - 1 pt) Support for multiple languages (i18n)
* [ ] (Minor - 1 pt) OAuth 2.0 (42/Google)
* [ ] (Minor - 1 pt) Complete 2FA system
* [ ] (Minor - 1 pt) Health check and status page (com backups)
* [ ] (Minor - 1 pt) User activity analytics dashboard

## 5. Gestão Ágil e Esteira de Desenvolvimento
Utilizaremos o método **Just-In-Time** com um Kanban focado em revisão por pares (*Cross-Testing*). O fluxo de trabalho (colunas no GitHub Projects) será:

1. **Functional Refinement:** O que precisa de ser feito (Ex: "Fazer login").
2. **Technical Refinement:** O responsável da área investiga a viabilidade técnica e define a abordagem (POCs e desenho de arquitetura).
## 5. As Regras de Ouro da Equipa 🏆
1. **No Ghosting:** Se começas a trabalhar numa tarefa, move o cartão para *In Progress* e coloca-te como *Assignee*. Se a equipa não sabe no que estás a trabalhar, vai haver código duplicado.
2. **O Teste Cruzado (Cross-Testing):** Para garantir qualidade para a avaliação da 42, é obrigatório que a Pessoa A programe e a Pessoa B teste. Nunca movas o teu próprio cartão para *Done*.
3. **Pequenos PRs (Pull Requests):** Não faças uma tarefa que leva 2 semanas a rever. Mantém as Issues pequenas, focadas e fáceis de testar.
3. **In Progress:** Codificação pura.
4. **In Testing (Cross-Testing):** *Regra de Ouro: Ninguém testa o próprio código.* O desenvolvedor termina a tarefa, escreve a bateria de testes na Issue e reatribui a um colega. O colega valida e move para Acceptance/Done.
5. **Done:** Funcionalidade validada e fundida (merged) na `main`.

## 6. Calendário de Sprints (Estratégia MVP First)
* **Sprint 0 (9 Nov - 15 Nov) | Discovery e Arquitetura:** Foco no Backlog, POCs, Docker inicial e arquitetura do banco. Código visual não é prioridade.
* **Sprint 1 (16 Nov - 22 Nov) | MVP Parte 1 (Fundação e Auth):** O foco é estritamente levantar a aplicação e colocar utilizadores lá dentro (Next.js, ORM, Login Standard).
* **Sprint 2 (23 Nov - 29 Nov) | MVP Parte 2 (CRUD e Motor Social):** A semana de integração. Utilizadores já se seguem, criam listas de filmes e os WebSockets disparam as notificações.
* **Sprint 3 (30 Nov - 6 Dez) | MVP Parte 3 (Pesquisa, API e DevOps):** A reta final do MVP. Foco na Pesquisa Avançada, API Pública (5 endpoints) e Monitorização (Prometheus/Grafana). *Nota: Ausência programada de 1 elemento (2 a 5 de Dez). A meta de 15 pontos do MVP tem de ser atingida aqui.*
* **Sprint 4 (7 Dez - 13 Dez) | Módulos Extra (Buffer) e Polimento:** Semana de injetar os módulos "bónus": Segurança pesada (2FA, OAuth, Roles de Admin), Analytics Dashboard, idiomas e aplicação do Design System visual.
* **Sprint 5 (14 Dez - 20 Dez) | 🛑 CODE FREEZE e Cross-Testing:** Proibido código novo. Foco total em destruição de containers, validação de segurança e ensaios de avaliação.