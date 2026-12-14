## REMOVED Requirements

### Requirement: counter_effects

**Reason:** the `counter-increment` and `add-counter` effect handlers
are demo/example code, not dispatcher built-ins. They were registered
into the global effect registry at `src` import time (against
`"sideEffects": false`) and described by an `effect-dispatch` corpus
row; `example-counter` already owns the acceptance behavior
(`more_emits_increment`, `increment_applies`, `add_appends_zero`).

**Migration:** the constraint and its `p_counter_effects` property move
verbatim to `example-counter` (see this change's ADDED delta there);
the handler implementations move to the counter fixture module, which
exports them as an effect map installed by apps that use the example —
no import-time global registration.
