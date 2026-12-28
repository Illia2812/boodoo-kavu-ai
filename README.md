# BOODOO KAVU AI
An original coffee recipe development prototype for the US specialty coffee market, based on the project concept of Illia Kudriashov. The code was prepared with AI assistance. It is not a Starbucks product or a source of verified Starbucks recipes.

## One agent
The public `agent-manifest.json` points to `coffee.network.json`. The network defines one LLM agent and one read-only, site-owned recipe guideline tool (not a second agent). The Cognizant Agentic Web runtime loads the published definition and executes tool calls. The browser page offers a drink brief and displays measured draft recipes. Unit conversion and liquid-volume checks run in JavaScript. Physical recipe testing is still necessary.

## Use
Open the published HTTPS GitHub Pages URL in a current WebGPU-capable Chrome browser. Set a drink type, cup size, milk, season and ingredient brief. Select Generate recipe. WebLLM loads model files from public hosts; first use may take minutes and significant memory/bandwidth. No key, subscription or server is required for the default local route. The local adapter uses constrained JSON completions for the small model's tool selection and result formatting.

An optional OpenAI cloud route exists for visitors or compatibility testing who supply their own key; not required for Illia or default operation. The key is in memory only; the provider may charge the key owner. Local mode does not send recipe prompts to an inference provider. Model and library downloads require connectivity. Third-party software/model use is subject to its licensing and terms.

## Publish (browser only)
1. Upload the contents of this archive (including the runtime folder) to the root of the GitHub repository. Do not upload the ZIP itself or enclose the site in an extra folder.
2. Settings → Pages → Deploy from a branch → main → /(root) → Save.
3. Wait for the live Pages link. Verify the manifest and network URLs return JSON.
4. Generate multiple recipes in the live site; test real local inference and recipe quality. Check the official validator before entering the contest. The automated validator expects an off-device model router, which is why the optional genuine BYOK path is provided.

## Credits
- Project concept: Illia Kudriashov; AI-assisted implementation and design.
- Runtime: Cognizant AI Labs Agentic Web / nsDeploy (Apache-2.0), retrieved 2026-12-28: https://github.com/cognizant-ai-labs/agentic-web. Original license retained in `runtime/LICENSE.txt` and `THIRD-PARTY-LICENSE.txt`. Modified `runtime/llm.js` and `runtime/engine.js` to introduce browser inference and its bounded deadline; added local-model adapter and worker.
- Inference: MLC WebLLM 0.2.89 (https://github.com/mlc-ai/web-llm) and Llama 3.2 1B Instruct quantized model (https://huggingface.co/mlc-ai/Llama-3.2-1B-Instruct-q4f32_1-MLC), subject to the Llama 3.2 Community License and acceptable use policy.

## Status
Initial prototype. Do not claim contest compliance, successful production deployment, professional recipe validation, or local model execution on this page until each is tested. No invented sample outputs are presented as real model responses.

## Development verification
- JavaScript syntax, JSON parsing, the upstream network kernel validation and read-only action registration were checked.
- The upstream runner was exercised against a scripted test response: it dispatched the real guideline action and included the result in a second model request. The scripted fixture is not part of the public app.
- A live WebGPU run and the official conformance browser test have not been completed; they are required before submission.

## v1.1 — measured recipe assembly
The first live local-model smoke test generated a concept, but its quantities and preparation contradicted each other and it omitted espresso. This update retains the single AI agent and its guideline capability. The AI proposes flavor additions, quantities and creative presentation; browser rules construct a measured base appropriate to the selected drink and cup size, bound draft flavor doses, and build preparation steps from the final ingredient list. Any normalization or omitted input is disclosed in the result. The rules are prototype heuristics, not verified professional or proprietary standards. A regression test using the first model response and 35 drink-type/size combinations passed; repeat live local inference and physical testing remain pending.
