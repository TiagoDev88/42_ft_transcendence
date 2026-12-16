# Explicação do diagrama ER do JUNO (MVP)

> Documento de estudo, em português. Acompanha o `er_diagram_mvp.md` (12 tabelas).
> Cobre só o MVP: os 14 pontos, os requisitos obrigatórios e a base do produto. As tabelas dos bónus estão resumidas no fim.
> O JUNO segue **só filmes**. O desenho junta as decisões da equipa: a PoC do TMDB (#33), o login com **Better Auth** (#34), as **API keys** (#35) e os nomes em **camelCase**. As razões estão na secção 9.

---

## 1. Como ler o diagrama

### As caixas
Cada caixa é uma tabela. Cada linha dentro da caixa é uma coluna, e lê-se assim:

```
string  userId  FK  "UK with titleId"
tipo    nome    chave  comentário
```

- **Tipos:** `int` (inteiro), `string` (texto), `uuid` (identificador único universal, ver abaixo), `boolean` (verdadeiro/falso), `date` (só a data), `datetime` (data e hora).
- **PK** (chave primária): identifica cada linha. Nunca se repete e nunca é nula.
- **FK** (chave estrangeira): aponta para o `id` de outra tabela. **Tem sempre o mesmo tipo** que o `id` para onde aponta.
- **UK** (única): não se pode repetir. Quando o comentário diz "UK with X", é a combinação das duas colunas que não se pode repetir.
- **"nullable"**: a coluna pode ficar vazia.
- **Nomes em camelCase** (`userId`, `createdAt`): é a convenção do Prisma e do Better Auth. Assim, o diagrama usa os mesmos nomes que o código. Os **valores** guardados não mudam (`to_be_watched`, `pending`).

### As setinhas (notação "pé de galinha")
Exemplo: `User ||..o{ Tracking`

| Símbolo | Significa |
|---|---|
| `\|\|` (dois traços) | **exatamente um** |
| `o{` (círculo e pé de galinha) | **zero ou muitos** |

Cada ponta lê-se do lado em que está:
- Junto ao `User` está `||`: cada linha de `Tracking` pertence a **exatamente 1** utilizador.
- Junto ao `Tracking` está `o{`: cada utilizador tem **0 ou muitas** linhas de `Tracking`.

**Regra prática:** a tabela do lado do pé de galinha (`{`) é a que **guarda a FK**. Neste caso é `Tracking.userId`.

O texto na linha (`tracks`, `has`, `sends`) é só uma descrição para leres em voz alta: "User tracks Tracking".

**Duas linhas entre as mesmas tabelas** (`User` e `Friendship`, `User` e `Message`) significam que a tabela de baixo tem **duas FKs para o User**, uma para cada papel: quem pede e quem recebe, quem envia e quem recebe.

### Linha contínua ou tracejada
- **Contínua (`--`)**: relação **identificadora**. A FK faz parte da PK da tabela filha. No JUNO só acontece em `TitleGenre`.
- **Tracejada (`..`)**: relação **não identificadora**. A tabela filha tem o seu próprio `id`, e a FK é uma coluna normal. São todas as outras.

### Os `id`: UUID ou número?
| Tabelas | Tipo do `id` | Exemplo |
|---|---|---|
| Do Better Auth: `User`, `Session`, `Account`, `Verification` | `uuid` do PostgreSQL, gerado pela base de dados | `"3f2a9c1e-7b4d-..."` |
| Nossas: `Friendship`, `Message`, `ApiKey`, `Title`, `Genre`, `Tracking`, `TitleRating` | Número (1, 2, 3…) | `7` |
| Todas as FKs para o `User` (`userId`, `requesterId`, `addresseeId`, `senderId`, `receiverId`) | `uuid`, para bater com `User.id` | |

Uma tabela pode misturar os dois: no `Tracking`, o `userId` é `uuid` (aponta para o `User`) e o `titleId` é número (aponta para o `Title`).

**`uuid` não é texto livre.** É um tipo próprio do PostgreSQL que só aceita UUIDs: é o que a ferramenta do Better Auth gera com a opção `generateId: "uuid"` (#136). No TypeScript continua a ser uma `string`. Por isso, uma rota que recebe um id de utilizador de fora valida-o com `z.uuid()` antes da query: um valor como `"abc"` daria um erro da base de dados (500) em vez de um 404.

**Porque não obrigamos o Better Auth a usar números?** Existe uma opção para isso, mas o código do Better Auth continua a tratar o `id` como texto. Teríamos `"1"` no código e `1` na base de dados, com conversões espalhadas pelo projeto. Aceitar o que a biblioteca faz é mais simples e evita bugs. Vantagem extra: um UUID não deixa adivinhar outros perfis (`/users/43`) nem quantos utilizadores existem.

---

## 2. Login e contas (tabelas do Better Auth 🔐)

O **Better Auth** é a biblioteca de login escolhida pelo Tiago (#34). Trata do registo, do login, do logout e das sessões. **Traz as suas próprias tabelas**, que o comando `npx auth generate` escreve no nosso `schema.prisma`. A biblioteca decide as colunas; nós só acrescentamos campos ao `User`.

Não há duas tabelas de utilizadores: o `User` **é** a tabela do Better Auth, com o nosso `username` acrescentado.

### `User`: as contas e o perfil
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | `uuid`, gerado pela base de dados (`gen_random_uuid()`) |
| `name` | | Nome a mostrar (ex.: "Maria Silva"). Obrigatório no Better Auth |
| `email` | UK | Login, único |
| `emailVerified` | | Se o email foi confirmado. Fica sempre `false`: o JUNO não verifica emails |
| `image` | | Caminho do avatar enviado. **Nullable**: nulo = mostra o avatar default |
| `username` | UK | Nome público e único (ex.: "maria_s"). Vem do plugin `username` do Better Auth. **Nullable** na base de dados (quem entrar por Google ou 42 começa sem username); o formulário de registo torna-o obrigatório |
| `bio` | | **Nosso**, não do Better Auth (#154). Texto curto do perfil, **nullable**. O limite de 160 caracteres está no Zod |
| `createdAt` | | Data de registo |
| `updatedAt` | | Última alteração |

- **Onde está a password?** **Não** está aqui. Fica no `Account` (ver abaixo).
- **FKs:** nenhuma. É a tabela "pai" de quase tudo, e por isso quase todas as setas saem dela.
- **Módulos:** Standard user management **(MVP)** e o requisito obrigatório de login com email e password. Todos os outros módulos a usam.

### `Session`: quem tem sessão iniciada
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | |
| `userId` | FK → `User.id` | De quem é a sessão |
| `token` | UK | O valor que vai no cookie do browser |
| `expiresAt` | | Quando expira (7 dias, renovados a cada dia de uso) |
| `ipAddress`, `userAgent` | | Nullable. De onde e com que browser |
| `createdAt`, `updatedAt` | | |

- Uma linha por browser com sessão iniciada. O **logout apaga a linha**, e a sessão acaba logo.
- **Módulos:** login e logout (obrigatório). WebSockets **(MVP)**: quando um browser liga ao Socket.io, o serviço do Edgar confirma o cookie nesta tabela para saber quem é.

### `Account`: como cada utilizador faz login
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | |
| `userId` | FK → `User.id` | |
| `providerId` | | A forma de login: `credential` (email e password), mais tarde `google` ou `42` |
| `accountId` | | O id do utilizador nesse fornecedor |
| `password` | | **Hash** da password (nunca a password). Só nas linhas `credential`; nulo nas outras |
| `accessToken`, `refreshToken`, `idToken`, `scope`, `…ExpiresAt` | | Nullable. Só servem ao OAuth (bónus) |
| `createdAt`, `updatedAt` | | |

- **Porque é que a password não está no `User`?** Porque um utilizador pode ter várias formas de login: password e, mais tarde, Google. Cada forma é uma linha no `Account`. É por isso que o **bónus OAuth já não precisa de mudar o schema**.
- **Módulos:** login com email e password (obrigatório). OAuth 2.0 (bónus).

### `Verification`: códigos temporários
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | |
| `identifier` | | A quem se destina o código (ex.: um email) |
| `value` | | O código |
| `expiresAt` | | Quando deixa de valer |
| `createdAt`, `updatedAt` | | |

- Serve, por exemplo, para recuperar a password. O Better Auth **exige** a tabela, mesmo que o JUNO não use essas funcionalidades no MVP.

---

## 3. Área social

### `Friendship`: pedidos e amizades
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | Número |
| `requesterId` | FK → `User.id` | Quem enviou o pedido (`uuid`) |
| `addresseeId` | FK → `User.id` | Quem recebeu (`uuid`) |
| `status` | | `pending`, `accepted` ou `declined`. Um **enum** do PostgreSQL (`FriendshipStatus`) |
| `createdAt` | | |

- **Índice** (`addresseeId`): "os pedidos que recebi". A UK já cobre "os que enviei".
- **UK:** (`requesterId`, `addresseeId`). É a tabela de ligação de um relacionamento N:M do `User` consigo próprio (unário/recursivo).
- **Setas:** `User ||..o{ Friendship` duas vezes ("requests" e "receives"), uma por cada FK.
- **Módulos:** User interaction **(MVP)**, no sistema de amizade. Standard user management **(MVP)** também pede "add friends and see online status".
- O estado "online" **não** fica na base de dados. É estado ao vivo, gerido pelos WebSockets.

### `Message`: o chat 1:1
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | Número |
| `senderId` | FK → `User.id` | Quem enviou (`uuid`) |
| `receiverId` | FK → `User.id` | Quem recebe (`uuid`) |
| `content` | | Texto |
| `createdAt` | | Para ordenar a conversa |
| `readAt` | | Quando o destinatário leu a mensagem; vazio (`null`) enquanto não a lê. Acrescentado pelo Edgar no #183 (#60) |

- Não há UK, porque podem existir mil mensagens entre as mesmas duas pessoas.
- **Mensagens por ler:** são as que têm `readAt` vazio e em que eu sou o `receiverId`. Abrir a conversa preenche o `readAt` dessas mensagens.
- **Índices** (`senderId`, `receiverId`, `createdAt`) e (`receiverId`, `senderId`, `createdAt`): uma conversa tem dois sentidos, um índice para cada.
- **Módulos:** User interaction **(MVP)**, no chat. A entrega instantânea é feita pelo WebSockets **(MVP)**.
- A regra "só amigos podem conversar" fica no backend.

### `ApiKey`: chaves da API pública
O módulo **Public API** (Tiago, 2 pts) deixa um utilizador usar os seus dados do JUNO a partir de um programa (um script, o `curl`), **sem abrir o site**. É o que tu fizeste com o token do TMDB, mas ao contrário: aqui o JUNO é que dá a chave. Um programa não tem browser, logo não tem cookie de sessão; a chave é a forma de provar "sou a Maria".

| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | Número |
| `userId` | FK → `User.id` | Dono da chave. A API só mostra os dados **dessa** pessoa |
| `name` | | Nome dado pelo utilizador (ex.: "script da folha de cálculo") |
| `prefix` | | Primeiros caracteres (ex.: `juno_8f3k`), para reconhecer a chave na interface sem a mostrar toda |
| `keyHash` | UK | **Hash** da chave, nunca a chave em si. Se a base for roubada, as chaves não servem para nada |
| `createdAt` | | |
| `lastUsedAt` | | Nullable. Ajuda a encontrar chaves esquecidas |

- **Revogar uma chave = apagar a linha.** No pedido seguinte, o hash não é encontrado e a resposta é 401. É mais simples do que uma coluna `revokedAt`, que obrigaria cada pedido a verificar "existe **e** não está revogada?".
- A chave completa só é mostrada **uma vez**, quando é criada.
- **Índice** (`userId`): "as minhas chaves". O `keyHash` é UK, o que também indexa a verificação de cada pedido.
- O rate limit (60 pedidos por minuto por utilizador, somando todas as chaves dele) **não** fica aqui: é um contador em memória (#35).
- **Módulo:** Public API **(MVP)**. Quando o script pede "as minhas listas", o Tiago chama os **teus services** (`tracking`, `ratings`), os mesmos que o site usa.

---

## 4. Área do catálogo (a cópia mínima do TMDB)

**Ideia principal:** o TMDB é dono do catálogo; o JUNO é dono do utilizador. Pesquisar e explorar o catálogo inteiro faz-se **no TMDB, em direto** (`docs/tmdb/using_tmdb.md`). Na base local só guardamos os filmes com que algum utilizador interagiu (adicionou a uma lista ou avaliou). Precisamos dessas linhas porque o `Tracking` e o `TitleRating` têm FKs para elas.

### `Title`: os filmes
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | O nosso id interno (número) |
| `tmdbId` | UK | A "ponte" para o TMDB. Garante que o mesmo filme não entra duas vezes |
| `title` | | Título (o mesmo nome do contrato das rotas, #161) |
| `posterPath` | | Caminho da imagem no TMDB. **Nullable**: há filmes sem poster, e o frontend mostra uma imagem default |
| `backdropPath` | | Caminho da imagem de fundo no TMDB, para as listas (#161). **Nullable** |
| `releaseDate` | | Data de estreia. **Nullable**: filmes anunciados podem não ter data |
| `runtimeMinutes` | | Duração, para as estatísticas. **Nullable**: quando não sabe, o TMDB envia `0`, e nós guardamos `null` |
| `lastSyncedAt` | | Última atualização a partir do TMDB. Os termos do TMDB proíbem guardar dados mais de 6 meses |

- **FKs:** nenhuma. É pai de `Tracking`, `TitleRating` e `TitleGenre`.
- **Porque não há `type`?** Só há filmes. Com séries, o mesmo `tmdbId` podia ser um filme e uma série, e era preciso a coluna `type`.
- **Porque não há `voteAverage`?** Ordenar o catálogo por nota faz-se no TMDB. A página do filme mostra a nota que vem do TMDB naquele momento.
- **Porque é que `0` vira `null`?** Se guardássemos `0`, o "tempo total visto" das estatísticas ficaria errado sem ninguém dar por isso. `null` quer dizer "não sei", e as somas ignoram-no.
- **Módulos:** Product base (páginas de filme, listas).

### `Genre`: lista de géneros
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | |
| `tmdbId` | UK | Id do género no TMDB (ex.: 35 = Comedy) |
| `name` | | Ex.: "Comedy" |

- O TMDB tem 19 géneros de filmes.
- **Módulos:** Advanced search **(MVP)**: o género é o único filtro das listas do utilizador. Activity dashboard (bónus): "géneros mais vistos".

### `TitleGenre`: que géneros tem cada filme
| Coluna | Chave | O que é |
|---|---|---|
| `titleId` | PK, FK → `Title.id` | |
| `genreId` | PK, FK → `Genre.id` | |

- **PK composta** pelas duas colunas. É uma tabela de ligação pura, igual à `Bandas_TiposDeMusica` do exercício do curso.
- **Setas:** `Title ||--o{ TitleGenre` e `Genre ||--o{ TitleGenre`, ambas contínuas (relação identificadora). Juntas, formam o N:M entre `Title` e `Genre`.
- Um filme pode não ter nenhum género no TMDB. Nesse caso, simplesmente não tem linhas aqui.
- **Módulo:** Advanced search **(MVP)**.

---

## 5. Área da atividade do utilizador

### `Tracking`: as 4 listas
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | Número |
| `userId` | FK → `User.id` | `uuid` |
| `titleId` | FK → `Title.id` | Número |
| `status` | | `to_be_watched`, `watching`, `watched` ou `dropped`. É um **enum** do PostgreSQL (`ListStatus`): a base de dados recusa qualquer outro valor (#138) |
| `watchedAt` | | A **última** vez que o filme foi marcado como visto (nulo nos outros casos). Alimenta as estatísticas |
| `updatedAt` | | |

- **UK:** (`userId`, `titleId`). Um filme só pode estar numa lista de cada vez.
- **Índice** (`userId`, `status`, `updatedAt`): é a pergunta de todas as páginas de listas ("os filmes deste utilizador nesta lista, do mais recente para o mais antigo"). Um índice é como o índice de um livro: a base de dados salta logo para as linhas certas.
- É a tabela de ligação do N:M `User ↔ Title`, com atributos próprios (como a `Matriculas` com `Nota`, no curso).
- **Módulos:** Product base (as listas). Advanced search **(MVP)**: filtrar as minhas listas por género (`Tracking` → `Title` → `TitleGenre`). Public API **(MVP)**: ler listas, adicionar e remover. WebSockets **(MVP)**: o feed ao vivo ("a Maria viu o *Inception*").
- `TitleGenre` usa PK composta; `Tracking` usa `id` + UK composta. As duas são válidas. Usa-se `id` quando é preciso referir uma linha concreta (por exemplo, num evento do feed ou num log). As rotas não precisam dele: identificam o filme pelo `tmdbId`, e o utilizador vem da sessão ou da API key.

### `TitleRating`: avaliações
| Coluna | Chave | O que é |
|---|---|---|
| `id` | PK | Número |
| `userId` | FK → `User.id` | `uuid` |
| `titleId` | FK → `Title.id` | O filme avaliado |
| `value` | | A nota: inteiro de **1 a 5** (estrelas, sem meias). Validado com Zod e no serviço (o Prisma não sabe escrever um `CHECK`) |
| `createdAt` | | |
| `updatedAt` | | Muda quando a nota muda. O feed ao vivo usa-a para o id de cada evento (#161) |

- **UK:** (`userId`, `titleId`). Uma avaliação por pessoa e por filme.
- **Índice** (`titleId`): a média do JUNO na página de cada filme junta todas as notas desse filme.
- **Porque não fica no `Tracking`?** A avaliação tem a sua própria data e o seu próprio evento no feed, e pode ser apagada sem tirar o filme da lista. Em tabelas separadas, cada coisa muda sem mexer na outra.
- **Módulos:** Product base. Public API **(MVP)**: "update rating". WebSockets **(MVP)**: feed.

---

## 6. Apagar dados (`onDelete`)

| Quando se apaga… | O que acontece | No Prisma |
|---|---|---|
| Um `User` | Saem também as `Session`, os `Account`, o `Tracking`, o `TitleRating`, as `ApiKey`, as `Friendship` e as `Message` dele | `onDelete: Cascade` (o Better Auth já gera assim as `Session` e os `Account`) |
| Um `Title` que está em listas ou avaliações | A base de dados recusa | Nada a escrever (`Restrict` por omissão) |
| Um `Title` sem listas nem avaliações | Sai, e as linhas do `TitleGenre` saem com ele | `onDelete: Cascade` no `TitleGenre` |

**A regra por trás:** `Cascade` quando a linha filha **pertence** à linha pai e não faz sentido sem ela (os dados de um utilizador). `Restrict` quando a linha filha pertence a **outra pessoa** e não pode desaparecer por arrasto (as listas de toda a gente que apontam para um filme).

---

## 7. Resumo por módulo (MVP)

| Módulo | Lista | Tabelas |
|---|---|---|
| Product base | Obrigatório | Title, Tracking, TitleRating |
| Login com email e password | Obrigatório | User, Account, Session (Better Auth) |
| Next.js | MVP | nenhuma própria |
| ORM (Prisma) | MVP | **todas**: o módulo é o schema inteiro, incluindo as do Better Auth |
| Standard user management | MVP | User, Friendship |
| Advanced search | MVP | Genre, TitleGenre, Tracking (as minhas listas). O catálogo é pesquisado no TMDB |
| User interaction | MVP | Friendship, Message |
| WebSockets | MVP | nenhuma própria. Lê Session (quem liga), Message, Tracking e TitleRating; o "online" fica em memória |
| Public API | MVP | ApiKey (+ lê Tracking e TitleRating através dos services) |
| Monitoring | MVP | nenhuma: o Prometheus tem o seu próprio armazenamento |

---

## 8. E os bónus?

O JUNO não tem utilizadores reais, por isso a base pode ser recriada do zero (`prisma migrate reset`) e populada de novo pelo seed quando os bónus entrarem.

| Módulo bónus | O que muda |
|---|---|
| OAuth 2.0 | **Nada.** Um login com Google ou 42 é uma linha nova no `Account`. A `password` já é nullable |
| Notification system | **Feito (#142):** tabela `Notification` (`userId`, `actorId` opcional, `type`, `data` JSON, `entityKey`, `readAt`, `createdAt`). Criada ao lado do emissor de eventos (`emitEvent`); contrato em `docs/realtime/events.md`, "Notifications" |
| Activity dashboard | Nenhuma tabela nova. Lê `Tracking.watchedAt`, `Title.runtimeMinutes`, `Genre` e `TitleRating`. Precisa de dados de seed espalhados por várias semanas |
| Health check | Nenhuma tabela. Faz backup desta base |
| Design system | Nada |

**Regra geral:** acrescentar uma tabela nova mais tarde é barato, porque é uma migração que só acrescenta.

---

## 9. Decisões e perguntas em aberto

### As decisões e porquê

Escolhemos sempre a opção mais simples que cumpre os requisitos dos módulos.

| Tema | Decisão | Porquê é a mais simples |
|---|---|---|
| Catálogo | O TMDB é dono do catálogo; a base só guarda os filmes com que alguém interagiu | Pesquisar e explorar corre no TMDB (#33). O `Tracking` e o `TitleRating` precisam de uma linha local para as FKs |
| Só filmes | Sem séries: nem coluna `type`, nem tabela `Season` | Menos tabelas e menos casos no código |
| Sessões (#34) | Better Auth, com as tabelas `User`, `Session`, `Account` e `Verification` | Login, logout, sessões e o futuro OAuth vêm prontos. O logout acaba mesmo com a sessão |
| Password | Fica no `Account.password`, não no `User` | Cada forma de login é uma linha no `Account`; o OAuth não muda o schema |
| API keys (#35) | Tabela `ApiKey` nossa; revogar = apagar a linha | Cada pedido só verifica se o hash existe |
| Tipos de `id` | `uuid` do PostgreSQL nas tabelas do Better Auth e nas FKs para o `User`; números nas nossas | É o que a ferramenta do Better Auth gera (#136). Não lutamos contra a biblioteca |
| Nomes | camelCase nos modelos e colunas; tabelas em minúsculas com `_` no PostgreSQL (`title_genre`) | Igual ao código; e as tabelas iguais às do Better Auth (#137) |
| Perfil | `username`, `name`, `image` e `bio` (opcional, #154) | O mínimo que os ecrãs pedem |
| Escala das avaliações | Inteiro de **1 a 5** (estrelas, sem meias) | Um `int` e uma validação `1 ≤ valor ≤ 5` |
| Rever um filme | **Não se regista.** Marcar outra vez como visto só atualiza o `watchedAt` | Não precisa de tabela nova |
| `vote_average` do TMDB | Não se guarda | Ordenar por nota corre no TMDB |
| Pesquisa do catálogo | No TMDB (`/search/movie` e `/discover/movie`). Na base, só as listas do utilizador, filtradas por género | Não copiamos o catálogo inteiro |
| Filme removido do TMDB (404) | **Mantém-se a cópia local, sem mudar nada** | Nenhuma coluna nova, nenhum caso especial no código |
| Atualização dos dados | **Só a pedido**, quando alguém abre o filme e a cópia tem mais de 30 dias. Nada fica guardado mais de 6 meses | O JUNO vive cerca de 6 semanas; nenhuma cópia chega aos 6 meses, e não há job periódico |

Também rejeitámos: forçar `id` numéricos no Better Auth, usar o plugin de API keys do Better Auth (o Tiago tem de explicar as chaves na avaliação) e mudar o nome de `Title` para `Movie`.

### Amizades e chat: regras que a base de dados não consegue impor

Ficam nos serviços do Edgar (#139):

1. **Amizade nos dois sentidos** (#146): se o João pede a Maria e a Maria pede o João, a UK não impede duas linhas com os papéis trocados. Antes de criar um pedido, o serviço procura uma linha nos **dois** sentidos, dentro de uma transação; se já houver um pedido pendente ao contrário, aceita-o em vez de criar outro.
2. **"Só amigos podem conversar"** (#60): verificado pelo serviço em cada mensagem.
