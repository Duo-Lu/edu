# Correcting or adding something

The most useful help is a correction. Open an issue or a pull request, and say where the mistake is and which slide, paper or page shows the right version.

## Rules for the text

1. **True to the source.** Every fact in a study guide comes from the lecture's slides, a handout or a page that is linked. Work out every number again before you change it.
2. **Your own words.** Do not copy sentences from slides or handouts. Names, commands and formulas are fine.
3. **No solutions.** The assignments belong to courses that are taught again each year. Hints and checks are welcome. Solution code and answers to graded questions are not.
4. **Plain English.** Short sentences and common words, because many readers have another first language. No em dashes.
5. **Any reader.** Do not assume a university, a GPU or a job in AI. Name the cost of anything that is not free.

## The files

| File in `content/` | What it holds |
|---|---|
| `lectures.json` | the 31 lectures: week, course, teacher, length, links |
| `lessons/<id>.json` | one study guide: `can` (what you can do afterwards), `why`, `before` (three questions), `watch` (parts of the lecture), `ideas`, `worked` (an example with steps), `traps`, `cost`, `fails`, `quiz` (six questions, `answer` counts from 0), `explain` (open questions with the points of a good answer), `cards`, `read` |
| `hw/hw1.json` to `hw5.json` | the assignments: `money`, `need`, `sessions` (steps, commands, when it is finished), `report`, `rubric`, `stuck`, `stretch` |
| `weeks.json` | title, goal, review questions and a tip for each week |
| `checkpoints.json`, `placement.json` | the test at the end of each part, and the quiz at the start |
| `feeds.json`, `news.json` | the news sources, and the digests that `tools/news.py` collects |
| `site.json` | the addresses of the site and the repository |

The order of the weeks is in `tools/build.py`. Text may use `**bold**` and `` `code` `` and nothing else.

Do not change an `id`. A reader's saved progress points to it.

## Before you send it

Make the change on a branch and open a pull request. Nothing is pushed to `main` directly, apart from the news that the Monday run saves. Each pull request holds one topic and is squashed into one commit.

```bash
python3 tools/check.py content/lessons/*.json content/hw/*.json content/weeks.json content/checkpoints.json content/placement.json
```

```bash
python3 tools/build.py
```

If you changed the page itself, run the browser test too. It takes about a minute.

```bash
npm install --no-save playwright && npx playwright install chromium && node tests/site.cjs
```
