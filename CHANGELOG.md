# Changelog

All notable changes to model-license-checker are listed here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-11

### Added

- `check` command: reads model cards (README.md front matter), LICENSE files, use-policy files, config.json, GGUF metadata, Ollama Modelfiles, saved Hub API JSON, and Hugging Face cache folders.
- Answers for commercial use, attribution, user-count limits, regional limits, use restrictions and other conditions, each with the exact licence clause and a link.
- Checked clauses for Apache-2.0, MIT, CC-BY-NC-4.0, Llama 2, 3, 3.1, 3.2, 3.3 and 4, Gemma Terms of Use, Qwen, Qwen Research, Tongyi Qianwen, Mistral Research and Non-Production licences, DeepSeek License Agreement, CreativeML Open RAIL-M and Open RAIL++-M.
- `--use`, `--users` and `--region` to check your own situation.
- `--online`: optional, read-only lookup of one model's public Hub metadata.
- `explain` and `list` commands, `--json` output, library API with TypeScript types.

### Security

- A LICENSE file counts as a known licence only when it has the title and every checked clause word for word, and adds no non-commercial wording. Modified texts (for example Commons Clause added to MIT) give `unknown`.
- A source that names an unknown licence, or a file that cannot be read, makes the result `unknown` instead of a note.
- Files whose names contain secret-like words (such as `hf_token.txt`), and links whose target is a secret file, are refused. Unrecognised file text is never printed.
- Modelfile and front-matter parsing use no patterns that can take quadratic time.
- `--online` reads the answer as a stream with a 5 MB byte limit.
- The model card reader accepts quoted keys, values on the next line and block values. A licence key that cannot be read as text (an empty value, a map, `License`, `licence`, a list of maps) makes the result `unknown` instead of being skipped.
- A LICENSE file with added terms such as "used only by", "for-profit", "academic use only" or "requires a paid licence", or with text after the Apache appendix, is `unknown`.
- The result line counts the `CHECK` conditions that are still open.
