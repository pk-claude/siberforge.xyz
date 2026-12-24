# Siberforge Weekly: playbook

What the newsletter is and how it is written. The Monday steps are in RUNBOOK.md, what changed and
why is in CHANGELOG.md. `scripts/weekly/check.mjs` enforces every rule here that a program can test.

## The promise

Five minutes on Monday morning. A reader with no economics learns what changed, whether it is normal,
and what it means for housing and home improvement, and each week understands one more thing.

## Readers

People at work, many of them in home improvement and supply chain operations. They know their own
business well and assume nothing about finance. Explain through volume, jobs, prices and projects.

## The issue

| Part | Limit | Its job |
|---|---|---|
| Title and lead | 12 words, 2 paragraphs | The one story of the week, said plainly. Not a list. |
| Last week in three points | 50 words each | What happened, then so what. |
| Eight numbers to know | 32 words each | Always the same eight. Do not repeat the figure: say what it means. |
| Housing and home improvement | one chart, 3 points | How this reaches the house and the store. New angle each week. |
| Deeper look | about 150 words, one chart | One idea or one link between two measures, from `scripts/weekly/topics.json`. |
| The week ahead, further out | 2 to 5 dates, 2 to 4 dates | What to look for, not only what is due. |
| Last week we said | from No. 2 | What we said last week and what happened, wrong calls first. |

Whole issue: aim for 700 words, 900 is the limit.

## Voice

- Short sentences, everyday words, one idea each. If a term is needed, explain it in the same sentence.
- Say "yearly pace", "after inflation", "points". Not "annualized", "real", "basis points".
- Calm. No alarm, no cheer, no predictions stated as fact.
- No dashes as punctuation, no exclamation marks, no emoji.
- Never advice to buy, sell, borrow or refinance.

## Numbers

- Every number comes from `f.now()` and the other helpers in `data.mjs`, or from `f.cite()` with a link.
- "Highest since", "slowest", "less than" go through `f.claim()`, which tests the claim.
- Causes are the easiest thing to get wrong. Say "after", not "because", unless a source says because.
- News from the web needs two independent sources. Facts about a company come from its own filing or release.

## Lines not to cross

- Home Depot: public filings and releases only. No internal figures, buildings, people, pay or plans.
  Never write as if for or on behalf of the company.
- No reader's name or address anywhere in this repo. Feedback is summarised, never quoted with a name.
- An issue that has gone out is not edited. Correct a mistake at the top of the next one.
- If ads or paid links are ever added, the email needs a postal address first (US CAN-SPAM Act).

## Ideas not yet used

- A yes or no question to readers, answered with the data the week after.
- One chart readers are asked to guess before they see it.
- A reader's question as the deeper look.
