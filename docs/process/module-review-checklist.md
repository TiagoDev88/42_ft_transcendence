# Module review checklist

> Issue: P1 · Owner: Bruna (Product Owner)
> Use it once per module issue in Sprint 0, and again at the checkpoint (6 Dec). Copy the block below as a comment in each module issue.

```md
### PO review · <module name> · <date>

**Criteria**
- [ ] The subject's criteria are copied as a checklist
- [ ] Each criterion is adapted to JUNO (movies only), e.g. "track episodes" → "add a movie to a list"
- [ ] Nothing in the checklist mentions series, seasons or episodes

**Demo script**
- [ ] There is a step-by-step demo script (what the evaluator sees, in order)
- [ ] It needs at most 2 browsers / users and starts from `docker compose up`
- [ ] Every criterion is shown at least once in the script

**Tasks**
- [ ] Every criterion is covered by at least one task (sub-issue)
- [ ] Screens needed are linked (frontend issues #…)
- [ ] Dependencies between owners are written ("Depends on: …")

**Gaps found**
- …
```

---

## Modules and the screens that prove them

Use this table to check that every MVP module has its screens planned.

| Module | Pts | Owner | Frontend issues |
|---|---|---|---|
| Framework (Next.js) | 2 | Bruna | #6, #7, #8, #9, #20 |
| ORM (Prisma) | 1 | Gabriela | — (no screen) |
| Advanced search | 1 | Gabriela | #21, #22 |
| Standard user management | 2 | Tiago | #17, #18, #23, #24 |
| Public API | 2 | Tiago | — (API docs page only if any) |
| WebSockets | 2 | Edgar | #19, #26 |
| User interaction | 2 | Edgar | #23, #24, #25 |
| Monitoring | 2 | Gabriel | — (Grafana) |
| *Bonus* OAuth | 1 | Tiago | #30 |
| *Bonus* Notifications | 1 | Edgar | #31 |
| *Bonus* Design system | 1 | Bruna | #28, #29 |
| *Bonus* Health check / status page | 1 | Gabriel | — (to confirm: does the status page need Bruna?) |
| *Bonus* Analytics dashboard | 1 | Gabriel | #32, #33 |
| Mandatory | — | Team | #10, #11, #12, #27 |
| Product Base | — | Gabriela | #13, #14, #15, #16 |
