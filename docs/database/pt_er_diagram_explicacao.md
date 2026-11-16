# Explicação do diagrama ER do JUNO (versão MVP, só filmes)

> Documento de estudo, em português. Acompanha o `er_diagram_mvp.md` (v1, 9 tabelas).
> Cobre só o MVP: os 14 pontos, os requisitos obrigatórios e a base do produto. As tabelas dos bónus estão resumidas no fim.
> Desde a v1, o JUNO acompanha **só filmes** (decisão da equipa, 2026-11-14). As tabelas de séries (`Season`, `Episode`, `WatchedEpisode`, `EpisodeRating`) saíram. A versão antiga está no histórico do git: `git show ee4bdc2:docs/database/er_diagram_mvp.md`.

---

## 1. Como ler o diagrama

### As caixas
Cada caixa é uma tabela. Cada linha dentro da caixa é uma coluna, e lê-se assim:

```
int  user_id  FK  "UK with title_id"
tipo  nome    chave  comentário
```

- **Tipos:** `int` (inteiro), `string` (texto), `date` (só a data), `datetime` (data e hora).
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
- **Atenção às rotas da API:** uma lista **não** é uma tabela com `id` próprio, é a coluna `status` do `Tracking`. As avaliações ficam em `TitleRating`. As rotas da Public API são decididas pelo Tiago (dono do módulo) e têm de bater com isto: identificam o filme pelo `tmdb_id` e a lista pelo `status`. Ver `docs/planning/product_features.md`.

---

## 3. Área do catálogo (a cópia mínima do TMDB)

**Ideia principal:** o TMDB é dono do catálogo; o JUNO é dono do utilizador. Pesquisar e explorar o catálogo inteiro faz-se **no TMDB, em direto** (`docs/tmdb/using_tmdb.md`). Na base local só guardamos os filmes com que algum utilizador interagiu (adicionou a uma lista ou avaliou). Precisamos dessas linhas porque o `Tracking` e o `TitleRating` têm FKs para elas.

### `Title`: os filmes
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | O nosso id interno |
| `tmdb_id` | UK | A "ponte" para o TMDB. Garante que o mesmo filme não entra duas vezes |
| `name` | | Título |
| `poster_path` | | Caminho da imagem no TMDB. **Nullable**: há filmes sem poster, e o frontend mostra uma imagem default |
| `release_date` | | Data de estreia. **Nullable**: filmes anunciados podem não ter data |
| `runtime_minutes` | | Duração, para as estatísticas. **Nullable**: quando não sabe, o TMDB envia `0`, e nós guardamos `null` |
| `last_synced_at` | | Última atualização a partir do TMDB. Os termos do TMDB proíbem guardar dados mais de 6 meses |

- **FKs:** nenhuma. É pai de `Tracking`, `TitleRating` e `TitleGenre`.
- **Porque não há `type`?** Só há filmes. Com séries, o mesmo `tmdb_id` podia ser um filme e uma série, e era preciso a coluna `type`.
- **Porque não há `vote_average`?** Ordenar o catálogo por nota faz-se no TMDB. A página do filme mostra a nota que vem do TMDB naquele momento.
- **Porque é que `0` vira `null`?** Se guardássemos `0`, o "tempo total visto" das estatísticas ficaria errado sem ninguém dar por isso. `null` quer dizer "não sei", e as somas ignoram-no.
- **Módulos:** Product base (páginas de filme, listas).

### `Genre`: lista de géneros
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | |
| `tmdb_id` | UK | Id do género no TMDB (ex.: 35 = Comedy) |
| `name` | | Ex.: "Comedy" |

- O TMDB tem 19 géneros de filmes.
- **Módulos:** Advanced search **(MVP)**: o género é o único filtro das listas do utilizador. Activity dashboard (bónus): "géneros mais vistos".

### `TitleGenre`: que géneros tem cada filme
| Coluna | Chave | O que é |
|---|---|---|
| `title_id` | PK, FK → `Title.id` | |
| `genre_id` | PK, FK → `Genre.id` | |

- **PK composta** pelas duas colunas. É uma tabela de ligação pura, igual à `Bandas_TiposDeMusica` do exercício do curso.
- **Setas:** `Title ||--o{ TitleGenre` e `Genre ||--o{ TitleGenre`, ambas contínuas (relação identificadora). Juntas, formam o N:M entre `Title` e `Genre`.
- Um filme pode não ter nenhum género no TMDB. Nesse caso, simplesmente não tem linhas aqui.
- **Módulo:** Advanced search **(MVP)**.

---

## 4. Área da atividade do utilizador

### `Tracking`: as 4 listas
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | |
| `user_id` | FK → `User.id` | |
| `title_id` | FK → `Title.id` | |
| `status` | | `to_be_watched`, `watching`, `watched` ou `dropped` |
| `watched_at` | | A **última** vez que o filme foi marcado como visto (nulo nos outros casos). Alimenta as estatísticas |
| `updated_at` | | |

- **UK:** (`user_id`, `title_id`). Um filme só pode estar numa lista de cada vez.
- É a tabela de ligação do N:M `User ↔ Title`, com atributos próprios (como a `Matriculas` com `Nota`, no curso).
- **Módulos:** Product base (as listas). Advanced search **(MVP)**: filtrar as minhas listas por género (`Tracking` → `Title` → `TitleGenre`). Public API **(MVP)**: ler listas, adicionar e remover. WebSockets **(MVP)**: o feed ao vivo ("a Maria viu o *Inception*").
- `TitleGenre` usa PK composta; `Tracking` usa `id` + UK composta. As duas são válidas. Usa-se `id` quando é preciso referir uma linha concreta (por exemplo, num evento do feed ou num log). As rotas não precisam dele: identificam o filme pelo `tmdb_id`, e o utilizador vem da sessão.

### `TitleRating`: avaliações
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | |
| `user_id` | FK → `User.id` | |
| `title_id` | FK → `Title.id` | O filme avaliado |
| `value` | | A nota: inteiro de **1 a 5** (estrelas, sem meias) |
| `created_at` | | |

- **UK:** (`user_id`, `title_id`). Uma avaliação por pessoa e por filme.
- **Porque não fica no `Tracking`?** A avaliação tem a sua própria data e o seu próprio evento no feed, e pode ser apagada sem tirar o filme da lista. Em tabelas separadas, cada coisa muda sem mexer na outra.
- **Módulos:** Product base. Public API **(MVP)**: "update rating". WebSockets **(MVP)**: feed.

---

## 5. Resumo por módulo (MVP)

| Módulo | Lista | Tabelas |
|---|---|---|
| Product base | Obrigatório | Title, Tracking, TitleRating |
| Next.js | MVP | nenhuma própria |
| ORM (Prisma) | MVP | **todas**: o módulo é o schema inteiro |
| Standard user management | MVP | User, Friendship |
| Advanced search | MVP | Genre, TitleGenre, Tracking (as minhas listas). O catálogo é pesquisado no TMDB |
| User interaction | MVP | Friendship, Message |
| WebSockets | MVP | nenhuma própria. Lê Message, Tracking e TitleRating; o "online" fica em memória |
| Public API | MVP | ApiKey (+ lê Tracking e TitleRating) |
| Monitoring | MVP | nenhuma: o Prometheus tem o seu próprio armazenamento |

---

## 6. E os bónus?

O JUNO não tem utilizadores reais, por isso a base pode ser recriada do zero (`prisma migrate reset`) e populada de novo pelo seed quando os bónus entrarem. Tudo pode ser acrescentado no sprint dos bónus:

| Módulo bónus | O que muda |
|---|---|
| OAuth 2.0 | Tabela nova `ExternalAccount`. `password_hash` passa a nullable |
| Notification system | Tabela nova `Notification`. O emissor de eventos fica no código do MVP |
| Activity dashboard | Nenhuma tabela nova. Lê `Tracking.watched_at`, `Title.runtime_minutes`, `Genre` e `TitleRating`. Precisa de dados de seed espalhados por várias semanas |
| Health check | Nenhuma tabela. Faz backup desta base |
| Design system | Nada |

**Regra geral:** acrescentar uma tabela nova mais tarde é barato, porque é uma migração que só acrescenta.

---

## 7. Perguntas em aberto

A lista completa está no `er_diagram_mvp.md`. Ainda por decidir:

1. **Amizade nos dois sentidos:** se o João pede a Maria e a Maria pede o João, como evitamos duas linhas com os papéis trocados?
2. **"Só amigos podem conversar":** é uma regra do backend, não da base de dados.

Já respondidas na v1: a pesquisa do catálogo corre no TMDB (pergunta 8); o `vote_average` saiu (pergunta 5); a tabela `Season` saiu (pergunta 6); os dados do TMDB são atualizados antes dos 6 meses (pergunta 7).

Decididas depois, escolhendo sempre a opção mais simples que cumpre os requisitos dos módulos:

| Pergunta | Decisão | Porquê é a mais simples |
|---|---|---|
| 3. Escala das avaliações | Inteiro de **1 a 5** (estrelas, sem meias) | Um `int` e uma validação `1 ≤ valor ≤ 5`. Meias estrelas obrigavam a `float` ou a guardar o dobro |
| 4. Rever um filme | **Não se regista.** Marcar outra vez como visto só atualiza o `watched_at` | Não precisa de tabela nova. A UK (`user_id`, `title_id`) continua a valer |
| 9. Filme removido do TMDB (404) | **Mantém-se a cópia local, sem mudar nada.** As listas continuam a mostrá-lo; a página do filme mostra "Movie not found" | Nenhuma coluna nova, nenhum caso especial no código |
| 10. Job de atualização | **Só a pedido, sem job periódico.** Atualiza-se quando alguém abre o filme e a cópia tem mais de 30 dias | O JUNO vive cerca de 6 semanas e a base é apagada depois da avaliação (termos, secção 1.D). Nenhuma cópia chega aos 6 meses. Dono: Core Backend |
