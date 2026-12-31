# Mutation testing

The unit tests and the code have one author, so a green suite says little by itself. This check asks the other
question: **when the code is wrong, does a test fail?**

Pest changes one detail of the code at a time (a *mutant*: `>` becomes `>=`, a call is removed, a `return` comes too
early) and runs the tests that execute that line. A mutant no test notices *survived*: the suite would let that wrong
answer through. The **score** is the share of mutants that were noticed. Code that no test runs counts against it.

## Run it

```bash
composer mutate                                                                # everything, about ten seconds on 8 cores
tests/mutation/run.sh --path=modules/consentbanner/src/Buttons.php --min=0     # one class, while you write its tests
tests/mutation/run.sh --id=01612b013a4aa10d                                    # one mutant again, by the id printed with it
```

It needs PHP with a coverage driver (pcov). Where PHP has none, the script starts itself again in a PHP 8.4 container
(`Dockerfile`, built on first use on top of the lab's WordPress image). The container gets a copy of the repo, no
network and no privileges: a mutant is this plugin with a fault put in. CI installs pcov itself (job *Mutation tests*)
and needs no container.

Mutated: `modules/consentbanner/src` (the core: the buttons, the texts, the starting layouts, what the site says) and
`modules/consentbanner-wordpress/src/Updates.php` (the update notice). The script `banner.js` and the adapters are tested
in browsers (`tests/e2e/`), not here. A new path goes into `paths` in `settings` **and** into `<source>` in
`phpunit.xml`; without the second, every mutant in it counts as not covered.

## The number

`min` in `settings` (beside `run.sh`) is the lowest score a run may have; below it the command fails. It only moves up:
raise it when the score has risen by a whole percent.

| Run | Mutants | Noticed | Survived | Not covered | Score |
|---|---|---|---|---|---|
| 2026-12-31, first, with the tests of `Site`, the library and the translator | 448 | 353 | 86 | 9 | 78.79 % |
| 2026-12-31, with the tests the first run asked for | 448 | 429 | 10 | 9 | 95.76 % |

## When the score falls

A change came in without a test that would notice it going wrong.

1. Read the list above the score: every survivor has its file and line, the change that was made, and an id.
2. For each one in the code you changed, write the test that fails with that change. Compare whole results (`toBe`).
3. A mutant that no input can tell from the code is *equivalent*. Add it to the groups below, with the reason.
4. Never lower `min` to get a push through. If the score fell because code was removed, say so in the commit.

## Survivors that stay

**Not covered, 9.** Constants: the button styles and actions in `Buttons` (7), the size limit in `Updates` (2). PHP does
not execute a constant, so Pest reports a mutant there as not covered whatever the tests do. Their values are tested.

**Survived, 10.** Read one by one on 2026-12-31:

| Where | Mutants | Why no test can tell |
|---|---|---|
| A `(string)` in front of a value that is text already: `Texts`, `Site`, `StartingLayouts` | 3 | It is there for PHPStan, or for YOOtheme's stream object, which turns into text by itself |
| `Buttons`: `?? ''` → `?? 'PEST Mutator was here!'`, then compared with fixed words | 2 | Neither is one of the words |
| `Buttons`: `continue` → `break` at the last action | 1 | Nothing comes after it |
| `StartingLayouts`: no `htmlspecialchars` around our own sentence | 1 | None of its translations holds a character that changes |
| `Updates` (shared with the other plugins, tests in `UpdatesTest`): a missing header or checksum is unequal either way (2), `&&` → `\|\|` in front of `?? null` (1) | 3 | |

## Traps

- **Never pass `--processes`.** Pest hands it to the run of every mutant, PHPUnit refuses the unknown option, and a run
  that fails counts as a mutant noticed: 100 % of the covered code, meaning nothing. `--parallel` alone uses the CPUs
  the process may use.
- **Every test file must run alone.** `--parallel` gives each file its own process; a class or function defined in
  another test file is not there. A file a test writes must have a name of its own, for the same reason.
- **`composer mutate` has no time limit** (Composer stops other scripts after 300 seconds).
- Ids change with the path of the repo and with every edit of the file: they are good for one sitting.
