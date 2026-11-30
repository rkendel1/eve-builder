# Known issues

## One failing test: `tests/policy-acceptance.test.ts`, case 8 (delegated `channels.manage`)

`npm test` runs 56 tests; 55 pass. The one failure is not caused by EVE, Meetings or deploying, and it was failing
before that work began:

```
✖ policy-aware Multiplayer: the 14 acceptance cases
  Error [FeltKitError]: No policy allows channels:setTopic for this caller.
  Unmet: channels.manage.delegated: delegated(channels.manage for field createdBy via participants.principalId).
  at tests/policy-acceptance.test.ts:102
```

What it checks: Ada delegates `channels.manage` to Multiplayer's room agent through AuthBoundry (`me:delegate`, the
private AuthBoundry FeltKit runs when `AUTHBOUNDRY_URL` is unset), and the agent may then set the topic of a channel
she created. The delegation is recorded, but the policy's `delegated(...)` condition does not find it, so the agent is
refused. The refusal is fail-closed: nothing is allowed that should not be. Cases 1–7 of the same test run first and
pass; cases 9–14 (among them, that the agent cannot exceed a delegation) are not reached because case 8 throws. Those
rules are also covered by `tests/security.test.ts`, which passes.

Verified on `main` at 7556c7c (before the EVE-in-Meetings work): the same test fails with the same error.

This concerns the legacy room agent's AuthBoundry delegation path. EVE does not use it: EVE works under FeltKit work
grants (the asker's grant for objectives; the admin's delegation for meetings), covered by `tests/foundry.test.ts`,
`tests/deploy.test.ts` and `tests/meet.test.ts`, which pass.

Status: open. Not masked or skipped. Next step: reproduce against FeltKit's local AuthBoundry directly to tell whether
the condition's field mapping (`createdBy via participants.principalId`) or the local authority's grant lookup is
at fault.
