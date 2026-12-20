# Final acceptance

> Owner: Bruna (Product Owner) · Issue #115 · Every module and mandatory requirement accepted, or a bug issue opened, before the evaluation.

## Rules during the freeze (since 14 Dec)

- Only **fixes** are merged: no new features.
- Every fix goes through a reviewed pull request, as always.
- A failed step becomes its own issue, linked to the issue of the demo it came from.

## 1. Start from scratch

One person runs, on a fresh clone of `main`:

```bash
make re
```

- [ ] Every service is healthy (`make ps`).
- [ ] `make smoke` passes.
- [ ] The four demo users exist and can log in.

## 2. Cross-testing plan

Each module is tested by someone who **did not build it**, with the demo script of its issue, on a clean `make` (not `make dev`), with the Chrome console open.

| Module or requirement                    | Built by        | Tested by                          | Script          | Accepted |
| ---------------------------------------- | --------------- | ---------------------------------- | --------------- | -------- |
| Framework (Next.js) · Major              | Bruna, Gabriela | Edgar                              | #11             | [ ]      |
| ORM (Prisma) · Minor                     | Gabriela        | Tiago                              | #12             | [ ]      |
| Advanced search · Minor                  | Gabriela, Bruna | Tiago                              | #13, #220       | [ ]      |
| Standard user management · Major         | Tiago, Bruna    | Gabriela                           | #14             | [ ]      |
| Public API · Major                       | Tiago           | Gabriela                           | #15, #50        | [ ]      |
| Real-time with WebSockets · Major        | Edgar           | Bruna                              | #16, #148, #119 | [ ]      |
| User interaction · Major                 | Edgar, Bruna    | Bruna (backend), Gabriel (screens) | #17, #148, #214 | [ ]      |
| Monitoring · Major                       | Gabriel         | Edgar                              | #18             | [ ]      |
| OAuth 2.0 · Minor (bonus)                | Tiago, Bruna    | Gabriel                            | #124, #129      | [ ]      |
| Design system · Minor (bonus)            | Bruna           | Gabriela                           | #81             | [ ]      |
| Health check and backups · Minor (bonus) | Gabriel         | Tiago                              | #61             | [ ]      |
| Activity analytics · Minor (bonus)       | Gabriel, Bruna  | Edgar                              | #62             | [ ]      |
| Notification system · Minor (bonus)      | Gabriel         | Bruna                              | #142, #152      | [ ]      |
| Multi-user test                          | Edgar, Gabriela | everyone                           | #27             | [ ]      |
| Chrome and clean console                 | Bruna           | everyone, on every screen          | #28             | [ ]      |
| Privacy Policy and Terms of Service      | Bruna           | Tiago                              | #26             | [ ]      |
| README                                   | Bruna           | everyone, for their own section    | #29             | [ ]      |

The full order of the evaluation demo is in [evaluation-demo.md](evaluation-demo.md).

## 3. How a module is accepted

1. The tester runs every step of the script and writes the result in the issue (passed, or what happened).
2. A step that fails becomes a bug issue, linked; the module waits for the fix.
3. When every step passes, the Product Owner ticks "Accepted" above and closes the module issue.

## 4. Done when

- [ ] Every row above is accepted.
- [ ] The last `make re` and `make smoke` pass on `main`.
- [ ] Issue #115 is closed.
