// What the tool knows about each licence. Every quote below is copied word for word
// from the official text at the given URL (checked on the date in VERIFIED). A topic the
// tool cannot answer from the text is "unknown", never a guess.
//
// Answers per topic:
//   commercial:   yes | no | conditional | unknown
//   attribution:  required | none-stated | unknown
//   users:        conditional (with threshold) | none-stated | unknown
//   regions:      conditional (with limits) | none-stated | unknown
//   restrictions: yes | none-stated | unknown
//   other:        yes | none-stated | unknown

export const VERIFIED = "2026-12-11";

export const TOPICS = ["commercial", "attribution", "users", "regions", "restrictions", "other"];

const c = (section, quote, url) => ({ section, quote, url });
const none = (summary = "Nothing about this in the licence text.") => ({ answer: "none-stated", summary, clauses: [] });

// ---------------------------------------------------------------- permissive

const APACHE_URL = "https://www.apache.org/licenses/LICENSE-2.0.txt";
const MIT_URL = "https://opensource.org/license/mit";

const apache = {
  id: "apache-2.0",
  name: "Apache License 2.0",
  url: APACHE_URL,
  aliases: ["apache-2.0", "apache 2.0", "apache2", "apache-2", "apache license 2.0", "apache license, version 2.0", "apache license version 2.0"],
  text: [/Apache License\s+Version 2\.0, January 2004/i],
  facts: {
    commercial: {
      answer: "yes",
      summary: "Allowed. The grant has no commercial limit.",
      clauses: [c("2", "each Contributor hereby grants to You a perpetual, worldwide, non-exclusive, no-charge, royalty-free, irrevocable copyright license to reproduce, prepare Derivative Works of, publicly display, publicly perform, sublicense, and distribute the Work and such Derivative Works in Source or Object form.", APACHE_URL)],
    },
    attribution: {
      answer: "required",
      summary: "When you redistribute: include the licence and keep the NOTICE file's attribution notices.",
      clauses: [
        c("4(a)", "You must give any other recipients of the Work or Derivative Works a copy of this License", APACHE_URL),
        c("4(d)", "If the Work includes a \"NOTICE\" text file as part of its distribution, then any Derivative Works that You distribute must include a readable copy of the attribution notices contained within such NOTICE file", APACHE_URL),
      ],
    },
    users: none(),
    regions: none(),
    restrictions: none(),
    other: none(),
  },
};

const mit = {
  id: "mit",
  name: "MIT License",
  url: MIT_URL,
  aliases: ["mit", "mit license", "expat"],
  text: [/Permission is hereby granted, free of charge, to any person obtaining a copy/i],
  facts: {
    commercial: {
      answer: "yes",
      summary: "Allowed, including selling copies.",
      clauses: [c("grant", "to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software", MIT_URL)],
    },
    attribution: {
      answer: "required",
      summary: "Keep the copyright and permission notice in copies.",
      clauses: [c("condition", "The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.", MIT_URL)],
    },
    users: none(),
    regions: none(),
    restrictions: none(),
    other: none(),
  },
};

const CC_BY_NC_URL = "https://creativecommons.org/licenses/by-nc/4.0/legalcode";
const ccByNc = {
  id: "cc-by-nc-4.0",
  name: "Creative Commons Attribution-NonCommercial 4.0 International",
  url: CC_BY_NC_URL,
  aliases: ["cc-by-nc-4.0", "cc by-nc 4.0", "cc-by-nc 4.0", "creative commons attribution non commercial 4.0", "attribution-noncommercial 4.0 international"],
  text: [/Attribution-NonCommercial 4\.0 International(?![\s-]*(ShareAlike|NoDerivatives))/i],
  facts: {
    commercial: {
      answer: "no",
      summary: "Not allowed. Use and sharing are for non-commercial purposes only.",
      clauses: [
        c("2(a)(1)(A)", "reproduce and Share the Licensed Material, in whole or in part, for NonCommercial purposes only", CC_BY_NC_URL),
        c("1(i)", "NonCommercial means not primarily intended for or directed towards commercial advantage or monetary compensation.", CC_BY_NC_URL),
      ],
    },
    attribution: {
      answer: "required",
      summary: "When you share it, credit the creator and keep the notices.",
      clauses: [c("3(a)(1)", "If You Share the Licensed Material (including in modified form), You must:", CC_BY_NC_URL)],
    },
    users: none(),
    regions: none(),
    restrictions: none("No use-based restrictions apart from the non-commercial limit."),
    other: none(),
  },
};

// ---------------------------------------------------------------- Llama

const LLAMA_GH = "https://github.com/meta-llama/llama-models/blob/main/models";

function llama({ id, name, dir, textTitle, aliases, aup, built, prefix, notice, noImprove, eu, released, multimodal }) {
  const url = `${LLAMA_GH}/${dir}/LICENSE`;
  const facts = {
    commercial: {
      answer: "conditional",
      summary: "Allowed, unless your products had more than 700 million monthly active users on the release date (then you must ask Meta first).",
      clauses: [
        c("1.a", "You are granted a non-exclusive, worldwide, non-transferable and royalty-free limited license under Meta’s intellectual property or other rights owned by Meta embodied in the Llama Materials to use, reproduce, distribute, copy, create derivative works of, and make modifications to the Llama Materials.", url),
      ],
    },
    attribution: {
      answer: "required",
      summary: built
        ? `When you distribute it or a product that contains it: include the licence, show "${built}", keep the NOTICE text${prefix ? `, and start the name of a distributed model trained with it with "${prefix}"` : ""}.`
        : "When you distribute it: include the licence and keep the NOTICE text.",
      clauses: [
        ...(built ? [c("1.b.i", `prominently display “${built}” on a related website, user interface, blogpost, about page, or product documentation.`, url)] : [c("1.b.i", "you shall provide a copy of this Agreement to such third party.", url)]),
        ...(prefix ? [c("1.b.i", `you shall also include “${prefix}” at the beginning of any such AI model name.`, url)] : []),
        c("1.b.iii", notice, url),
      ],
    },
    users: {
      answer: "conditional",
      threshold: 700_000_000,
      summary: "More than 700 million monthly active users (in the month before the release date): you need a separate licence from Meta.",
      clauses: [c("2", "is greater than 700 million monthly active users in the preceding calendar month, you must request a license from Meta, which Meta may grant to you in its sole discretion", url)],
    },
    regions: eu
      ? {
          answer: "conditional",
          limits: [{ region: "EU", scope: "multimodal" }],
          summary: "Multimodal models are not licensed to people living in, or companies based in, the European Union. End users of a product that contains the model are not affected.",
          clauses: [c("Acceptable Use Policy", eu, aup)],
        }
      : none("Nothing about regions in the licence or its acceptable use policy."),
    restrictions: {
      answer: "yes",
      summary: "The acceptable use policy is part of the licence and lists prohibited uses.",
      clauses: [c("1.b.iv", "adhere to the Acceptable Use Policy for the Llama Materials", url), c("Acceptable Use Policy", "You agree you will not use, or allow others to use,", aup)],
    },
    other: noImprove
      ? {
          answer: "yes",
          summary: "You may not use it or its outputs to improve any other large language model.",
          clauses: [c("1.b.v", noImprove, url)],
        }
      : none(),
  };
  return { id, name, url, released, aliases, text: [textTitle], facts, policy: aup, ...(multimodal ? { multimodal } : {}) };
}

const EU_CLAUSE = (v) => `With respect to any multimodal models included in ${v}, the rights granted under Section 1(a) of the ${v} Community License Agreement are not being granted to you if you are an individual domiciled in, or a company with a principal place of business in, the European Union. This restriction does not apply to end users of a product or service that incorporates any such multimodal models.`;

const llama2 = llama({
  id: "llama2",
  name: "Llama 2 Community License Agreement",
  dir: "llama2",
  released: "2023-07-18",
  textTitle: /LLAMA 2 COMMUNITY LICENSE AGREEMENT/i,
  aliases: ["llama2", "llama-2", "llama 2", "llama 2 community license", "llama 2 community license agreement"],
  aup: "https://github.com/meta-llama/llama-models/blob/main/models/llama2/USE_POLICY.md",
  notice: "\"Llama 2 is licensed under the LLAMA 2 Community License, Copyright (c) Meta Platforms, Inc. All Rights Reserved.\"",
  noImprove: "You will not use the Llama Materials or any output or results of the Llama Materials to improve any other large language model (excluding Llama 2 or derivative works thereof).",
});
llama2.facts.commercial.clauses[0] = c("1.a", "royalty-free limited license under Meta's intellectual property or other rights owned by Meta embodied in the Llama Materials to use, reproduce, distribute, copy, create derivative works of, and make modifications to the Llama Materials.", llama2.url);
llama2.facts.attribution.clauses[0] = c("1.b.i", "If you distribute or make the Llama Materials, or any derivative works thereof, available to a third party, you shall provide a copy of this Agreement to such third party.", llama2.url);

const llama3 = llama({
  id: "llama3",
  name: "Meta Llama 3 Community License Agreement",
  dir: "llama3",
  released: "2024-04-18",
  textTitle: /META LLAMA 3 COMMUNITY LICENSE AGREEMENT/i,
  aliases: ["llama3", "llama-3", "llama 3", "meta llama 3 community license", "meta llama 3 community license agreement"],
  aup: "https://llama.meta.com/llama3/use-policy",
  built: "Built with Meta Llama 3",
  prefix: "Llama 3",
  notice: "“Meta Llama 3 is licensed under the Meta Llama 3 Community License, Copyright © Meta Platforms, Inc. All Rights Reserved.”",
  noImprove: "You will not use the Llama Materials or any output or results of the Llama Materials to improve any other large language model (excluding Meta Llama 3 or derivative works thereof).",
});

const llama31 = llama({
  id: "llama3.1",
  name: "Llama 3.1 Community License Agreement",
  dir: "llama3_1",
  released: "2024-07-23",
  textTitle: /LLAMA 3\.1 COMMUNITY LICENSE AGREEMENT/i,
  aliases: ["llama3.1", "llama-3.1", "llama 3.1", "llama3_1", "llama 3.1 community license", "llama 3.1 community license agreement"],
  aup: "https://github.com/meta-llama/llama-models/blob/main/models/llama3_1/USE_POLICY.md",
  built: "Built with Llama",
  prefix: "Llama",
  notice: "“Llama 3.1 is licensed under the Llama 3.1 Community License, Copyright © Meta Platforms, Inc. All Rights Reserved.”",
});

const llama32 = llama({
  id: "llama3.2",
  name: "Llama 3.2 Community License Agreement",
  dir: "llama3_2",
  released: "2024-09-25",
  textTitle: /LLAMA 3\.2 COMMUNITY LICENSE AGREEMENT/i,
  aliases: ["llama3.2", "llama-3.2", "llama 3.2", "llama3_2", "llama 3.2 community license", "llama 3.2 community license agreement"],
  aup: "https://github.com/meta-llama/llama-models/blob/main/models/llama3_2/USE_POLICY.md",
  built: "Built with Llama",
  prefix: "Llama",
  notice: "“Llama 3.2 is licensed under the Llama 3.2 Community License, Copyright © Meta Platforms, Inc. All Rights Reserved.”",
  eu: EU_CLAUSE("Llama 3.2"),
});

const llama33 = llama({
  id: "llama3.3",
  name: "Llama 3.3 Community License Agreement",
  dir: "llama3_3",
  released: "2024-12-06",
  textTitle: /LLAMA 3\.3 COMMUNITY LICENSE AGREEMENT/i,
  aliases: ["llama3.3", "llama-3.3", "llama 3.3", "llama3_3", "llama 3.3 community license", "llama 3.3 community license agreement"],
  aup: "https://github.com/meta-llama/llama-models/blob/main/models/llama3_3/USE_POLICY.md",
  built: "Built with Llama",
  prefix: "Llama",
  notice: "“Llama 3.3 is licensed under the Llama 3.3 Community License, Copyright © Meta Platforms, Inc. All Rights Reserved.”",
  eu: EU_CLAUSE("Llama 3.3"),
  // Meta released Llama 3.3 as a text-only model (70B Instruct).
  multimodal: "never",
});

const llama4 = llama({
  id: "llama4",
  name: "Llama 4 Community License Agreement",
  dir: "llama4",
  released: "2025-04-05",
  textTitle: /LLAMA 4 COMMUNITY LICENSE AGREEMENT/i,
  aliases: ["llama4", "llama-4", "llama 4", "llama 4 community license", "llama 4 community license agreement"],
  aup: "https://github.com/meta-llama/llama-models/blob/main/models/llama4/USE_POLICY.md",
  built: "Built with Llama",
  prefix: "Llama",
  notice: "“Llama 4 is licensed under the Llama 4 Community License, Copyright © Meta Platforms, Inc. All Rights Reserved.”",
  eu: EU_CLAUSE("Llama 4"),
  // Meta released every Llama 4 model as natively multimodal (text and image input).
  multimodal: "always",
});

// ---------------------------------------------------------------- Gemma

const GEMMA_URL = "https://ai.google.dev/gemma/terms";
const GEMMA_PUP = "https://ai.google.dev/gemma/prohibited_use_policy";
const gemma = {
  id: "gemma",
  name: "Gemma Terms of Use",
  url: GEMMA_URL,
  policy: GEMMA_PUP,
  aliases: ["gemma", "gemma terms of use", "gemma-terms-of-use", "gemma terms"],
  text: [/Gemma Terms of Use/i],
  note: "Gemma 4 models are released under Apache-2.0, not these terms.",
  facts: {
    commercial: {
      answer: "yes",
      summary: "Allowed under the terms; the terms have no commercial limit, but the use restrictions apply.",
      clauses: [c("2.2", "You may use, reproduce, modify, Distribute, perform or display any of the Gemma Services only in accordance with the terms of this Agreement", GEMMA_URL)],
    },
    attribution: {
      answer: "required",
      summary: "When you distribute it: give recipients the terms, mark modified files, and add the NOTICE text (not needed for a hosted service).",
      clauses: [
        c("3.1", "You must provide all third party recipients of Gemma or Model Derivatives a copy of this Agreement.", GEMMA_URL),
        c("3.1", "text file that contains the following notice: \"Gemma is provided under and subject to the Gemma Terms of Use found at gemma.ai/resources/terms\".", GEMMA_URL),
      ],
    },
    users: none(),
    regions: none(),
    restrictions: {
      answer: "yes",
      summary: "The Prohibited Use Policy applies, and you must pass the restrictions on to anyone you distribute to.",
      clauses: [
        c("3.2", "for the restricted uses set forth in the Gemma Prohibited Use Policy at gemma.ai/resources/prohibited_use_policy (\"Prohibited Use Policy\"), which is hereby incorporated by reference into this Agreement", GEMMA_URL),
        c("3.1", "You must include the use restrictions referenced in Section 3.2 as an enforceable provision in any agreement", GEMMA_URL),
      ],
    },
    other: {
      answer: "yes",
      summary: "Google may restrict usage it believes breaks the terms, remotely or otherwise.",
      clauses: [c("3.2", "Google reserves the right to restrict (remotely or otherwise) usage of any of the Gemma Services that Google reasonably believes are in violation of this Agreement.", GEMMA_URL)],
    },
  },
};

// ---------------------------------------------------------------- Qwen

const QWEN_URL = "https://huggingface.co/Qwen/Qwen2.5-72B-Instruct/blob/main/LICENSE";
const QWEN_RESEARCH_URL = "https://huggingface.co/Qwen/Qwen2.5-3B-Instruct/blob/main/LICENSE";
const TONGYI_URL = "https://huggingface.co/Qwen/Qwen2-72B-Instruct/blob/main/LICENSE";

const qwenBuilt = (url, section = "5.b") => c(section, "you shall prominently display “Built with Qwen” or “Improved using Qwen” in the related product documentation.", url);

const qwen = {
  id: "qwen",
  name: "Qwen LICENSE AGREEMENT",
  url: QWEN_URL,
  released: "2024-09-19",
  aliases: ["qwen", "qwen license", "qwen license agreement"],
  text: [/Qwen LICENSE AGREEMENT(?!.{0,40}RESEARCH)/],
  facts: {
    commercial: {
      answer: "conditional",
      summary: "Allowed, unless your product or service has more than 100 million monthly active users (then you must ask Alibaba Cloud first).",
      clauses: [c("4", "If you are commercially using the Materials, and your product or service has more than 100 million monthly active users, you shall request a license from us.", QWEN_URL)],
    },
    attribution: {
      answer: "required",
      summary: "Give recipients the licence, mark changed files, keep the NOTICE text; a model trained with it must show \"Built with Qwen\" or \"Improved using Qwen\".",
      clauses: [c("3.c", "\"Qwen is licensed under the Qwen LICENSE AGREEMENT, Copyright (c) Alibaba Cloud. All Rights Reserved.\"", QWEN_URL), qwenBuilt(QWEN_URL)],
    },
    users: {
      answer: "conditional",
      threshold: 100_000_000,
      summary: "Commercial use with more than 100 million monthly active users needs a separate licence.",
      clauses: [c("4", "If you are commercially using the Materials, and your product or service has more than 100 million monthly active users, you shall request a license from us.", QWEN_URL)],
    },
    regions: none(),
    restrictions: none("No list of prohibited uses in the licence text."),
    other: none(),
  },
};

const qwenResearch = {
  id: "qwen-research",
  name: "Qwen RESEARCH LICENSE AGREEMENT",
  url: QWEN_RESEARCH_URL,
  released: "2024-09-19",
  aliases: ["qwen-research", "qwen research", "qwen research license", "qwen research license agreement"],
  text: [/Qwen RESEARCH LICENSE AGREEMENT/i],
  facts: {
    commercial: {
      answer: "no",
      summary: "Not allowed. Research or evaluation only; commercial use needs a separate licence.",
      clauses: [
        c("2.a", "FOR NON-COMMERCIAL PURPOSES ONLY", QWEN_RESEARCH_URL),
        c("1.i", "\"Non-Commercial\" shall mean for research or evaluation purposes only.", QWEN_RESEARCH_URL),
        c("2.b", "If you are commercially using the Materials, you shall request a license from us.", QWEN_RESEARCH_URL),
      ],
    },
    attribution: {
      answer: "required",
      summary: "Give recipients the licence, keep the NOTICE text; a model trained with it must show \"Built with Qwen\" or \"Improved using Qwen\".",
      clauses: [c("3.c", "\"Qwen is licensed under the Qwen RESEARCH LICENSE AGREEMENT, Copyright (c) Alibaba Cloud. All Rights Reserved.\"", QWEN_RESEARCH_URL), qwenBuilt(QWEN_RESEARCH_URL, "4.b")],
    },
    users: none(),
    regions: none(),
    restrictions: none("No list of prohibited uses in the licence text apart from the non-commercial limit."),
    other: none(),
  },
};

const tongyi = {
  id: "tongyi-qianwen",
  name: "Tongyi Qianwen LICENSE AGREEMENT",
  url: TONGYI_URL,
  released: "2023-08-03",
  aliases: ["tongyi-qianwen", "tongyi qianwen", "tongyi qianwen license agreement"],
  text: [/Tongyi Qianwen LICENSE AGREEMENT/i],
  facts: {
    commercial: {
      answer: "conditional",
      summary: "Allowed, unless your product or service has more than 100 million monthly active users (then you must ask Alibaba Cloud first).",
      clauses: [c("4", "If you are commercially using the Materials, and your product or service has more than 100 million monthly active users, You shall request a license from Us.", TONGYI_URL)],
    },
    attribution: {
      answer: "required",
      summary: "Give recipients the licence, mark changed files, keep the NOTICE text.",
      clauses: [c("3.c", "\"Tongyi Qianwen is licensed under the Tongyi Qianwen LICENSE AGREEMENT, Copyright (c) Alibaba Cloud. All Rights Reserved.\"", TONGYI_URL)],
    },
    users: {
      answer: "conditional",
      threshold: 100_000_000,
      summary: "Commercial use with more than 100 million monthly active users needs a separate licence.",
      clauses: [c("4", "If you are commercially using the Materials, and your product or service has more than 100 million monthly active users, You shall request a license from Us.", TONGYI_URL)],
    },
    regions: none(),
    restrictions: none("No list of prohibited uses in the licence text."),
    other: {
      answer: "yes",
      summary: "You may not use it or its outputs to improve any other large language model.",
      clauses: [c("5.b", "You can not use the Materials or any output therefrom to improve any other large language model (excluding Tongyi Qianwen or derivative works thereof).", TONGYI_URL)],
    },
  },
};

// ---------------------------------------------------------------- Mistral

const MRL_URL = "https://mistral.ai/licenses/MRL-0.1.md";
const MNPL_URL = "https://mistral.ai/licenses/MNPL-0.1.md";

const mrl = {
  id: "mrl",
  name: "Mistral AI Research License",
  url: MRL_URL,
  aliases: ["mrl", "mrl-0.1", "mistral research license", "mistral ai research license"],
  text: [/Mistral AI Research License/i],
  // Research and personal use are still limited: they must fit the licence's own definition.
  limitedUse: {
    summary: "Only for Research Purposes as the licence defines them: no link to any commercial activity or business operation.",
    clauses: [c("Definitions", "that is solely for (a) personal, scientific or academic research, and (b) for non-profit and non-commercial purposes", MRL_URL)],
  },
  facts: {
    commercial: {
      answer: "no",
      summary: "Not allowed. Research purposes only; this excludes company work and anything meant to earn revenue.",
      clauses: [
        c("3.2", "You shall only use the Mistral Models, Derivatives (whether or not created by Mistral AI) and Outputs for Research Purposes.", MRL_URL),
        c("Definitions", "for non-profit and non-commercial purposes, and not directly or indirectly connected to any commercial activities or business operations.", MRL_URL),
      ],
    },
    attribution: {
      answer: "required",
      summary: "Give recipients the licence and keep the NOTICE text.",
      clauses: [c("2.2", "\"Licensed by Mistral AI under the Mistral AI Research License\"", MRL_URL)],
    },
    users: none(),
    regions: none(),
    restrictions: {
      answer: "yes",
      summary: "The research-only limit also covers outputs and derivatives.",
      clauses: [c("4.2", "Any Outputs shall be subject to the restrictions set out in Section 3 of this Agreement.", MRL_URL)],
    },
    other: none(),
  },
};

const mnpl = {
  id: "mnpl",
  name: "Mistral AI Non-Production License",
  url: MNPL_URL,
  aliases: ["mnpl", "mnpl-0.1", "mistral non-production license", "mistral ai non-production license"],
  text: [/Mistral AI Non-Production License/i],
  limitedUse: {
    summary: "Only in Non-Production Environments as the licence defines them: no live use, no revenue, no end users.",
    clauses: [c("Definitions", "means any setting, use case, or application of the Mistral Models or Derivatives that expressly excludes live, real-world conditions, commercial operations, revenue-generating activities, or direct interactions with or impacts on end users", MNPL_URL)],
  },
  facts: {
    commercial: {
      answer: "no",
      summary: "Not allowed. Testing, research, personal or evaluation use in non-production settings only.",
      clauses: [
        c("3.2", "You shall only use the Mistral Models and Derivatives (whether or not created by Mistral AI) for testing, research, Personal, or evaluation purposes in Non-Production Environments;", MNPL_URL),
        c("3.2", "You shall not supply the Mistral Models or Derivatives in the course of a commercial activity, whether in return for payment or free of charge", MNPL_URL),
      ],
    },
    attribution: {
      answer: "required",
      summary: "Give recipients the licence and keep the NOTICE text.",
      clauses: [c("2.2", "“Licensed by Mistral AI under the Mistral AI Non-Production License”", MNPL_URL)],
    },
    users: none(),
    regions: none(),
    restrictions: none("No list of prohibited uses apart from the non-production limit."),
    other: none(),
  },
};

// ---------------------------------------------------------------- RAIL-style (DeepSeek, CreativeML)

function rail({ id, name, url, aliases, text, grantSection, distSection, useSection, remote, remoteBy = "Licensor", otherClauses = [], extra = {} }) {
  return {
    id,
    name,
    url,
    aliases,
    text,
    ...extra,
    facts: {
      commercial: {
        answer: "yes",
        summary: "Allowed; the grant has no commercial limit, but the use-based restrictions apply.",
        clauses: [c(grantSection, "perpetual, worldwide, non-exclusive, no-charge, royalty-free, irrevocable copyright license to reproduce, prepare, publicly display, publicly perform, sublicense, and distribute the Complementary Material, the Model, and Derivatives of the Model.", url), ...(extra.commercialClauses ?? [])],
      },
      attribution: {
        answer: "required",
        summary: "When you distribute it: give recipients the licence, mark changed files, keep the notices.",
        clauses: [c(distSection, "You must retain all copyright, patent, trademark, and attribution notices excluding those notices that do not pertain to any part of the Model, Derivatives of the Model.", url)],
      },
      users: none(),
      regions: none(),
      restrictions: {
        answer: "yes",
        summary: "Attachment A lists prohibited uses. You must put them in your own terms and tell your users.",
        clauses: [
          c(useSection, "The restrictions set forth in Attachment A are considered Use-based restrictions. Therefore You cannot use the Model and the Derivatives of the Model for the specified restricted uses.", url),
          c(distSection, "Use-based restrictions as referenced in paragraph 5 MUST be included as an enforceable provision by You in any type of legal agreement (e.g. a license) governing the use and/or distribution of the Model or Derivatives of the Model", url),
        ],
      },
      other: remote
        ? {
            answer: "yes",
            summary: otherClauses.length ? "The licensor may restrict use remotely if it breaks the licence. Disputes go to the courts and law named in the licence." : "The licensor may restrict use remotely if it breaks the licence.",
            clauses: [c(remote, `${remoteBy} reserves the right to restrict (remotely or otherwise) usage of the Model in violation of this License`, url), ...otherClauses],
          }
        : none(),
    },
  };
}

const DEEPSEEK_URL = "https://github.com/deepseek-ai/DeepSeek-V3/blob/main/LICENSE-MODEL";
const deepseek = rail({
  id: "deepseek",
  name: "DeepSeek License Agreement 1.0",
  url: DEEPSEEK_URL,
  aliases: ["deepseek", "deepseek license", "deepseek license agreement", "deepseek-license"],
  text: [/DEEPSEEK LICENSE AGREEMENT/i],
  grantSection: "2",
  distSection: "4",
  useSection: "5",
  remote: "7",
  remoteBy: "DeepSeek",
  otherClauses: [c("14", "This agreement will be governed and construed under PRC laws without regard to choice of law principles", DEEPSEEK_URL), c("14", "The courts located in the domicile of Hangzhou DeepSeek Artificial Intelligence Fundamental Technology Research Co., Ltd. shall have exclusive jurisdiction of any dispute arising out of this agreement.", DEEPSEEK_URL)],
  extra: {
    note: "DeepSeek-R1 and DeepSeek-V3-0324 are released under MIT, not this agreement.",
    commercialClauses: [c("README", "DeepSeek-V3 series (including Base and Chat) supports commercial use.", "https://github.com/deepseek-ai/DeepSeek-V3#7-license")],
  },
});

const CREATIVEML_URL = "https://raw.githubusercontent.com/CompVis/stable-diffusion/main/LICENSE";
const creativeml = rail({
  id: "creativeml-openrail-m",
  name: "CreativeML Open RAIL-M",
  url: CREATIVEML_URL,
  aliases: ["creativeml-openrail-m", "creativeml openrail-m", "creativeml open rail-m"],
  text: [/CreativeML Open RAIL-M/i],
  grantSection: "2",
  distSection: "4",
  useSection: "5",
  remote: "7",
});

const OPENRAILPP_URL = "https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/blob/main/LICENSE.md";
const openrailpp = rail({
  id: "openrail++",
  name: "CreativeML Open RAIL++-M",
  url: OPENRAILPP_URL,
  aliases: ["openrail++", "openrail++-m", "creativeml open rail++-m", "open rail++-m"],
  text: [/Open RAIL\+\+-M License/i],
  grantSection: "Section II",
  distSection: "Section III",
  useSection: "Section III",
  remote: "Section IV",
});

export const LICENCES = [apache, mit, ccByNc, llama2, llama3, llama31, llama32, llama33, llama4, gemma, qwen, qwenResearch, tongyi, mrl, mnpl, deepseek, creativeml, openrailpp];

// Names the tool recognises but whose text it has not checked: every topic is "unknown".
// Links come from the Hugging Face licence list (https://huggingface.co/docs/hub/repositories-licenses).
export const RECOGNISED = [
  ["openrail", "OpenRAIL licence family", "https://huggingface.co/blog/open_rail"],
  ["bigscience-openrail-m", "BigScience OpenRAIL-M", "https://bigscience.huggingface.co/blog/bigscience-openrail-m"],
  ["bigscience-bloom-rail-1.0", "BigScience BLOOM RAIL 1.0", "https://huggingface.co/spaces/bigscience/license"],
  ["bigcode-openrail-m", "BigCode Open RAIL-M v1", "https://www.bigcode-project.org/docs/pages/bigcode-openrail"],
  ["cc-by-4.0", "Creative Commons Attribution 4.0", "https://creativecommons.org/licenses/by/4.0/legalcode"],
  ["cc-by-sa-4.0", "Creative Commons Attribution Share Alike 4.0", "https://creativecommons.org/licenses/by-sa/4.0/legalcode"],
  ["cc-by-nc-sa-4.0", "Creative Commons Attribution Non Commercial Share Alike 4.0", "https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode"],
  ["cc-by-nc-nd-4.0", "Creative Commons Attribution Non Commercial No Derivatives 4.0", "https://creativecommons.org/licenses/by-nc-nd/4.0/legalcode"],
  ["cc0-1.0", "Creative Commons Zero v1.0 Universal", "https://creativecommons.org/publicdomain/zero/1.0/legalcode"],
  ["bsd-3-clause", "BSD 3-clause licence", "https://opensource.org/license/bsd-3-clause"],
  ["gpl-3.0", "GNU General Public License v3.0", "https://www.gnu.org/licenses/gpl-3.0.txt"],
  ["agpl-3.0", "GNU Affero General Public License v3.0", "https://www.gnu.org/licenses/agpl-3.0.txt"],
  ["grok2-community", "Grok 2 Community License Agreement", "https://huggingface.co/xai-org/grok-2/blob/main/LICENSE"],
  ["fair-noncommercial-research-license", "FAIR Noncommercial Research License", "https://huggingface.co/facebook/fair-noncommercial-research-license/blob/main/LICENSE"],
  ["deepfloyd-if-license", "DeepFloyd IF Research License Agreement", "https://huggingface.co/docs/hub/repositories-licenses"],
  ["apple-amlr", "Apple Model License for Research", "https://huggingface.co/apple/deeplabv3-mobilevit-small/blob/main/LICENSE"],
  ["intel-research", "Intel Research Use License Agreement", "https://huggingface.co/OpenVINO/Llama-3.1-8B-Instruct-FastDraft-150M-int8-ov/blob/main/LICENSE.md"],
  ["h-research", "H Research License", "https://huggingface.co/Hcompany/Holo1-3B/blob/main/LICENSE"],
  ["openmdw-1.0", "Open Model, Data & Weights License Agreement", "https://openmdw.ai/license/1-0/"],
  ["openmdw-1.1", "Open Model, Data & Weights License Agreement v1.1", "https://openmdw.ai/license/1-1/"],
].map(([id, name, url]) => ({ id, name, url, recognisedOnly: true }));

const byKey = new Map();
for (const l of LICENCES) for (const a of [l.id, ...l.aliases]) byKey.set(normKey(a), l);
for (const r of RECOGNISED) if (!byKey.has(normKey(r.id))) byKey.set(normKey(r.id), r);

/** Lowercase, single spaces, no surrounding punctuation. */
export function normKey(s) {
  return String(s ?? "").toLowerCase().replace(/[\s_]+/g, " ").replace(/^[\s"'`]+|[\s"'`.]+$/g, "").trim();
}

/** Find a licence (checked or recognised-only) by an identifier or name; null if unknown. */
export function findLicence(name) {
  const k = normKey(name);
  if (!k) return null;
  return byKey.get(k) ?? byKey.get(k.replace(/ /g, "-")) ?? null;
}

// The standard MIT text (https://opensource.org/license/mit), without the title and copyright line.
const MIT_BODY = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

// Words that take away commercial rights. A licence whose official text allows commercial
// use must not contain them; if it does, the file is a modified licence and is "unknown".
const NON_COMMERCIAL = /non[\s-]?commercial|commons clause|right to sell|not\s+(?:be\s+)?(?:used\s+)?for\s+(?:any\s+)?commercial|commercial\s+use\s+is\s+(?:prohibited|not\s+(?:allowed|permitted))|research\s+(?:purposes?\s+)?only|for\s+research\s+purposes|evaluation\s+purposes\s+only|personal\s+use\s+only|no\s+commercial\s+use|used\s+only\s+by|only\s+for\s+academic|academic\s+(?:use|purposes?)\s+only|for[\s-]profit|requires?\s+a\s+(?:paid|separate|commercial)\s+licen[cs]e/i;

const MAX_TEXT = 512 * 1024;

/** Normalise licence text for comparison: Markdown marks, quote styles and whitespace. */
export function normText(s) {
  return String(s ?? "")
    .replace(/\*\*|__|\\(?=[_\[\]*.])/g, "")
    .replace(/[“”„]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const ORDER = [qwenResearch, qwen, tongyi, llama4, llama33, llama32, llama31, llama3, llama2, gemma, mrl, mnpl, deepseek, openrailpp, creativeml, ccByNc, apache, mit];

/**
 * Classify licence text (a LICENSE file). Returns { licence, ids, problem }:
 * - licence: the checked licence, only if the text names exactly one licence, contains
 *   every checked clause of it word for word, and adds no non-commercial wording
 *   (for MIT: nothing but the standard text and copyright lines);
 * - ids: every licence whose title appears in the text;
 * - problem: why a named licence was not accepted (null when accepted or nothing found).
 */
export function classifyText(text) {
  const full = String(text ?? "").slice(0, MAX_TEXT);
  const ids = ORDER.filter((l) => l.text.some((re) => re.test(full))).map((l) => l.id);
  if (!ids.length) return { licence: null, ids, problem: null };
  if (ids.length > 1) return { licence: null, ids, problem: `the text names several licences (${ids.join(", ")})` };
  const l = ORDER.find((x) => x.id === ids[0]);
  const norm = normText(full);
  const own = Object.values(l.facts).flatMap((f) => f.clauses).filter((c) => c.url === l.url);
  if (own.some((c) => !norm.includes(normText(c.quote)))) return { licence: null, ids, problem: `the text differs from the official ${l.name}: a checked clause is missing or changed` };
  if (l.facts.commercial.answer !== "no" && NON_COMMERCIAL.test(norm)) return { licence: null, ids, problem: `the text adds non-commercial or similar wording to ${l.name}` };
  // Apache: nothing may follow the appendix that ends the official text.
  if (l.id === "apache-2.0" && /END OF TERMS AND CONDITIONS/.test(norm)) {
    const tail = norm.slice(norm.lastIndexOf("END OF TERMS AND CONDITIONS"));
    const end = tail.lastIndexOf("limitations under the License.");
    const after = end === -1 ? tail.slice("END OF TERMS AND CONDITIONS".length) : tail.slice(end + "limitations under the License.".length);
    if (end === -1 ? !/^\s*$/.test(after) && !/^\s*APPENDIX/i.test(after) : after.trim() !== "") return { licence: null, ids, problem: "the LICENSE has text beyond the standard Apache License 2.0; read it" };
  }
  if (l.id === "mit") {
    const body = normText(full.split(/\r?\n/).filter((line) => !/^\s*(?:the\s+)?mit\s+licen[cs]e\s*$/i.test(line) && !/^\s*copyright\b/i.test(line)).join("\n"));
    if (body !== normText(MIT_BODY)) return { licence: null, ids, problem: "the text adds to or changes the standard MIT licence" };
  }
  return { licence: l, ids, problem: null };
}

/** The checked licence a text is, or null (see classifyText). */
export function identifyText(text) {
  return classifyText(text).licence;
}
