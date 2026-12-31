# 6. Work out "What to do next" in the app, with the reasons attached

**Status:** accepted

## Context
The coach's daily note mostly restated counts ("0 of 1 lift days"), and nothing said why it suggested what it did. One suggestion couldn't be backed up at all: the note could say "add 5 lb" to a lift without ever being told whether you had hit your reps. The goal is recommendations that come from the log, and a way to see what drove each one.

## Decision
Plain rules in `lib/nextSteps.ts` turn your last 8 weeks of logs into at most three steps, shown on the Plan tab and in the Coach window. No AI is involved, so the same log always gives the same steps.

Every step carries its reason, the numbers that triggered it, the rule, and the research behind the rule. When there's no study behind a rule, it says so. "What was checked" lists all five areas, including the ones with too little data to judge.

| Area (in order of importance) | A step shows when | Research |
|---|---|---|
| Lifting days | under 60% of planned days in 4 weeks, or none for 14 days | [ACSM 2026](https://acsm.org/resistance-training-guidelines-update-2026/): consistency; each muscle twice a week |
| Weight | the 4-week trend is under half your pace, or losing over 2 lb a week and 1.5 times your pace; or no weigh-in for over 10 days | [CDC](https://www.cdc.gov/healthy-weight-growth/losing-weight), [Burke 2011](https://pmc.ncbi.nlm.nih.gov/articles/PMC3268700) |
| Lifts | every set hit the top of the rep range twice in a row (go heavier), or no better best set in 3 logged weeks | [ACSM 2009](https://pubmed.ncbi.nlm.nih.gov/19204579/): add 2-10%; ACSM 2026: 2-3 sets |
| Protein | under 90% of your goal and under 1.6 g per kg | [Morton 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC5867436/) |
| Cardio | under 70% of a weekly goal over 4 weeks | none: a rule of thumb |

The thresholds (60%, 14 days, half your pace, 90%, 70%) are choices made for this app, not from the studies.

- **Missing data is never a miss.** Too few logs reads "not enough data", weeks before you started don't count, half-logged food days are left out, and a failed read shows an error instead of steps.
- **It never says to eat less than your calorie goal.** If you're at your goal and the scale isn't following, it asks you to review the goals.
- In the Coach window these steps replace the note's own focuses, so there is one set of recommendations.

## Not doing
Water and sunshine steps, medical or diet plans, steps that change your plan by themselves, or an AI rewrite of the reasons.

## Consequences
- It works as soon as it's merged: no SQL step, no Raspberry Pi update.
- The Pi's article-based lifting advice stays separate below it, with its own log reason and link.
- Plans aren't kept over time, so past weeks are compared with today's plan. The step says so.
