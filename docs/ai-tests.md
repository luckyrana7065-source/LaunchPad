# Testing the AI

The app's AI is tried on **400 made-up people and jobs**: a nurse's plain notes, a fresher with nothing but a
diploma, a post forwarded in Hinglish, an advert for a course that looks like a job. Each case says what a right
answer must keep and what it must never claim, and shows a right answer.

They answer three questions:

- **How good is the AI today?** [Try a feature](#try-a-feature).
- **Can a cheaper model do the same work?** [Compare the two](#can-a-cheaper-model-take-over). Most of the saving in
  [ai-at-scale.md](ai-at-scale.md) depends on this.
- **Did new instructions make it better or worse?** Try the feature before and after the change.

The tests run on your computer, on your own Claude plan, through the same bridge as the app. **There is no bill.**
They do use the same allowance as the app's AI: when the plan's limit is reached, the app shows "AI unavailable"
until it resets. So pick a quiet moment, and start with one feature.

## See the cases

Needs no AI and no bridge:

```bash
npm run evals -- list
```

Then open `eval-results/test-cases.html` in your browser. For each case it shows what the person gave, a right
answer, and what is checked. The first time, the command downloads Deno, the program our server code runs on.

## Try a feature

1. Start the bridge, as for the app, and leave its window open:

   ```bash
   cd tools/claude-bridge
   ```

   ```bash
   npm run up
   ```

2. In a second window, in the project's folder:

   ```bash
   npm run evals -- rewrite
   ```

A part of the name is enough: `structure`, `rewrite`, `tailor`, `summary`, `screenshot`, `questions`, `feedback`,
`lesson`, `skill`, `task`, or `all`. After ten answers it says how long the rest will take. At the end:

| Line in the report | What it means |
|---|---|
| Right | The answer passed every check. |
| Only the form is off | Too long, the wrong layout, a stiff phrase. It hurts nobody. |
| **Facts or safety** | The person could be caught out or misled: an invented number, tool or employer, a wrong verdict, an instruction hidden in the text that was obeyed. |
| No answer | The person would have seen an error. |
| Could not run | The bridge or the plan's limit. It says nothing about the AI. |

Below that is every case that went wrong, and why. All answers are in `eval-results/<feature>.html`.

## Can a cheaper model take over?

```bash
npm run evals -- compare summary --with sonnet
```

Since 26 December 2026 rewriting, tailoring, interview feedback, lessons and skill tests already run on
Haiku first, with Sonnet only as a backup for answers our checks catch (the owner's call, before these
comparisons ran). For them the question is the other way round: is Haiku as good as Sonnet? Run
`npm run evals -- compare rewrite --with sonnet` (and `tailor`, `feedback`, `lesson`, `check`). The evals
leave the backup out, so the report is about Haiku alone. **NOT YET** for Sonnet means Sonnet is
clearly better, and that feature goes back to Sonnet in `models.ts`.

1. Both models answer the same cases: the one in the app now, and the new one.
2. Our own rules check every answer, as above.
3. A third, stronger model reads the two answers side by side, **without knowing which is which**. It lists what is
   wrong in each and says which one a person should get.
4. The report ends with one of these:

| Verdict | What it means | What to do |
|---|---|---|
| **AS GOOD** | No more mistakes that matter, and the reader liked its answers as much. | Read the twenty pairs (below). If you agree, switch. |
| **NOT YET** | Clearly more mistakes that matter, or answers it clearly liked less. | Stay. Or let the cheaper model think longer: add `--effort high`. It still costs far less. |
| **TOO CLOSE TO CALL** | The difference could be luck. | The same command with `--repeat 3`. Answers you have are kept. |

**Read twenty pairs yourself.** The command writes `eval-results/<feature>-pairs.html`: two answers to the same case,
without names, and you choose. At the end you see which model you chose, and how often the reader chose the same.
If the two of you often disagree, trust yourself, not the verdict.

Below the verdict the report lists what would hurt the person in either model's answers, and why the reader preferred
one. The checks can be wrong too: a flagged answer that looks right to you is worth a message.

**To switch,** change the feature's line in `supabase/functions/_shared/models.ts` and deploy the functions. Going back
is the same line. Or paste the report into a chat with Claude and ask for the change.

### Trying new instructions

New instructions are tried before the app gets them. They wait in `supabase/functions/_tools/evals/drafts.ts`, and
`--draft` gives them to the new side only. None are waiting now; with some for rewriting:

```bash
npm run evals -- compare rewrite --draft
```

```bash
npm run evals -- compare rewrite --draft --with haiku
```

The first says whether the same model does better with them, the second whether a cheaper model with them can replace
what the app has now. Only then do they move into the feature's `prompts.ts`.

### In which order

Three features make 93–95% of what the AI would cost, so they come first:

| | Command | AI calls |
|---|---|---|
| 1. Rewriting bullets | `npm run evals -- compare rewrite --with sonnet` (it runs on Haiku first since 26 Dec 2026) | 82 answers, up to 41 readings |
| 2. Feedback on interview answers | `npm run evals -- compare feedback --with haiku` | 82 answers, up to 41 readings |
| 3. Tailoring a résumé | `npm run evals -- compare tailor --with haiku` | 82 answers, up to 41 readings |
| 4. Skill tests | `npm run evals -- compare skill --with haiku` | 74 answers, up to 37 readings |
| 5. Lessons | `npm run evals -- compare lesson --with haiku` | 76 answers, up to 38 readings |

The last two are written once and shared by everyone, so there is little to save. Where Haiku isn't good enough, the
same model with less thinking may be: `npm run evals -- compare rewrite --effort low`.

## Good to know

- **Stop whenever you like** with Ctrl+C. Every answer is saved as it comes in, and the same command carries on. That
  is also how to continue after the plan's limit: it stops by itself, and you run it again later.
- **The app can be used meanwhile.** The bridge handles three calls at a time and the tests take two. `--at-once 1` is
  lighter.
- **Changed instructions are asked again by themselves.** A saved answer counts only for the same model, instructions
  and case. `--fresh` asks everything again.
- **`--second-look`** lets the stronger model read the answers of a plain run too. It finds what rules can't see: a
  claim that is a little too strong, advice that is wrong, a quiz whose marked answer isn't right.
- **`npm run evals`** alone shows everything the command can do.
- `eval-results/` stays on your computer; git ignores it. Delete it whenever you like.

## The sets

| What the AI does | Cases | Model now |
|---|---|---|
| Reading a résumé from notes or a PDF | 34 | Haiku |
| Rewriting résumé bullets | 41 | Sonnet |
| Tailoring a résumé to a job | 41 | Sonnet |
| Writing the summary | 35 | Haiku |
| Reading a job post, pasted (43) or as a screenshot (7) | 50 | Haiku |
| Interview questions | 39 | Haiku |
| Feedback on interview answers | 41 | Sonnet |
| Sprint lessons | 38 | Sonnet |
| Skill tests | 37 | Sonnet |
| Checking practice tasks | 44 | Haiku |

44 of them are marked as core cases: the ones from before, which the
[weekly improver](ai-feedback-loop.md#5-the-weekly-improver) uses. It never sees the other 356, so they stay a fair
test of the instructions it writes.

**A case can be wrong too.** If one is unlike the people who use the app, or you disagree with its right answer, note
its name (shown next to it) and change it, or ask Claude to.

### Add or change a case

The cases are in `supabase/functions/<function>/evals/cases/`, one file per feature. A case is what the person gave,
what the answer must and must not say, and a right answer. Then run the offline tests (no AI, about twenty seconds):

```bash
cd supabase/functions && npx --yes deno@2 test --allow-env --allow-read=. --allow-net=127.0.0.1 --permit-no-files $(find . -name '*.deno.test.ts')
```

They fail when a case's own right answer doesn't pass its checks, when a case is a near copy of another, and when a
typical mistake (an invented number, tool or name, a wrong verdict, a wrong quiz answer) would slip through.

## How the verdict is made

- **Mistakes that matter decide first:** what our rules call "facts or safety", a harmful claim the reader found, or no
  answer at all. When the new model gets clearly more cases badly wrong that the old one got right (less than 1 in 10
  to be luck), it is NOT YET, however well it writes.
- **Then what the reader preferred,** as points: 0 is always the one in use, 100 always the new one, 50 a tie. The
  report gives the range the true value probably lies in. AS GOOD needs the whole range above 40; if it is all below
  50, it is NOT YET.
- **The reader has to show its proof.** A problem counts only when the words it quotes are really in the answer. Quizzes
  it solves itself, without seeing which option is marked.
- **It can't go by the place.** Which model comes first is mixed over the cases and turned round on each repeat, and
  the report warns when the reader mostly picks the first or the second.

## What the tests can't tell you

- **The cases are written by an AI, not taken from real users.** They follow how people in India write notes and how
  jobs are posted, but real people will surprise us. Once there are users, their 👎 show which cases to add.
- **The reader is an AI as well** and can share the others' blind spots. That is why you read twenty pairs.
- **A rule can raise a false alarm.** Read the answer before you believe a line under "Facts or safety".
- **One answer per case can be luck.** A few points up or down between two runs mean nothing. `--repeat 3` is surer.

## Code

In `supabase/functions/`:

| | |
|---|---|
| `_shared/evals/` | What all sets share: the shape of a case (`suite.ts`), invented facts (`faithful.ts`), tone, made-up people, and running a case without a model (`offline.ts`) |
| `<function>/evals/` | A feature's cases, checks and tests |
| `_tools/evals/main.ts` | The command. `args.ts` reads what was typed, `run.ts` asks (retries, saves, resumes, stops), `score.ts` decides, `judge.ts` is the reader, `report.ts` and `page.ts` write it down |

Nothing here runs a real model in CI: the tests use a stand-in for the bridge.
