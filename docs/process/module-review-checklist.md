# Module review checklist

> Issue: #107 · Owner: Bruna (Product Owner)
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
| Framework (Next.js) | 2 | Bruna | #76, #77, #78, #79, #80 |
| ORM (Prisma) | 1 | Gabriela | — (no screen) |
| Advanced search | 1 | Gabriela | #95, #96 |
| Standard user management | 2 | Tiago | #97, #98, #101, #102 |
| Public API | 2 | Tiago | — (API docs page only if any) |
| WebSockets | 2 | Edgar | #99, #100 |
| User interaction | 2 | Edgar | #101, #102, #103 |
| Monitoring | 2 | Gabriel | — (Grafana) |
| *Bonus* OAuth | 1 | Tiago | #124 |
| *Bonus* Notifications | 1 | Gabriel (from Edgar) | #142 |
| *Bonus* Design system | 1 | Bruna | #83, #84 |
| *Bonus* Health check / status page | 1 | Gabriel | #61 (page `/status` built in the same PR, with the design system) |
| *Bonus* Analytics dashboard | 1 | Gabriel | #62 |
| Mandatory | — | Team | #86, #87, #26, #28 |
| Product Base | — | Gabriela | #90, #91, #92, #93 |
