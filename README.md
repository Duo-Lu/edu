# From tokens to agents

A free 16-week course in how AI models and agents work: **https://duo-lu.github.io/from-tokens-to-agents/**

[![The course, one column for each week](site/img/share.png)](https://duo-lu.github.io/from-tokens-to-agents/)

It puts public lectures from Stanford and CMU in one order, and adds what a class normally gives you:

- a plan for every day, which moves when you miss a day or take a break
- a study guide for each of the 31 lectures: what to look for, the main ideas, a worked example, a quiz and open questions
- five assignments, cut into sessions of about an hour, with costs named first
- review cards that come back at growing gaps, and seven small calculators
- a news page that refreshes itself every Monday

There is no account and no tracking. Your progress stays in your browser, and you can save it as a file.

You need Python, basic machine learning (what a neural network, a loss and a gradient are) and about 8 hours a week. Everything is free apart from the GPU time or API credit that some assignments use.

## The 16 weeks

<!-- weeks: written by tools/build.py --readme -->
| Week | Topic | Lectures | Build |
|---|---|---|---|
| 1 | Tokens, memory and compute | [What a language model is, and tokenization](https://www.youtube.com/watch?v=JuoVZkPBiKk) (Stanford CS336, Lecture 1)<br>[Counting memory and compute](https://www.youtube.com/watch?v=kuYAsz7zspQ) (Stanford CS336, Lecture 2) | Build and train a Transformer from scratch |
| 2 | Choices inside a Transformer | [Transformer architecture choices](https://www.youtube.com/watch?v=lVynu4bo1rY) (Stanford CS336, Lecture 3)<br>[Attention alternatives and mixture of experts](https://www.youtube.com/watch?v=cKSwj_qZ8Jg) (Stanford CS336, Lecture 4) | Build and train a Transformer from scratch |
| 3 | How GPUs run a model | [GPUs and TPUs](https://www.youtube.com/watch?v=izZba4UA7iY) (Stanford CS336, Lecture 5)<br>[Kernels and Triton](https://www.youtube.com/watch?v=xnDHaNUvHBg) (Stanford CS336, Lecture 6) | Build and train a Transformer from scratch |
| 4 | Training on many GPUs | [Parallel training: the building blocks](https://www.youtube.com/watch?v=SzpOcwdIL0Y) (Stanford CS336, Lecture 7)<br>[Parallel training: putting it together](https://www.youtube.com/watch?v=6-cXp-aOmdg) (Stanford CS336, Lecture 8) | Build and train a Transformer from scratch |
| 5 | Why generation is slow | [Inference: why generation is slow](https://www.youtube.com/watch?v=EfM546A79aM) (Stanford CS336, Lecture 10)<br>[PagedAttention and vLLM](https://llmsystem.github.io/llmsystem2026fall/slides/llmsys-20-PagedAttention.pdf) (CMU 11-868, Slides 20)<br>[SGLang and prefix reuse](https://llmsystem.github.io/llmsystem2026fall/slides/llmsys-21-sglang_serving.pdf) (CMU 11-868, Slides 21) | Serving lab: measure one vLLM server |
| 6 | Long context, caching and split serving | [Long context and prompt caching](https://www.youtube.com/watch?v=AiwCCvFW1uE) (CMU 11-768, Lecture 3)<br>[Splitting prefill and decode](https://llmsystem.github.io/llmsystem2026fall/slides/llmsys-24-disaggregated_prefill_decode.pdf) (CMU 11-868, Slides 24 and 29)<br>[Sharing the KV cache with LMCache](https://llmsystem.github.io/llmsystem2026fall/slides/llmsys-26-LMCache_junchenjiang.pdf) (CMU 11-868, Slides 26) | Serving lab: measure one vLLM server |
| 7 | Catch up and close open gaps | No new lectures | Build and train a Transformer from scratch |
| 8 | From base model to assistant | [From base model to assistant: SFT and RLHF](https://www.youtube.com/watch?v=2oH6PWPrYFo) (Stanford CS336, Lecture 15)<br>[Supervised fine-tuning for agents](https://www.youtube.com/watch?v=O3HSU0AoILc) (CMU 11-768, Lecture 8) | Train an agent with REINFORCE and GRPO |
| 9 | Learning from rewards | [Reinforcement learning basics](https://www.youtube.com/watch?v=paAcPaaYZGM) (CMU 11-768, Lecture 9)<br>[RL with verifiable rewards](https://www.youtube.com/watch?v=dIFAi87Ws4E) (Stanford CS336, Lecture 16) | Train an agent with REINFORCE and GRPO |
| 10 | Stable and fast reinforcement learning | [Advanced RL algorithms](https://www.youtube.com/watch?v=jKx7_fOZRzg) (CMU 11-768, Lecture 11)<br>[RL systems](https://www.youtube.com/watch?v=dwR6NP9nI-8) (CMU 11-768, Lecture 12) | Train an agent with REINFORCE and GRPO |
| 11 | Run your own RL training | No new lectures | Train an agent with REINFORCE and GRPO |
| 12 | Memory, skills and plans | [Memory and skills](https://www.youtube.com/watch?v=6zigF2a-2Pw) (CMU 11-768, Lecture 4)<br>[Planning and task decomposition](https://www.youtube.com/watch?v=S8v-dR4s29M) (CMU 11-768, Lecture 5) | Build an agent harness and measure it |
| 13 | Coding agents and teams of agents | [Coding agents](https://www.youtube.com/watch?v=1BWeH1oOM7k) (CMU 11-768, Lecture 6)<br>[Multi-agent interaction](https://www.youtube.com/watch?v=t3zeTlQBt3Y) (CMU 11-768, Lecture 18) | Build an agent harness and measure it |
| 14 | Building agents, and search | [Lessons from building OpenHands](https://www.youtube.com/watch?v=VAzZkT68h2Q) (CMU 11-768, Lecture 14)<br>[Search and planning](https://www.youtube.com/watch?v=ynZna2zE-Dk) (CMU 11-768, Lecture 21) | Build an agent harness and measure it |
| 15 | Good data and good benchmarks | [Choosing and checking data](https://www.youtube.com/watch?v=y2cwbmOy12U) (Stanford CS329Z, Lecture 11)<br>[Designing a benchmark](https://www.youtube.com/watch?v=_iVIugwpiUI) (Stanford CS329Z, Lecture 12) | Build a small benchmark, then fool it |
| 16 | Judges, safety and trust | [Using a model as the judge](https://www.youtube.com/watch?v=J61-q-mk9y0) (Stanford CS329Z, Lecture 13)<br>[Agent safety](https://www.youtube.com/watch?v=Mbonnq-PUGM) (CMU 11-768, Lecture 13)<br>[How to trust your agents](https://www.youtube.com/watch?v=Npwta2MZFEk) (CMU 11-768, Lecture 22) | Build a small benchmark, then fool it |
<!-- weeks: written by tools/build.py --readme -->

## Where the content comes from

This is an unofficial study guide. **Stanford and CMU did not make it, check it or approve it.** The lectures belong to their teachers, and this site only links to them:

- [Stanford CS336, Language Modeling from Scratch](https://cs336.stanford.edu)
- [CMU 11-768, AI Agents](https://www.cmu-agents.com/#/schedule)
- [CMU 11-868, LLM Systems](https://llmsystem.github.io/llmsystem2026fall/)
- [Stanford CS329Z, Engineering AI Agents](https://cs329z.stanford.edu)

The guides, quizzes and assignment plans were written by Claude, an AI model, from the public slides and handouts, and then checked against them in a second pass. The videos were not watched. If a guide and a lecture disagree, trust the lecture, and please [open an issue](https://github.com/Duo-Lu/from-tokens-to-agents/issues).

If you take one of these courses for credit, follow its own rules about outside material and AI tools, and do not publish your solutions.

## Run it yourself

Only Python 3.9 or newer is needed. There is nothing to install.

```bash
git clone https://github.com/Duo-Lu/from-tokens-to-agents.git && cd from-tokens-to-agents
```

```bash
python3 tools/build.py && python3 -m http.server -d site 8000
```

Then open http://localhost:8000.

To put your own copy online:

1. Fork the repository.
2. Open the Actions tab of your fork and enable workflows. Enable the workflow "Site" there too, or the weekly news stays off.
3. Under Settings, Pages, choose "GitHub Actions" as the source.
4. Change the two addresses in `content/site.json` and the ones in `site/index.html` and `site/404.html`, and push. The workflow in `.github/workflows/site.yml` builds the site and puts it online.

| Folder | What is in it |
|---|---|
| `content/` | the course text, as JSON |
| `site/` | the web page: plain HTML, CSS and JavaScript, no framework |
| `tools/` | `build.py` makes `site/data/`, `check.py` checks the text, `news.py` collects the weekly news |
| `tests/` | a browser test that walks through every page |

[CONTRIBUTING.md](CONTRIBUTING.md) explains how to correct or add something.

## License

The code is under the [MIT License](LICENSE). The course text in `content/` is under [CC BY 4.0](content/LICENSE.txt). The lectures, slides and handouts that it links to are not part of this repository and keep their own terms. The site uses the Calibri on your own computer if there is one that works. Otherwise it uses Carlito, a free font with the same letter widths, under the SIL Open Font License (`site/fonts/`).
