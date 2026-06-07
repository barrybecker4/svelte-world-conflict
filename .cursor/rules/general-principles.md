Prefer simplicity and fast failure over fallbacks, polling, or other convoluted workarounds.
Prefer small, single purpose files, classes, and functions.
Use minimal comments. Do not comment things that are obvious from the code itself.
Work towards a generic, reusable, muliplayer game framework.
Don't put emojis in logs. They mess up IDE colors.
Use only one level of indentation per method – extract nested blocks into small functions.
Don't use the ELSE keyword – use early returns and guard clauses instead.
One dot per line – No chaining (e.g. a.b().c()); one dot per line, store in variables or extract methods.
Don't abbreviate – Use complete, clear names (e.g. percentage not pct where it helps readability).
Keep entities small – Target at most ~100 lines per file; split large modules.
No more than two instance variables – Applies to any new classes we introduce (e.g. first-class collections).
Keep functions and methods very small; extract logic into small, named functions.
First-class collections – If a type is “a collection of X”, wrap it in a dedicated type/module; avoid “collection + other instance vars” in one class.
Avoid throw caught locally (JetBrains `ThrowCaughtLocally` / `ExceptionCaughtLocallyJS`): do not `throw` inside a `try` whose `catch` in the same function handles that throw. Use guard clauses or handle expected outcomes (HTTP status, validation) outside the `try`; restrict `try/catch` to external failures you translate (e.g. network errors from `fetch`). Extract response parsing into a helper called after a successful fetch, or split fetch from status handling. Suppress with `//noinspection ExceptionCaughtLocallyJS` only when filtering errors in a loop (e.g. retry on `VersionConflictError`).
