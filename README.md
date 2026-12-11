# model-license-checker

Read a model's local files and report what its licence says about commercial use, attribution, user limits, regional limits and use restrictions, with the exact clause quoted.

> **Not legal advice.** model-license-checker quotes licence text to help you read it. It can be wrong, and licences change. The full licence text, and a lawyer if you need one, decide what you may do.

```text
$ model-license-checker check tests/fixtures/research-3b --use commercial
Not legal advice. This report quotes licence text to help you read it; the full licence and your lawyer decide.

Model: research-3b
Path: tests/fixtures/research-3b
Licence: Qwen RESEARCH LICENSE AGREEMENT (qwen-research)
  Text: https://huggingface.co/Qwen/Qwen2.5-3B-Instruct/blob/main/LICENSE
  Found in: LICENSE (text: Qwen RESEARCH LICENSE AGREEMENT); README.md (license_name:
  qwen-research)

Commercial use: NO
  Not allowed. Research or evaluation only; commercial use needs a separate licence.
  § 2.a: "FOR NON-COMMERCIAL PURPOSES ONLY"
    https://huggingface.co/Qwen/Qwen2.5-3B-Instruct/blob/main/LICENSE
  § 1.i: "Non-Commercial" shall mean for research or evaluation purposes only.
    https://huggingface.co/Qwen/Qwen2.5-3B-Instruct/blob/main/LICENSE
  § 2.b: "If you are commercially using the Materials, you shall request a license from
  us."
    https://huggingface.co/Qwen/Qwen2.5-3B-Instruct/blob/main/LICENSE
Attribution: REQUIRED
  Give recipients the licence, keep the NOTICE text; a model trained with it must show
  "Built with Qwen" or "Improved using Qwen".
  § 3.c: "Qwen is licensed under the Qwen RESEARCH LICENSE AGREEMENT, Copyright (c)
  Alibaba Cloud. All Rights Reserved."
    https://huggingface.co/Qwen/Qwen2.5-3B-Instruct/blob/main/LICENSE
  § 4.b: "you shall prominently display “Built with Qwen” or “Improved using Qwen” in
  the related product documentation."
    https://huggingface.co/Qwen/Qwen2.5-3B-Instruct/blob/main/LICENSE
User-count limit: NONE STATED
  Nothing about this in the licence text.
Regional limits: NONE STATED
  Nothing about this in the licence text.
Use restrictions: NONE STATED
  No list of prohibited uses in the licence text apart from the non-commercial limit.
Other conditions: NONE STATED
  Nothing about this in the licence text.

Note: Built from example-org/tiny-base-3b. The base model's licence may also apply; this
tool does not follow it. Check it separately.

For your situation (commercial use):
  BLOCKED Commercial use is not allowed by this licence.
  CHECK   Built from example-org/tiny-base-3b, whose licence this tool does not check.
          It may add conditions; read it.

Licence quotes checked against the official texts on 2026-12-11. Licences change: follow the links.
Result: the licence blocks the situation you described (exit 1).
```

The model in this example is a made-up test folder from [tests/fixtures](tests/fixtures). It has a `README.md` model card and a `LICENSE` file. The card names a base model from a publisher the tool does not know, so the report adds a note and a `CHECK` line for it.

## Why model-license-checker

"Open" model weights come under very different terms. Some use Apache-2.0 or MIT. Others use custom licences with conditions that are easy to miss:

- **User-count thresholds.** The Llama licences need a separate licence above 700 million monthly active users. The Qwen and Tongyi Qianwen licences need one above 100 million.
- **Regional limits.** The acceptable use policies of Llama 3.2, 3.3 and 4 do not grant the rights for multimodal models to people living in, or companies based in, the European Union.
- **No commercial use at all.** The Qwen RESEARCH licence, the Mistral AI Research and Non-Production licences, and CC-BY-NC-4.0 forbid commercial use.
- **Use restrictions you must pass on.** The Gemma Terms of Use, the DeepSeek License Agreement and the CreativeML Open RAIL licences list prohibited uses, and you must put them in your own terms.
- **Attribution.** For example "Built with Llama", "Built with Qwen", or a NOTICE file.

Even one model family mixes them. Qwen2.5-7B is Apache-2.0, Qwen2.5-3B is non-commercial, and Qwen2.5-72B has a 100-million-user clause.

model-license-checker reads the files that came with a model and answers six questions:

| Question | Possible answers |
|---|---|
| Commercial use | `yes`, `no`, `conditional`, `unknown` |
| Attribution | `required`, `none-stated`, `unknown` |
| User-count limit | `conditional` (with the threshold), `none-stated`, `unknown` |
| Regional limits | `conditional` (with the regions), `none-stated`, `unknown` |
| Use restrictions | `yes`, `none-stated`, `unknown` |
| Other conditions | `yes`, `none-stated`, `unknown` |

Every answer comes with the exact clause, its section number and a link to the official text. When the tool cannot tell, it says `unknown` instead of guessing.

### What it never does

- It never sends anything over the network, unless you pass `--online`.
- It never opens `.env` files, token files, keys or other credential files, even when you name one directly.
- It never downloads or runs a model. Of a GGUF file, it reads only the metadata header.
- It never reports an unknown licence as OK. See [Exit codes](#exit-codes).

## Requirements

- [Node.js](https://nodejs.org/) 22 or newer. There are no other dependencies.
- Git, to clone the repository.

Version 0.1.0. The code is written for Windows, macOS and Linux. The tests pass in CI on Ubuntu, Windows and macOS with Node.js 22 and 24.

## Quick start

The package is not published to npm yet. Run it from a clone:

```bash
git clone --branch v0.1.0 https://github.com/malik7mb7/model-license-checker.git
cd model-license-checker
node src/cli.js check tests/fixtures/apache-7b
```

To use the shorter `model-license-checker` command, link the clone once:

```bash
npm link
model-license-checker check path/to/your-model
```

The examples below use `model-license-checker`. Without `npm link`, write `node src/cli.js` instead. Run the examples from the cloned folder: they use the made-up models in [tests/fixtures](tests/fixtures).

## Usage

```text
model-license-checker check <path>...       a model folder, a file, or a Hugging Face cache folder
model-license-checker check hf:<org/name>   a model in the local Hugging Face cache
model-license-checker explain <licence>     what the tool knows about a licence (e.g. llama3.2)
model-license-checker list                  licences the tool knows
```

### Check a model

Give a model folder or one of its files:

```text
$ model-license-checker check tests/fixtures/apache-7b
Not legal advice. This report quotes licence text to help you read it; the full licence and your lawyer decide.

Model: apache-7b
Path: tests/fixtures/apache-7b
Licence: Apache License 2.0 (apache-2.0)
  Text: https://www.apache.org/licenses/LICENSE-2.0.txt
  Found in: LICENSE (text: Apache License 2.0); README.md (license: apache-2.0)

Commercial use: YES
  Allowed. The grant has no commercial limit.
  § 2: "each Contributor hereby grants to You a perpetual, worldwide, non-exclusive,
  no-charge, royalty-free, irrevocable copyright license to reproduce, prepare
  Derivative Works of, publicly display, publicly perform, sublicense, and distribute
  the Work and such Derivative Works in Source or Object form."
    https://www.apache.org/licenses/LICENSE-2.0.txt
Attribution: REQUIRED
  When you redistribute: include the licence and keep the NOTICE file's attribution
  notices.
  § 4(a): "You must give any other recipients of the Work or Derivative Works a copy of
  this License"
    https://www.apache.org/licenses/LICENSE-2.0.txt
  § 4(d): "If the Work includes a "NOTICE" text file as part of its distribution, then
  any Derivative Works that You distribute must include a readable copy of the
  attribution notices contained within such NOTICE file"
    https://www.apache.org/licenses/LICENSE-2.0.txt
User-count limit: NONE STATED
  Nothing about this in the licence text.
Regional limits: NONE STATED
  Nothing about this in the licence text.
Use restrictions: NONE STATED
  Nothing about this in the licence text.
Other conditions: NONE STATED
  Nothing about this in the licence text.

Licence quotes checked against the official texts on 2026-12-11. Licences change: follow the links.
Result: licence identified (exit 0). Add --use, --users or --region to check your own situation.
```

"Found in" lists every file that named a licence. Here the model card and the `LICENSE` file agree.

### Check your situation

Add `--use`, `--users` and `--region` to check the licence against what you plan to do. The report then ends with a "For your situation" block. Each line is `OK`, `CHECK` (a condition to meet), `BLOCKED` or `UNKNOWN`.

| Option | Values |
|---|---|
| `--use` | `commercial`, `research` or `personal` |
| `--users` | Your monthly active users, for example `50000`, `2.5M` or `800M` |
| `--region` | Where you or your company are based: `EU`, or a two-letter country code such as `DE` or `JO`. EU member states are recognised. |

**User-count threshold.** A Qwen model with 150 million monthly active users:

```text
$ model-license-checker check tests/fixtures/qwen-72b --use commercial --users 150M
...
User-count limit: ABOVE 100,000,000 MONTHLY ACTIVE USERS
  Commercial use with more than 100 million monthly active users needs a separate
  licence.
  § 4: "If you are commercially using the Materials, and your product or service has
  more than 100 million monthly active users, you shall request a license from us."
    https://huggingface.co/Qwen/Qwen2.5-72B-Instruct/blob/main/LICENSE
...
For your situation (commercial use, 150,000,000 monthly active users):
  CHECK   Commercial use is allowed with conditions: Allowed, unless your product or
          service has more than 100 million monthly active users (then you must ask
          Alibaba Cloud first).
  BLOCKED 150,000,000 monthly active users is above the 100,000,000 limit: you must
          request a licence first.

Licence quotes checked against the official texts on 2026-12-11. Licences change: follow the links.
Result: the licence blocks the situation you described (exit 1).
```

The same count with `--use research` gives exit 0, because this limit applies to commercial use only. Without `--use`, the count gives a `CHECK` line instead of `BLOCKED`.

The Llama licences count users on the release date of the model version, not today. So for Llama, a `--users` value above 700 million gives `CHECK`, not `BLOCKED`.

With the Mistral AI Research License or Non-Production License, `--use research` or `--use personal` gives a `CHECK` line. It quotes the licence's own definition of Research Purposes or Non-Production Environment, so you can see whether your use fits.

**Regional limit.** The Llama 3.2 EU limit covers multimodal models only. The tool decides whether a model is multimodal in this order:

- Llama 4 is always multimodal, and Llama 3.3 is always text-only.
- A model name, Hub id or base model that contains `vision`, `-VL`, `llava`, `multimodal` or `omni` is multimodal.
- `config.json` entries such as `vision_config` mark a multimodal model.
- The card's `pipeline_tag` is only a hint.

A vision model, used by a company in Germany:

```text
$ model-license-checker check tests/fixtures/vision-11b --use commercial --region DE
...
Regional limits: EU (multimodal models)
  Multimodal models are not licensed to people living in, or companies based in, the
  European Union. End users of a product that contains the model are not affected.
  This model: multimodal.
  § Acceptable Use Policy: "With respect to any multimodal models included in Llama 3.2,
  the rights granted under Section 1(a) of the Llama 3.2 Community License Agreement are
  not being granted to you if you are an individual domiciled in, or a company with a
  principal place of business in, the European Union. This restriction does not apply to
  end users of a product or service that incorporates any such multimodal models."
    https://github.com/meta-llama/llama-models/blob/main/models/llama3_2/USE_POLICY.md
...
Note: The Hugging Face repo is gated: users must accept terms before download. Those
terms may add conditions not covered here.
Note: The gate is set to refuse users in the European Union (extra_gated_eu_disallowed).
  Gate text: "You agree to the Llama 3.2 Community License before downloading."

For your situation (commercial use, region DE):
  CHECK   Commercial use is allowed with conditions: Allowed, unless your products had
          more than 700 million monthly active users on the release date (then you must
          ask Meta first).
  CHECK   Check your monthly active users: above 700,000,000 you need a separate
          licence.
  BLOCKED This is a multimodal model and you are in the EU: the licence does not grant
          you the rights (end users of a product that contains it are not affected).
  CHECK   The Hugging Face gate refuses downloads from the EU for this repo.

Licence quotes checked against the official texts on 2026-12-11. Licences change: follow the links.
Result: the licence blocks the situation you described (exit 1).
```

A text-only model under the same licence is not affected:

```text
$ model-license-checker check tests/fixtures/text-1b --use commercial --region DE
...
For your situation (commercial use, region DE):
  CHECK   Commercial use is allowed with conditions: Allowed, unless your products had
          more than 700 million monthly active users on the release date (then you must
          ask Meta first).
  CHECK   Check your monthly active users: above 700,000,000 you need a separate
          licence.
  OK      The EU limit covers multimodal models only, and this model's files describe a
          text-only model.

Licence quotes checked against the official texts on 2026-12-11. Licences change: follow the links.
Result: licence identified; 2 conditions above need your own check (exit 0).
```

If the files do not show whether the model is multimodal, the line is `UNKNOWN` and the exit code is 3.

`CHECK` lines do not change the exit code. They are conditions that you must meet yourself, and the last line counts them.

### When the answer is unknown

The tool says `unknown` when no licence is found, when the licence is not one it knows, or when the files disagree. It also says `unknown` when any source names a licence it does not know, or when any file could not be read (for example a refused link, a secret file or a file that is too large). This holds even when another source names a known licence, because the missing source may say something else.

A model card that says Apache-2.0, next to a `LICENSE` file that holds the Llama 3.1 licence:

```text
$ model-license-checker check tests/fixtures/conflict
Not legal advice. This report quotes licence text to help you read it; the full licence and your lawyer decide.

Model: conflict
Path: tests/fixtures/conflict
Licence: CONFLICT
  The sources name different licences: LICENSE (text) says llama3.1; README.md (license)
  says apache-2.0.
  Found in: LICENSE (text: Llama 3.1 Community License Agreement); README.md (license:
  apache-2.0)

Commercial use: UNKNOWN
  The sources disagree about the licence.
Attribution: UNKNOWN
  The sources disagree about the licence.
User-count limit: UNKNOWN
  The sources disagree about the licence.
Regional limits: UNKNOWN
  The sources disagree about the licence.
Use restrictions: UNKNOWN
  The sources disagree about the licence.
Other conditions: UNKNOWN
  The sources disagree about the licence.

Licence quotes checked against the official texts on 2026-12-11. Licences change: follow the links.
Result: unknown or conflicting licence information. Unknown is not OK: check by hand (exit 3).
```

A custom licence (`license: other` with a name the tool does not know) is reported the same way, with the link that the model card gives:

```text
$ model-license-checker check tests/fixtures/custom
...
Licence: UNKNOWN
  The licence is not one this tool knows: README.md (license_name):
  "acme-model-license".
  Link given by the model: https://example.com/acme-license
  Found in: README.md (license_name: acme-model-license)
...
Result: unknown or conflicting licence information. Unknown is not OK: check by hand (exit 3).
```

### Check several models

Give several paths. Each model gets its own report, and the exit code covers all of them:

```bash
model-license-checker check tests/fixtures/deepseek-like tests/fixtures/nc-model tests/fixtures/mrl-link --use commercial
```

A path that does not exist does not stop the run. It is named on stderr and reported as `unknown`. If every path is missing, the exit code is 2.

A Hugging Face cache folder (`models--org--name`), or a whole cache folder, is checked model by model. `hf:org/name` looks the model up in the local cache. The default cache is `$HF_HUB_CACHE`, then `$HUGGINGFACE_HUB_CACHE` (the older name), then `$HF_HOME/hub`, then `~/.cache/huggingface/hub`. Use `--cache-dir` to name another one. This example uses a made-up cache in [tests/fixtures/hf-cache](tests/fixtures/hf-cache):

```text
$ model-license-checker check hf:example-org/tiny-chat --cache-dir tests/fixtures/hf-cache --use commercial
Not legal advice. This report quotes licence text to help you read it; the full licence and your lawyer decide.

Model: example-org/tiny-chat
Path: hf:example-org/tiny-chat
Licence: Gemma Terms of Use (gemma)
  Text: https://ai.google.dev/gemma/terms
  Use policy: https://ai.google.dev/gemma/prohibited_use_policy
  Found in: README.md (license: gemma)
...
Note: Gemma 4 models are released under Apache-2.0, not these terms.

For your situation (commercial use):
  OK      Commercial use is allowed by the licence text; the other conditions above
          still apply.

Licence quotes checked against the official texts on 2026-12-11. Licences change: follow the links.
Result: licence identified; nothing found that blocks the situation you described (exit 0).
```

The cache uses the snapshot named in `refs/main` (at most 256 bytes are read). Without `refs/main`, it uses the newest snapshot and says so in a note.

### Explain a licence

`explain` shows what the tool knows about one licence, without a model:

```bash
model-license-checker explain llama3.2
model-license-checker explain gemma
```

For a licence that is recognised by name only, every answer is `unknown` and the exit code is 3.

## Exit codes

| Code | Meaning |
|---|---|
| 0 | The licence was identified, and nothing blocks the situation you gave. Without `--use`, `--users` or `--region`, 0 means only that the licence was identified. |
| 1 | The licence blocks the situation you gave. For example `--use commercial` with a non-commercial licence, `--use commercial` with `--users` above the Qwen or Tongyi Qianwen threshold, or the EU limit for a multimodal model. |
| 2 | Usage error. For example an unknown option, a bad `--use` value, or only paths that do not exist. |
| 3 | The licence is unknown, the sources disagree, a file could not be read, a missing path was given, or a known base model uses another licence. Unknown is not OK: check by hand. |

1 wins over 3, and 3 wins over 0. For one model, a licence that is not identified gives 3; once it is identified, a `BLOCKED` line gives 1 even when another line is `UNKNOWN`. When you check several models, the same order applies to the whole run: a run that has one blocked model and one unknown model exits with 1, so read every report.

## Supported licences

`list` shows the licences the tool knows:

```text
$ model-license-checker list
Licences with checked clauses (quotes verified 2026-12-11):
  apache-2.0                           Apache License 2.0
  mit                                  MIT License
  cc-by-nc-4.0                         Creative Commons Attribution-NonCommercial 4.0 International
  llama2                               Llama 2 Community License Agreement
  llama3                               Meta Llama 3 Community License Agreement
  llama3.1                             Llama 3.1 Community License Agreement
  llama3.2                             Llama 3.2 Community License Agreement
  llama3.3                             Llama 3.3 Community License Agreement
  llama4                               Llama 4 Community License Agreement
  gemma                                Gemma Terms of Use
  qwen                                 Qwen LICENSE AGREEMENT
  qwen-research                        Qwen RESEARCH LICENSE AGREEMENT
  tongyi-qianwen                       Tongyi Qianwen LICENSE AGREEMENT
  mrl                                  Mistral AI Research License
  mnpl                                 Mistral AI Non-Production License
  deepseek                             DeepSeek License Agreement 1.0
  creativeml-openrail-m                CreativeML Open RAIL-M
  openrail++                           CreativeML Open RAIL++-M

Recognised by name only (every answer is "unknown"; read the text):
  openrail                             OpenRAIL licence family
  bigscience-openrail-m                BigScience OpenRAIL-M
  bigscience-bloom-rail-1.0            BigScience BLOOM RAIL 1.0
  bigcode-openrail-m                   BigCode Open RAIL-M v1
  cc-by-4.0                            Creative Commons Attribution 4.0
  cc-by-sa-4.0                         Creative Commons Attribution Share Alike 4.0
  cc-by-nc-sa-4.0                      Creative Commons Attribution Non Commercial Share Alike 4.0
  cc-by-nc-nd-4.0                      Creative Commons Attribution Non Commercial No Derivatives 4.0
  cc0-1.0                              Creative Commons Zero v1.0 Universal
  bsd-3-clause                         BSD 3-clause licence
  gpl-3.0                              GNU General Public License v3.0
  agpl-3.0                             GNU Affero General Public License v3.0
  grok2-community                      Grok 2 Community License Agreement
  fair-noncommercial-research-license  FAIR Noncommercial Research License
  deepfloyd-if-license                 DeepFloyd IF Research License Agreement
  apple-amlr                           Apple Model License for Research
  intel-research                       Intel Research Use License Agreement
  h-research                           H Research License
  openmdw-1.0                          Open Model, Data & Weights License Agreement
  openmdw-1.1                          Open Model, Data & Weights License Agreement v1.1
```

- **Checked clauses.** Each quote in [src/licences.js](src/licences.js) was compared word for word with the official text on 2026-12-11.
- **Recognised by name only.** The tool knows the name and the official link, but has no checked copy of the text. Every answer is `unknown`, and the exit code is 3.

Some models moved to standard licences. The Gemma 4, Qwen3, Mistral 7B and Mixtral cards say `apache-2.0`, and DeepSeek-R1 and DeepSeek-V3-0324 say `mit`. The tool reports what the files say.

## Files it reads

In a model folder, the tool opens only files with these names. Subfolders are not searched.

| File | What is used | Size limit |
|---|---|---|
| `README.md` (model card) | The YAML front matter: `license`, `license_name`, `license_link`, `base_model`, `pipeline_tag`, `gated` and `extra_gated_*`. A key given twice is noted, and every `license`, `license_name` and `license_link` value counts (two different licences give a conflict). Quoted keys, values on the next line, block values and lists are read. A licence key that cannot be read as text, such as an empty value, a map, `License` or `licence`, makes the result `unknown`. | 1 MB |
| `LICENSE`, `LICENCE`, `LICENSE-MODEL`, `MODEL_LICENSE` and their `.txt` and `.md` forms | The licence title and text. See [How LICENSE text is matched](#how-license-text-is-matched). | 512 KB |
| `USE_POLICY.md`, `ACCEPTABLE_USE_POLICY.md`, `PROHIBITED_USE_POLICY.md`, `NOTICE` | Policy and notice text | 512 KB |
| `config.json` | Signs of a multimodal model, such as `vision_config` | 1 MB |
| `Modelfile` (Ollama) | The `LICENSE` instruction | 256 KB |
| `*.gguf` | The `general.license`, `general.license.name` and `general.license.link` metadata. Only the header is read. In a folder with more than 20 `.gguf` files, only the first 20 by name are read, and a note says how many were skipped. | 64 MB of header |
| A `.json` file you name | A saved answer from the Hub API (`/api/models/<id>`) | 5 MB |

`LICENSE-CODE` is skipped, because it covers code, not weights.

Some rules always apply:

- **Secrets are never opened.** `.env` files, `.netrc`, `.npmrc`, `.pypirc`, `token`, `stored_tokens`, `credentials.json`, `*.pem`, `*.key`, `*.p12`, `*.pfx` and SSH keys are skipped in folders and refused when named directly. So is any file whose name contains the word `token`, `secret(s)`, `credential(s)`, `password(s)`, `passwd`, `api_key`, `access_key` or `private_key`, written with `_`, `-` or `.` (for example `hf_token.txt` or `api-key.json`). A link whose target is a secret file, such as `LICENSE` pointing to `.env`, is refused too.
- **Links stay inside the model.** A file that links outside the model folder is not read. The only exception is the Hugging Face cache, where snapshot files link into the same repo's `blobs/` folder.
- **A model card is a claim, not proof.** Many cards declare no licence, or a wrong one. That is why the tool compares the card with the `LICENSE` file and reports a conflict when they disagree.

### How LICENSE text is matched

A `LICENSE` file counts as a known licence only if it has the licence title and every clause the tool quotes, word for word. Markdown marks, quote styles and spacing are ignored. The file must not add non-commercial or similar wording, such as "research purposes only", "used only by", "for-profit", "academic use only" or "requires a paid licence". For Apache 2.0, nothing may follow the appendix at the end of the official text. For MIT, nothing may be added beyond the standard MIT text and copyright lines. Added terms in other words can still pass: read a LICENSE file that is longer than the official text.

- A title with missing or changed clauses gives `unknown`.
- A title with extra non-commercial words, such as a Commons Clause or "MIT License (Non-Commercial)", gives `unknown`.
- Two licence titles in one text, or a title that disagrees with the model card, give a conflict.

The tool never prints the text of a file it does not recognise. The report shows `text not recognised` or `text not accepted: <reason>` instead.

## Privacy and --online

By default, nothing leaves your computer.

With `--online`, and only for `hf:org/name` targets, the tool sends one read-only `GET` request to `https://huggingface.co/api/models/<org>/<name>`. This shows Hugging Face the model name you asked about. The request has no token, no cookies and no other credentials, so the tool cannot read private models. The tool reads the public metadata (licence fields, gate settings, `pipeline_tag`) and adds it to the local files. Redirects are not followed. The answer is read as a stream and dropped as soon as it passes 5 MB.

```bash
model-license-checker check hf:org/name --online
```

To keep the tool offline, save the Hub API answer yourself, for example from a browser, and check the saved file:

```bash
model-license-checker check tests/fixtures/hub-api/example-org__chat-72b.json
```

## Options

| Option | Default | What it does |
|---|---|---|
| `--use <kind>` | | Your use: `commercial`, `research` or `personal`. |
| `--users <n>` | | Your monthly active users, for example `50000`, `2.5M` or `800M`. |
| `--region <code>` | | Where you or your company are based: `EU` or a two-letter country code. |
| `--online` | off | For `hf:org/name`, also reads the Hub's public metadata. One `GET`, no token. |
| `--cache-dir <dir>` | `$HF_HUB_CACHE`, `$HUGGINGFACE_HUB_CACHE`, `$HF_HOME/hub` or `~/.cache/huggingface/hub`, in that order | Hugging Face hub cache for `hf:` targets. |
| `--timeout <ms>` | `15000` | Time limit for `--online`. |
| `--json` | off | Prints JSON instead of text. |
| `-h`, `--help` | | Shows the help text. |
| `-v`, `--version` | | Shows the version. |

Options with a value also accept the `--option=value` form.

## JSON output

`--json` prints the full report. Exit codes are the same as for text output.

```text
$ model-license-checker check tests/fixtures/research-3b --use commercial --json
```

```json
{
  "tool": "model-license-checker",
  "version": "0.1.0",
  "disclaimer": "Not legal advice. This report quotes licence text to help you read it; the full licence and your lawyer decide.",
  "verified": "2026-12-11",
  "exitCode": 1,
  "reports": [
    {
      "model": "research-3b",
      "path": "tests/fixtures/research-3b",
      "status": "identified",
      "reasons": [],
      "licence": {
        "id": "qwen-research",
        "name": "Qwen RESEARCH LICENSE AGREEMENT",
        "url": "https://huggingface.co/Qwen/Qwen2.5-3B-Instruct/blob/main/LICENSE",
        "checked": true,
        "policy": null
      },
      "links": [
        "https://example.com/LICENSE"
      ],
      "sources": [
        {
          "file": "LICENSE",
          "type": "licence-file"
        },
        {
          "file": "README.md",
          "type": "card"
        }
      ],
      "claims": [
        {
          "source": "LICENSE",
          "field": "text",
          "value": "Qwen RESEARCH LICENSE AGREEMENT",
          "licence": "qwen-research"
        },
        {
          "source": "README.md",
          "field": "license_name",
          "value": "qwen-research",
          "licence": "qwen-research"
        }
      ],
      "facts": {
        "commercial": {
          "answer": "no",
          "summary": "Not allowed. Research or evaluation only; commercial use needs a separate licence.",
          "clauses": [
            {
              "section": "2.a",
              "quote": "FOR NON-COMMERCIAL PURPOSES ONLY",
              "url": "https://huggingface.co/Qwen/Qwen2.5-3B-Instruct/blob/main/LICENSE"
            },
...
          ]
        },
...
      },
      "multimodal": false,
      "gated": null,
      "baseModels": [
        "example-org/tiny-base-3b"
      ],
      "baseLicences": [
        {
          "name": "example-org/tiny-base-3b",
          "licence": null
        }
      ],
      "notes": [
        "Built from example-org/tiny-base-3b. The base model's licence may also apply; this tool does not follow it. Check it separately."
      ],
      "context": {
        "use": "commercial",
        "region": null,
        "users": null
      },
      "verdicts": [
        {
          "topic": "commercial",
          "result": "blocked",
          "text": "Commercial use is not allowed by this licence."
        },
        {
          "topic": "base-model",
          "result": "condition",
          "text": "Built from example-org/tiny-base-3b, whose licence this tool does not check. It may add conditions; read it."
        }
      ],
      "exitCode": 1
    }
  ]
}
```

The main fields of each report:

| Field | Meaning |
|---|---|
| `status` | `identified`, `unknown` or `conflict` |
| `licence` | The licence found, with `checked: false` for licences recognised by name only. `null` when unknown. |
| `claims` | Every licence statement found, with the file and field it came from |
| `facts` | One entry per question (`commercial`, `attribution`, `users`, `regions`, `restrictions`, `other`), each with `answer`, `summary` and `clauses` |
| `verdicts` | The "For your situation" lines: `ok`, `condition`, `blocked` or `unknown` |
| `baseModels`, `gated`, `notes` | Base models named in the card, gate settings and other notes |
| `baseLicences` | One entry per base model: `{ name, licence }`, where `licence` is the licence id the tool knows for that base, or `null` |

## Library API

The same checks are available from JavaScript. Types are in [src/index.d.ts](src/index.d.ts). Import from the `src/index.js` file of your clone:

```js
import { checkPath, exitCodeFor } from "./model-license-checker/src/index.js";

const reports = checkPath("./model-license-checker/tests/fixtures/vision-11b", { use: "commercial", region: "DE" });

for (const r of reports) {
  console.log(r.model, r.status, r.licence?.id);
  console.log("commercial:", r.facts.commercial.answer, "| regions:", r.facts.regions.answer);
  for (const v of r.verdicts) console.log(v.result, v.topic);
}
console.log("exit code:", exitCodeFor(reports));
```

Output:

```text
vision-11b identified llama3.2
commercial: conditional | regions: conditional
condition commercial
condition users
blocked regions
condition regions
exit code: 1
```

`checkPath` reads local files only. `checkPath` and `analyze` throw a `TypeError` for a bad context: a `use` that is not `commercial`, `research` or `personal` (casing is ignored), `users` that is not a whole non-negative number, or a `region` that is not two letters or `EU`.

The module also exports `analyze`, `explain`, `findLicence`, `identifyText`, `classifyText`, `baseLicence`, `normaliseContext`, `findTargets`, `readSources`, `readGgufGeneral`, `splitFrontMatter`, `fetchHubInfo`, `formatText`, `LICENCES`, `RECOGNISED`, `DISCLAIMER` and `VERSION`.

## Limits

- **Not legal advice.** The tool quotes clauses and points to the official texts. It does not decide what you may do.
- **Licences change.** The quotes were checked against the official texts on 2026-12-11. A licence published or changed after that date may say something else. Follow the links.
- **Base model files are not read.** The tool knows the licence of some base models from the repo name alone: `meta-llama` Llama 2, 3, 3.1, 3.2, 3.3 and 4, `google` Gemma 1 to 3 (Gemma Terms of Use) and `google` gemma-4 (Apache-2.0). If that licence differs from the model's, it is a note, or an `UNKNOWN` line (exit 3) when you give `--use`, `--users` or `--region`. A base model from any other publisher gives a note, or a `CHECK` line when you give your situation.
- **Hugging Face gate terms are not read.** A gated repo can add terms before download. The report notes the gate, but those terms are not covered.
- **Only the licences listed above.** Other licences are reported as `unknown`.
- **Free text is not interpreted.** A GGUF file or Modelfile that holds only free text, without a known licence title, gives `unknown`. A `LICENSE` file must match the known text closely; see [How LICENSE text is matched](#how-license-text-is-matched).
- **Model weights only.** Dataset licences and the licences of code in the same repository are out of scope.
- **Multimodal detection is a heuristic.** Llama 4 counts as multimodal and Llama 3.3 as text-only. Otherwise the tool reads the model and base-model names, a few `config.json` keys and `pipeline_tag`. When none of them says anything, the EU answer is `unknown`.

## FAQ

### Is a model card's `license:` field enough?

No. Many cards declare no licence, or one that does not match the `LICENSE` file. The tool reads both and reports a conflict when they disagree. Even when they agree, read the licence itself before you rely on it.

### How does it differ from other tools?

Other tools cover parts of the same ground. Choose by what you need.

| Tool | Approach |
|---|---|
| model-license-checker | Node.js, no dependencies. Reads local model files (model folders, Hugging Face cache, GGUF, Modelfile). Quotes the clause for every answer, compares the card with the `LICENSE` file, and checks your own use, user count and region. Reports `unknown` instead of guessing. |
| [weight-audit](https://pypi.org/project/weight-audit/) | Python. Scans a list of Hugging Face model IDs against a curated offline database of model families. |
| [license-compliance-checker](https://pypi.org/project/license-compliance-checker/) | Python. A broad scanner for dependency and model licences, with RAIL detection and EU AI Act mapping. |
| [AI Model License Lint](https://hub.docker.com/r/getreadystack/ai-model-license-lint) | A Docker image that finds model IDs in code. Parts appear to be paid. |
| `huggingface_hub` `ModelCard` | Reads model card metadata in Python, without interpreting the licence. |

model-license-checker is not the only tool of its kind. Its focus is the files you already have on disk, with the exact clause behind each answer.

### Does it send my model files anywhere?

No. Without `--online`, it makes no network requests at all. With `--online`, it sends only the model name to the Hugging Face Hub API. See [Privacy and --online](#privacy-and---online).

### Why did a run end with exit code 3?

The licence is unknown, recognised by name only, or the files disagree. A file that could not be read, or a known base model under another licence, also gives 3. Read the reasons under "Licence:" in the report, then read the licence text by hand.

### Why is a `CHECK` line not a failure?

A `CHECK` line is a condition that the tool cannot verify for you, such as attribution or a user-count limit when you did not give `--users`. You must meet it yourself.

## Contributing

Bug reports and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before you start, and see [CHANGELOG.md](CHANGELOG.md) for what changed. For security problems, follow [SECURITY.md](SECURITY.md).

To add or update a licence, quote the official text word for word in [src/licences.js](src/licences.js), with the section number and the link. The tests use made-up model folders and block every network request:

```bash
npm test
```

## License

MIT. See [LICENSE](LICENSE).

Made by [malik7mb7](https://malik7mb7.com/en/).
