# Sales Pipeline App — Plan

_Working document. Last updated: 2026-12-06._

Approach: settle the functional design first (user journeys, business entities, rules), then the technical design.

## 1. Overview

### Purpose
A web app the sales team uses to track its pipeline. The goal is visibility, so the team closes deals faster.

### Users
- One sales team of roughly 10–20 people.
- Single tenant: an internal tool for our own team, not a SaaS product.

### Success criteria
1. **One source of truth.** A central, authoritative view of which opportunities are in play.
2. **Blockers.** Identify what is blocking deals, so we know where to focus attention.
3. **Time to revenue.** Measure the time from qualified lead to revenue, then reduce it.
4. **History and shared knowledge.** A queryable history for improving our process, plus shared knowledge that doesn't live only in personal email, spreadsheets, or chat.

### Scope
MVP. An internal app that supports the team's process.

## 2. Pipeline and stages

_TBD_

## 3. Business entities

_TBD_

## 4. Business rules

_TBD_

## 5. Roles and permissions

_TBD_

## 6. User journeys

_TBD_

## 7. Reporting and metrics

_TBD_

## 8. Data migration

_TBD_

## 9. Technical design

_Deferred until the functional design is settled._

---

## Open questions

### Pipeline
- [ ] What stages does a deal go through, from qualified lead to closed?
- [ ] Do all deals follow the same stages, or do some types differ (e.g. new business vs. renewal/expansion, different products)?
- [ ] Can deals move backwards or skip stages?
- [ ] What makes a lead "qualified"? Does qualification happen in the app, or before a deal is entered?

### Deals
- [ ] Which fields matter? Candidates: account, contacts, value, expected close date, owner, products, probability, source.
- [ ] Single owner, or a deal team (e.g. AE + SE + manager)?
- [ ] Do we sell to companies with several contacts each, or to individuals?

### Blockers
- [ ] What does a blocker look like in practice?
- [ ] Should blockers be explicit records (owner, date raised, date resolved), or is an inferred "stuck" signal enough (inactivity, too long in a stage)?
- [ ] Who acts on blockers?

### Time to revenue
- [ ] When does the clock start (lead qualified vs. deal created), and when does it stop (signed, closed-won, first payment)?
- [ ] Do we need time per stage, or only total cycle time?

### Roles
- [ ] Are there managers with extra capabilities (forecasts, reassigning deals, editing others' deals)?
- [ ] Should everyone see every deal, or is anything restricted?

### Current state
- [ ] Where does pipeline data live today: spreadsheets, a CRM, email?
- [ ] Do we need to import existing deals at launch?

## Decision log

| Date | Decision |
|------|----------|
| 2026-12-06 | Single tenant, internal tool for one team; not SaaS. |
| 2026-12-06 | Target an MVP. |
| 2026-12-06 | Functional design first, technical design after. |
