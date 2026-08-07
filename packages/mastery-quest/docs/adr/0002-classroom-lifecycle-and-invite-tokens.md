# ADR-0002: Expiration-Driven Classroom Lifecycle and Role-Gated Invite Tokens

Mastery Quest classrooms are not race-to-start lobbies. Lifecycle is driven by host-set expiration (1–90 days, then 7-day read-only grace and purge), not by filling a roster or the first student mastering the topic. Students join and begin teaching independently; the host is an Observer and there is no “Start now.”

Join is role-gated with separate unguessable `studentInviteToken` and `observerInviteToken` so a student invite cannot unlock Observer view. Public classrooms may also be joined as a student from the open lobby without the student token; private classrooms never appear in that list.

## Considered Options

- **Race / full-roster start** (other games): rejected — progress is per-student and late join is required.
- **Query-param role on bare gameId**: rejected — knowing the classroom id would let anyone become an Observer.
- **First mastery completes the classroom**: rejected — conflicts with multi-day open classrooms and parent observers.
