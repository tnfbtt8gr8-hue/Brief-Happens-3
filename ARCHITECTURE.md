# Architecture v6.2

## Core concept

The application is a collaborative analyst-team workspace. The team has up to 4 member slots. Each slot can be a human or a Bob.

## Bob technical architecture

Bobs are implemented as local technical engines:

```text
Bob teammate
→ knowledge pack
→ behavior model
→ field-order workflow
→ recommendation generator
→ draft/action handler
→ audit log
```

## Knowledge packs

Knowledge packs are encoded as JavaScript structures in `public/assets/app.js`:

- `PUBLIC_TRADECRAFT_SOURCES`
- `DOCTRINE_PATTERNS`
- `PERMISSION_MODELS`
- `BOB_TYPES`
- `FIELD_SEQUENCE`
- `fieldAdvice()`
- `generateBobSuggestions()`

## Behavior models

- `workflow-coach` — AdminBob. Setup order and empty-field guidance.
- `requirements-decomposition` — BuilderBob. Core question to CCIR/PIR/Indicator/SIR/NAI.
- `evidence-gap-triage` — EvidenceBob. Incoming information, SIR gaps and evidence review.
- `analytic-challenge` — ChallengeBob. Alternative explanations, confidence and warning discipline.

## Field Coach

The field coach is a UI-level interaction engine:

```text
input focus
→ field is empty
→ matching Bob exists in team
→ retrieve field rule
→ show popup suggestion
→ apply suggestion or move to next field
→ audit log
```

## Draft handling

Bob suggestions can carry:

- `workspacePatch`
- `projectPatch`
- `fieldFocus + value`
- `objectType` draft

The accept handler applies or opens those drafts according to the Bob permission model.

## Production path

Next production steps:

1. Move localStorage state to Supabase Postgres.
2. Add row-level security by organization, workspace and team.
3. Add real OAuth sessions.
4. Add LLM provider adapter for Bob generation.
5. Add retrieval layer for approved doctrine and organizational SOPs.
6. Add report generation / dissemination module later.
