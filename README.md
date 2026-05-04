# Analyst Team Workspace v6.2 — Trained Bob teammate engines

This is a blank analyst-team workspace for up to 4 team members. A team member can be a human or a Bob.

## What changed in v6.2

v6.2 turns Bobs from UI-level helpers into technical teammate engines:

- **AdminBob(b)** added as a new Bob type.
- Bobs have explicit behavior models and knowledge packs.
- Bobs use a structured field-order workflow.
- Empty fields trigger a **Bob Field Coach** popup if a matching Bob is in the team.
- Field Coach suggests what to put in the field, in the correct filling order.
- Bob suggestions include behavior model and knowledge-base trace.
- Accept / apply now supports project, workspace, field and model-object drafts.

## Bob types

### AdminBo~~t~~b / AdminBob(b)
AdminBob guides the workspace setup process. He helps fill workspace, project, core question, supported decision and the first workflow steps. He is the best Bob to add first.

### BuilderBo~~t~~b / BuilderBob(b)
BuilderBob helps create the structured requirements model: CCIR / critical information requirement, PIR, indicator, SIR and NAI.

### EvidenceBo~~t~~b / EvidenceBob(b)
EvidenceBob detects unanswered SIRs, unlinked incoming information, pending evidence links and weak collection-plan coverage.

### ChallengeBo~~t~~b / ChallengeBob(b)
ChallengeBob checks confidence, evidence sufficiency, alternative explanations, unsupported warning levels and change drivers.

## Permission models

- **Conservative** — suggests only. A human must create or apply.
- **Balanced** — prepares drafts. A human applies them.
- **Autonomous draft** — creates draft objects or draft links for human review. Final approval remains with the team.

## Knowledge base

The Bobs do not use classified or proprietary doctrine. Their knowledge packs are derived from public sources and encoded as local behavior rules, field guidance and draft templates:

- U.S. Army ATP 2-01.3, *Intelligence Preparation of the Battlefield* — public release.
- Joint Publication 2-0, *Joint Intelligence* — public doctrine.
- CIA Center for the Study of Intelligence, *A Tradecraft Primer* — public structured analytic techniques primer.
- Public structured analytic techniques taxonomy literature.

This is not official military training and not a fine-tuned foundation model. It is a technical Bob engine layer: knowledge packs + behavior models + field-order workflow + local recommendation generation. The architecture is ready for later connection to an LLM API, retrieval layer or Supabase-backed team database.

## Workflow

1. Add the owner.
2. Add Bobs if desired. AdminBob is recommended first.
3. Fill workspace and project.
4. Define the core question / need.
5. Define the supported decision.
6. Build CCIR / PIR / Indicator / SIR / NAI chain.
7. Add incoming information.
8. Accept or reject evidence links.
9. Save assessment / warning.
10. Use Bob suggestions and Field Coach to refine the model.

## Running locally

```bash
npm install
npm run check
npm run serve
```

Open `http://localhost:3000/dashboard.html`.
