# 🗓️ Matriz de Sprints por Persona (Transcendence)

Este documento detalha o foco técnico de cada membro da equipa ao longo das 6 semanas. Como a equipa trabalha em regime pós-laboral, o objetivo é garantir **trabalho paralelo e não-bloqueante**.

---

## 🏃 Sprint 0: Discovery & Arquitetura (9 Nov – 15 Nov)
**Objetivo:** Eliminar incógnitas técnicas, preparar o terreno e validar arquitetura.

* **Persona 1 (UI/UX):** Pesquisar bibliotecas de componentes UI (ex: Tailwind, Radix), definir paleta de cores/fontes (Design System) e desenhar *wireframes* básicos.
* **Persona 2 (Core Backend):** Desenhar o Diagrama de Entidade-Relacionamento (DER) final. Inicializar Next.js e Prisma localmente. Estruturar o consumo da API do TMDB.
* **Persona 3 (Segurança):** Investigar implementação de sessões no Next.js (ex: NextAuth).
* **Persona 4 (Eventos):** Criar uma POC (Prova de Conceito): Levantar um servidor Express com Socket.io isolado e fazer conectar com uma página HTML.
* **Persona 5 (DevOps):** Configurar o Kanban no GitHub e montar o `docker-compose.yml` inicial (Next.js + Postgres) para a equipa clonar e rodar.

---

## 🏃 Sprint 1: MVP Parte 1 - Fundação e Auth (16 Nov – 22 Nov)
**Objetivo:** O site precisa abrir e permitir login básico. Base de dados estruturada.

* **Persona 1 (UI/UX):** Construir *Layouts* estruturais (Navbar, Sidebar) e componentes básicos do formulário de login e registo.
* **Persona 2 (Core Backend):** Executar *migrations* do Prisma. Configurar a ligação robusta ao banco e iniciar a arquitetura interna de rotas.
* **Persona 3 (Segurança):** Implementar registo e *login* standard (email/senha) e proteger rotas básicas com *Middlewares*.
* **Persona 4 (Eventos):** Modelar no banco a estrutura para o Feed Social (Seguidores e Eventos) preparando o terreno.
* **Persona 5 (DevOps):** Garantir que o volume do PostgreSQL persiste no Docker e que todos os membros conseguem levantar a base limpa.

---

## 🏃 Sprint 2: MVP Parte 2 - CRUD e Motor Social (23 Nov – 29 Nov)
**Objetivo:** Gestão de listas a funcionar e utilizadores a interagirem em tempo real.

* **Persona 1 (UI/UX):** Desenvolver interface do Feed Social, ecrã de perfil de amigos, páginas em branco das listas e *dropdown* de notificações.
* **Persona 2 (Core Backend):** Criar rotas API de CRUD das listas (Adicionar, remover séries). Fazer o script de *seed* do TMDB.
* **Persona 3 (Segurança):** Blindagem básica contra abusos na criação de listas ou spam de utilizadores.
* **Persona 4 (Eventos):** *Foco Crítico:* Ligar o Express ao Next.js via WebSocket. Emitir eventos sociais (ex: novo rating atualiza feed dos amigos ao vivo).
* **Persona 5 (DevOps):** Preparar ambiente Docker para comunicação contínua e sem quebras entre os containers Next.js e Node.js (WebSockets).

---

## 🏃 Sprint 3: MVP Parte 3 - Pesquisa, API e DevOps (30 Nov – 6 Dez)
**Objetivo:** Atingir os 15 pontos. Módulos finais de MVP.

* **Persona 1 (UI/UX):** Refinar navegação e fluxos básicos (garantir que nada quebra antes de injetar o design final na próxima Sprint).
* **Persona 2 (Core Backend):** Implementar Pesquisa Avançada (paginação e filtros no catálogo) e os 5 endpoints da API Pública externa.
* **Persona 3 (Segurança):** Apoiar a API Pública (validando API Keys) e preparar o terreno das permissões de admin.
* **Persona 4 (Eventos):** Refinar WebSockets (reconectar automaticamente em caso de queda de internet do cliente).
* **Persona 5 (DevOps):** Levantar o Prometheus no Docker, exportar métricas do sistema e configurar os painéis base no Grafana.

---

## 🏃 Sprint 4: Módulos Extra (Buffer) e Polimento (7 Dez – 13 Dez)
**Objetivo:** Interface bonita, máxima segurança e Analytics.

* **Persona 1 (UI/UX):** Aplicar o *Design System* real. Injetar CSS, i18n (3 idiomas) e garantir compatibilidade cross-browser.
* **Persona 2 (Core Backend):** Otimizar sistema de pesquisa e finalizar documentação da API externa.
* **Persona 3 (Segurança):** Implementar OAuth (42/Google), 2FA completo e Sistema de Permissões Avançadas (Tabelas de Roles para Admin/Moderadores).
* **Persona 4 (Eventos):** Integrar e fornecer dados de interações para o Analytics.
* **Persona 5 (DevOps):** Desenvolver Dashboard interno de "Analytics e Insights" do utilizador e agendar *Health Checks* e backups.

---

## 🛑 Sprint 5: Code Freeze e Cross-Testing (14 Dez – 20 Dez)
**Objetivo:** Destruição e Validação antes da Avaliação. Proibido código novo.

* **Todas as Personas:** 
  * *Cross-Testing:* Membros validam exaustivamente os módulos desenvolvidos pelos colegas (ex: Persona 2 tenta hackear os formulários da Persona 3).
  * *Docker Test:* Destruir o ambiente completamente (`docker system prune -a`) e garantir que a aplicação sobe perfeitamente do zero.
  * Ensaiar os guiões e os domínios técnicos da arquitetura para a defesa presencial na 42.