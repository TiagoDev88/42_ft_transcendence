# Explicação do diagrama ER do JUNO (versão MVP)

> Documento de estudo, em português. Acompanha o `er_diagram_mvp.md` (13 tabelas).
> Cobre só o MVP: os 14 pontos, os requisitos obrigatórios e a base do produto. As tabelas dos bónus estão resumidas no fim.

---

## 1. Como ler o diagrama

### As caixas
Cada caixa é uma tabela. Cada linha dentro da caixa é uma coluna, e lê-se assim:

```
int  user_id  FK  "UK with title_id"
tipo  nome    chave  comentário
```

- **Tipos:** `int` (inteiro), `string` (texto), `date` (só a data), `datetime` (data e hora), `float` (número decimal).
- **PK** (chave primária): identifica cada linha. Nunca se repete e nunca é nula.
- **FK** (chave estrangeira): aponta para o `id` de outra tabela.
- **UK** (única): não se pode repetir. Quando o comentário diz "UK with X", é a combinação das duas colunas que não se pode repetir.
- **"nullable"**: a coluna pode ficar vazia.

### As setinhas (notação "pé de galinha")
Exemplo: `User ||..o{ Tracking`

| Símbolo | Significa |
|---|---|
| `\|\|` (dois traços) | **exatamente um** |
| `o{` (círculo e pé de galinha) | **zero ou muitos** |

Cada ponta lê-se do lado em que está:
- Junto ao `User` está `||`: cada linha de `Tracking` pertence a **exatamente 1** utilizador.
- Junto ao `Tracking` está `o{`: cada utilizador tem **0 ou muitas** linhas de `Tracking`.

**Regra prática:** a tabela do lado do pé de galinha (`{`) é a que **guarda a FK**. Neste caso é `Tracking.user_id`.

O texto na linha (`tracks`, `has`, `sends`) é só uma descrição para leres em voz alta: "User tracks Tracking".

**Duas linhas entre as mesmas tabelas** (`User` e `Friendship`, `User` e `Message`) significam que a tabela de baixo tem **duas FKs para o User**, uma para cada papel: quem pede e quem recebe, quem envia e quem recebe.

### Linha contínua ou tracejada
- **Contínua (`--`)**: relação **identificadora**. A FK faz parte da PK da tabela filha. No JUNO só acontece em `TitleGenre`.
- **Tracejada (`..`)**: relação **não identificadora**. A tabela filha tem o seu próprio `id`, e a FK é uma coluna normal. São todas as outras.

---

## 2. Área de utilizadores

### `User`: as contas
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | Número artificial (chave substituta) |
| `username` | UK | Nome público, único |
| `email` | UK | Login, único |
| `password_hash` | | Hash da senha, nunca a senha em si. Obrigatório no MVP |
| `avatar_path` | | Caminho do ficheiro da imagem. Nulo = mostra o avatar default |
| `created_at` | | Data de registo |

- **FKs:** nenhuma. É a tabela "pai" de quase tudo, e por isso quase todas as setas saem dela.
- **Módulos:** Standard user management **(MVP)**, mais o requisito obrigatório de login com email e senha. Todos os outros módulos a usam.

### `Friendship`: pedidos e amizades
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | |
| `requester_id` | FK → `User.id` | Quem enviou o pedido |
| `addressee_id` | FK → `User.id` | Quem recebeu |
| `status` | | `pending`, `accepted` ou `declined` |
| `created_at` | | |

- **UK:** (`requester_id`, `addressee_id`). É a tabela de ligação de um relacionamento N:M do `User` consigo próprio (unário/recursivo).
- **Setas:** `User ||..o{ Friendship` duas vezes ("requests" e "receives"), uma por cada FK.
- **Módulos:** User interaction **(MVP)**, no sistema de amizade. Standard user management **(MVP)** também pede "add friends and see online status".
- O estado "online" **não** fica na base de dados. É estado ao vivo, gerido pelos WebSockets.

### `Message`: o chat 1:1
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | |
| `sender_id` | FK → `User.id` | Quem enviou |
| `receiver_id` | FK → `User.id` | Quem recebe |
| `content` | | Texto |
| `created_at` | | Para ordenar a conversa |

- Não há UK, porque podem existir mil mensagens entre as mesmas duas pessoas.
- **Módulos:** User interaction **(MVP)**, no chat. A entrega instantânea é feita pelo WebSockets **(MVP)**.
- A regra "só amigos podem conversar" fica no backend.

### `ApiKey`: chaves da API pública
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | |
| `user_id` | FK → `User.id` | Dono da chave |
| `key_hash` | UK | Hash da chave, nunca a chave em si |
| `created_at` | | |
| `revoked_at` | | Nulo = ativa; preenchida = revogada |

- **Módulo:** Public API **(MVP)**.
- O rate limiting (limite de pedidos) **não** fica aqui. Fica num contador em memória. É uma decisão em aberto.
- **Atenção às rotas da API:** uma lista **não** é uma tabela com `id` próprio, é a coluna `status` do `Tracking`. As avaliações ficam em `TitleRating` e `EpisodeRating`. As rotas sugeridas em `docs/product_features.md` (`/api/lists/{id}`, `/api/items/{id}/rating`) partem de outro modelo e têm de ser acertadas entre o dono da Public API e a dona do schema.

---

## 3. Área do catálogo (a cópia mínima do TMDB)

### `Title`: filmes e séries
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | O nosso id interno |
| `tmdb_id` | UK | A "ponte" para o TMDB. Garante que o mesmo filme não entra duas vezes |
| `type` | | `movie` ou `series` |
| `name` | | Título |
| `poster_path` | | Caminho da imagem no TMDB |
| `release_date` | | Data de estreia (filtro por ano) |
| `runtime_minutes` | | Duração, só para filmes |
| `vote_average` | | Nota do TMDB (pergunta aberta) |
| `last_synced_at` | | Última atualização a partir do TMDB |

- **FKs:** nenhuma. É pai de `Season`, `Tracking`, `TitleRating` e `TitleGenre`.
- **Módulos:** Product base (páginas de título, listas). Advanced search **(MVP)**: filtros por tipo, ano e nota, e ordenação.

### `Genre`: lista de géneros
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | |
| `tmdb_id` | UK | Id do género no TMDB |
| `name` | | Ex.: "Comédia" |

- **Módulo:** Advanced search **(MVP)**: filtro por género.

### `TitleGenre`: que géneros tem cada título
| Coluna | Chave | O que é |
|---|---|---|
| `title_id` | PK, FK → `Title.id` | |
| `genre_id` | PK, FK → `Genre.id` | |

- **PK composta** pelas duas colunas. É uma tabela de ligação pura, igual à `Bandas_TiposDeMusica` do exercício do curso.
- **Setas:** `Title ||--o{ TitleGenre` e `Genre ||--o{ TitleGenre`, ambas contínuas (relação identificadora). Juntas, formam o N:M entre `Title` e `Genre`.
- **Módulo:** Advanced search **(MVP)**.

### `Season`: temporadas
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | |
| `title_id` | FK → `Title.id` | A série |
| `season_number` | | 1, 2, 3… |
| `air_date` | | |

- **UK:** (`title_id`, `season_number`). Não pode haver duas "temporada 1" na mesma série.
- **Módulo:** Product base. Atenção: a base de dados não impede que uma `Season` aponte para um **filme**. Essa regra fica no backend.

### `Episode`: episódios
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | |
| `season_id` | FK → `Season.id` | |
| `tmdb_id` | UK | |
| `episode_number` | | |
| `name` | | |
| `air_date` | | |
| `runtime_minutes` | | Duração |

- **UK:** (`season_id`, `episode_number`).
- **Seta:** `Title → Season → Episode` é uma cadeia de 1:N. O `Episode` não tem `title_id`, porque já chega à série através da `Season` (3FN: evita a dependência transitiva).
- **Módulo:** Product base.

---

## 4. Área da atividade do utilizador

### `Tracking`: as 4 listas
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | |
| `user_id` | FK → `User.id` | |
| `title_id` | FK → `Title.id` | |
| `status` | | `to_be_watched`, `watching`, `watched` ou `dropped` |
| `watched_at` | | Quando um **filme** foi marcado como visto (nulo nos outros casos) |
| `updated_at` | | |

- **UK:** (`user_id`, `title_id`). Um título só pode estar numa lista de cada vez.
- É a tabela de ligação do N:M `User ↔ Title`, com atributos próprios (como a `Matriculas` com `Nota`, no curso).
- **Módulos:** Product base (as listas). Advanced search **(MVP)**: pesquisar nas minhas listas. Public API **(MVP)**: ler listas, adicionar e remover.
- `TitleGenre` usa PK composta; `Tracking` usa `id` + UK composta. As duas são válidas. Usa-se `id` quando outras tabelas ou a API precisam de referir a linha (ex.: `/api/items/{id}`).

### `WatchedEpisode`: episódios vistos
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | |
| `user_id` | FK → `User.id` | |
| `episode_id` | FK → `Episode.id` | |
| `watched_at` | | Quando foi visto |

- **UK:** (`user_id`, `episode_id`). Impede re-watch (pergunta aberta).
- **Módulos:** Product base (progresso "12 de 24"). WebSockets **(MVP)**: o feed ao vivo ("a Maria viu o ep. 3"), ordenado pelo `watched_at`.

### `TitleRating` e `EpisodeRating`: avaliações
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | |
| `user_id` | FK → `User.id` | |
| `title_id` / `episode_id` | FK | O que foi avaliado |
| `value` | | A nota (escala por decidir) |
| `created_at` | | |

- **UK:** (`user_id`, `title_id`) e (`user_id`, `episode_id`). Uma avaliação por pessoa e por coisa avaliada.
- **Módulos:** Product base. Public API **(MVP)**: "update rating". WebSockets **(MVP)**: feed.

---

## 5. Resumo por módulo (MVP)

| Módulo | Lista | Tabelas |
|---|---|---|
| Product base | Obrigatório | Title, Season, Episode, Tracking, WatchedEpisode, TitleRating, EpisodeRating |
| Next.js | MVP | nenhuma própria |
| ORM (Prisma) | MVP | **todas**: o módulo é o schema inteiro |
| Standard user management | MVP | User, Friendship |
| Advanced search | MVP | Title, Genre, TitleGenre (+ Tracking) |
| User interaction | MVP | Friendship, Message |
| WebSockets | MVP | nenhuma própria. Lê Message, WatchedEpisode e ratings; o "online" fica em memória |
| Public API | MVP | ApiKey (+ lê Tracking e ratings) |
| Monitoring | MVP | nenhuma: o Prometheus tem o seu próprio armazenamento |

---

## 6. E os bónus?

O JUNO não tem utilizadores reais, por isso a base pode ser recriada do zero (`prisma migrate reset`) e populada de novo pelo seed quando os bónus entrarem. Tudo pode ser acrescentado no sprint dos bónus:

| Módulo bónus | O que muda |
|---|---|
| OAuth 2.0 | Tabela nova `ExternalAccount`. `password_hash` passa a nullable |
| Notification system | Tabela nova `Notification`. O emissor de eventos fica no código do MVP |
| Activity dashboard | Nenhuma tabela nova. Precisa de dados de seed espalhados por várias semanas |
| Health check | Nenhuma tabela. Faz backup desta base |
| Design system | Nada |

**Regra geral:** acrescentar uma tabela nova mais tarde é barato, porque é uma migração que só acrescenta.

---

## 7. Perguntas em aberto

A lista completa está no `er_diagram_mvp.md`. A mais recente:

- **De onde vem a pesquisa do catálogo? (pergunta 8)** A cópia local só tem os títulos com que algum utilizador já interagiu. Por isso, filtrar o catálogo inteiro por género, ano e nota não funciona só com a base local. Opções: fazer a pesquisa do catálogo no TMDB (endpoints de search e discover) e usar a base local só para as listas do utilizador, ou importar um catálogo local maior. Liga-se à pergunta 5 (`vote_average`) e à decisão do Sprint 0 "catálogo local ou chamadas ao TMDB em direto".
