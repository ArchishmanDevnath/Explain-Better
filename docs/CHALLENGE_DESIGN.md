# Challenge design

How Explain Better challenges are built. Every challenge is original and graded with the same six metrics (docs/rubric.md). Rules written into a prompt (word limits, shapes, "answer first") are judged under Relevance.

## Types and why each exists
| Key | What it trains | Drawn from |
|---|---|---|
| explain, analogy, simplify, constraint, summarize, argue | The original six (unchanged) | Feynman-style "explain it simply" |
| persuade | Changing one specific mind kindly, no manipulation | Audience analysis |
| spot-the-flaw | Correcting a real, common misconception for a named listener | Misconception-based teaching |
| pitch | Hard word or time limit; memorability | Elevator pitch |
| story | Explaining through a tiny narrative with a fixed shape | Narrative explanation |
| how-to | Steps a total beginner can follow without help | Teach-back: could they actually do it? |
| decision | Recommend and justify to a stakeholder, answer first | Minto's Pyramid Principle / BLUF |
| estimate | A Fermi-style estimate where every step is checkable | Fermi estimation |
| empathy | Hard or disappointing news, clearly and kindly | Plain-language bad-news delivery |
| two-level | One idea, two very different audiences, in one answer | Curse of knowledge |

## Quality checklist (every new challenge)
- Fun: a vivid scenario or light humour. Never cringe; no letter-banning gimmicks.
- Needs thinking about HOW to explain, not recall of facts.
- A built-in trap, tension or constraint (a sceptic, a time limit, a fixed shape, bad news).
- A named audience that changes what the best answer looks like.
- Answerable well in about 60 to 150 words, or within the stated limit.
- Every factual premise verified (below). Gradeable with the six metrics.
- Not a duplicate of an existing concept. No sexual content, medical or legal advice, hate, real named people, or hot-button politics.
- Spread: 12+ topics, about 40% India-flavoured, difficulty about 25% / 45% / 30% (1 / 2 / 3).
- 1 to 3 sentences; a spot-the-flaw prompt may quote one line. Fields: title, prompt, type, topic, difficulty, audience.

Checked automatically by `npm run validate:challenges` (fields, unique titles and slugs, difficulty 1 to 3, allowed types, 8 to 70 words, and a SHA-256 lock on the original 40).

## Verified facts used in challenges
- Seasons come from Earth's axial tilt, not distance. Earth is closest to the Sun (perihelion) in early January, during northern winter. https://spaceplace.nasa.gov/seasons/en/
- Leap years: every year divisible by 4, except century years, which are leap years only if divisible by 400 (Gregorian reform). https://www.grc.nasa.gov/WWW/K-12/Math/Calendar/tsld026.htm
- The Great Wall is not visible from the Moon with the naked eye, and it is hard to see even from low Earth orbit. https://www.scientificamerican.com/article/is-chinas-great-wall-visible-from-space/
- Lightning can and does strike the same place more than once (tall structures are hit many times a year), and an isolated tree is a dangerous shelter. https://m.csmonitor.com/Science/2013/1031/10-common-scientific-misconceptions/Lightning-never-strikes-the-same-place-twice and https://sciencenotes.org/can-lightning-strike-the-same-place-twice/
- "We only use 10% of our brain" is a myth: brain imaging finds no unused regions. https://www.scientificamerican.com/article/do-we-really-use-only-10/
- Washing with soap removes far more germs than rinsing with water alone; lathering and scrubbing lift germs off skin. https://www.cdc.gov/clean-hands/faq/index.html

## Formats drawn on
- Curse of knowledge: in Newton's 1990 Stanford "tappers and listeners" study, tappers expected about half of their songs to be guessed; listeners got about 2.5%. https://bps.org.uk/psychologist/cursed-knowledge
- Answer first: Barbara Minto's Pyramid Principle leads with the main point, then grouped support. https://www.betterup.com/blog/minto-pyramid
- Feynman technique, teach-back and Fermi estimation are well-established teaching formats. They were not re-checked on the web in this pass (search budget); no challenge depends on a specific claim about them.

Estimate challenges contain no factual numbers: the person supplies and justifies their own assumptions.
