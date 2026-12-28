// BOODOO KAVU integration: local WebLLM adapter for the upstream browser runner.
export const MODEL = "Llama-3.2-1B-Instruct-q4f32_1-MLC";
let enginePromise, worker;
export async function prepareLocalModel(onProgress = () => {}) {
  if (!navigator.gpu) throw new Error("WebGPU is unavailable. Open this site in a current Chrome browser with hardware acceleration enabled.");
  if (!enginePromise) {
    enginePromise = (async () => {
      const { CreateWebWorkerMLCEngine } = await import("https://esm.run/@mlc-ai/web-llm@0.2.89");
      worker = new Worker(new URL("./local-model-worker.js", import.meta.url), {type:"module"});
      let timeout;
      const errorPromise = new Promise((_,reject)=>{
        worker.addEventListener("error",()=>reject(new Error("The WebLLM worker could not start. Check your browser and network.")),{once:true});
        timeout=setTimeout(()=>reject(new Error("Model initialization timed out. Retry using a stable connection.")),600000);
      });
      try { return await Promise.race([CreateWebWorkerMLCEngine(worker, MODEL, {initProgressCallback: onProgress}),errorPromise]); }
      finally { clearTimeout(timeout); }
    })().catch(err => { worker?.terminate(); enginePromise=null; throw err; });
  }
  return enginePromise;
}
const recipeSchema = {
  type:"object", properties:{
    name:{type:"string"}, description:{type:"string"},
    ingredients:{type:"array", items:{type:"object", properties:{name:{type:"string"},amount:{type:"number"},unit:{type:"string",enum:["ml","g"]}},required:["name","amount","unit"]}},
    steps:{type:"array",items:{type:"string"}},
    flavor:{type:"string"}, menu_description:{type:"string"}
  }, required:["name","description","ingredients","steps","flavor","menu_description"]
};
export async function localChat({messages,tools=[],onContentDelta,signal,trace,parentSpan,origin}) {
  signal?.throwIfAborted?.();
  const engine = await prepareLocalModel();
  signal?.throwIfAborted?.();
  const span = trace?.start("model_call",{parent:parentSpan,origin,model:MODEL,mock:false,routeKind:"browser-webllm",toolNames:tools.map(t=>t.function.name)});
  const abort = () => { try { engine.interruptGenerate(); } catch {} };
  signal?.addEventListener("abort",abort,{once:true});
  try {
    const tool = tools.find(t=>t.function.name === "website_get_recipe_guidelines");
    const previous = messages.some(m=>m.role==="tool"&&m.name==="website_get_recipe_guidelines");
    // The small local model does not support native function calling. Constrain its first
    // completion to a real tool-selection record, then hand that record to the upstream
    // action dispatcher; the actual action result is returned to the model by the runner.
    if (tool && !previous) {
      const choice = await engine.chat.completions.create({
        messages:[{role:"system",content:"You are a tool selector. Select the required read-only recipe guideline tool before generating the recipe. Return only JSON."},
          {role:"user",content:"Select the guideline tool: "+tool.function.description}],
        temperature:0, max_tokens:80,
        response_format:{type:"json_object",schema:JSON.stringify({type:"object",properties:{name:{type:"string",enum:[tool.function.name]}},required:["name"]})}
      });
      signal?.throwIfAborted?.();
      const selection=JSON.parse(choice.choices[0].message.content);
      if(selection.name!==tool.function.name) throw new Error("Local model did not select the recipe guideline tool.");
      const toolCalls=[{id:"coffee_"+crypto.randomUUID(),type:"function",function:{name:selection.name,arguments:"{}"}}];
      trace?.end(span,{finishReason:"tool_calls",toolCalls:[selection.name],verifiedReal:true,respModel:MODEL});
      return {content:"",toolCalls,finishReason:"tool_calls",usage:choice.usage,model:MODEL};
    }
    const system = messages.filter(m=>m.role==="system").map(m=>m.content).join("\n");
    const request = messages.filter(m=>m.role==="user").map(m=>m.content).slice(-1)[0]||"Create a coffee recipe.";
    const facts=messages.filter(m=>m.role==="tool").map(m=>m.content).join("\n");
    const stream=await engine.chat.completions.create({
      messages:[{role:"system",content:system+"\nReturn concise valid JSON. Give only 1–4 flavor additions (no espresso, milk, ice, water or foam). Positive amounts, ml for liquids and g for solids. For 12 fl oz, maple syrup 10 ml and cinnamon 0.3 g. Give one short steps suggestion without amounts; the website composes measured preparation."},
        {role:"user",content:"Recipe development brief:\n"+request+"\nSite guideline data:\n"+facts}],
      stream:true,temperature:0.65,max_tokens:600,response_format:{type:"json_object",schema:JSON.stringify(recipeSchema)}
    });
    let content="",finishReason=null;
    for await(const chunk of stream){
      signal?.throwIfAborted?.();
      const part=chunk.choices[0]?.delta?.content||""; content+=part;
      if(part) onContentDelta?.(part);
      finishReason=chunk.choices[0]?.finish_reason||finishReason;
    }
    trace?.end(span,{finishReason,verifiedReal:true,respModel:MODEL,contentChars:content.length,toolCalls:[]});
    return {content,toolCalls:[],finishReason,usage:null,model:MODEL};
  }catch(err){trace?.fail(span,err);throw err;}
  finally{signal?.removeEventListener("abort",abort);}
}
