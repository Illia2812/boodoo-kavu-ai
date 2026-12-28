import { Engine } from "./runtime/engine.js";
import { TraceBus } from "./runtime/trace.js";
import { prepareLocalModel, MODEL } from "./runtime/local-model.js";
import { getBasePlan, assembleRecipe } from "./recipe-rules.js";

const $=id=>document.getElementById(id);
const siteBase=new URL("./",import.meta.url).href.replace(/\/$/,"");
let cloud=null, engine=null, busy=false, copyText="";
let lastMode="";
const nfmt=n=>Number(n.toFixed(2)).toString();
const metricFactor=29.5735295625;
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const setStatus=text=>{$("status").textContent=text;};
function addActivity(text){$("trace").hidden=false;$("activity").append(el("li",text));}
function applyMode(){
  $("mode-label").textContent=cloud?"Cloud AI · Optional API":"Local AI · No API key";
  $("mode-label").prepend(el("i"));
  engine=null;lastMode="";
}
$("key-save").addEventListener("click",()=>{
  if(busy)return;
  const key=$("key").value.trim(),model=$("cloudmodel").value.trim();
  if(!key||!model){setStatus("Enter your own API key and an OpenAI model, or choose local AI instead.");return;}
  cloud={key,model};$("key").value="";applyMode();setStatus("Cloud mode selected. Your recipe brief will be sent to OpenAI when you generate.");
});
$("local").addEventListener("click",()=>{if(busy)return;cloud=null;$("key").value="";applyMode();setStatus("Local AI selected. No API key needed.");});
async function getEngine(){
  const mode=cloud?"cloud":"local";
  if(engine&&lastMode===mode){engine.history=[];return engine;}
  const trace=new TraceBus();
  engine=new Engine({originUrl:siteBase,trace,sandboxWorkerUrl:new URL("./runtime/sandbox-worker.js",import.meta.url).href,
    ...(cloud?{byokKey:cloud.key,routerOverride:"https://api.openai.com/v1",modelOverride:cloud.model}:{})});
  engine.onActionConfirm=async()=>false;
  engine.onConsent=async()=> "decline";
  await engine.loadTop();
  lastMode=mode;
  return engine;
}
function parseRecipe(s){
  const raw=s.trim().replace(/^\`\`\`(?:json)?\s*/i,"").replace(/\s*\`\`\`$/,"");
  const start=raw.indexOf("{"),end=raw.lastIndexOf("}");
  if(start<0||end<start) return null;
  try{
    const r=JSON.parse(raw.slice(start,end+1));
    if(!r||typeof r.name!=="string"||!Array.isArray(r.ingredients)) return null;
    return r;
  }catch{return null;}
}
function renderRecipe(answer,plan,mode,brief){
  const {size,type}=plan;
  const result=$("result"),candidate=parseRecipe(answer);
  result.className="";result.replaceChildren();
  if(!candidate){
    result.append(el("h2","Model response"),el("p",answer,"raw"),el("p","The model did not return a valid recipe record. Review the response or try generating again; measurements were not automatically checked.","validation"));
    copyText=answer;$("copy").hidden=false;return false;
  }
  const recipe=assembleRecipe(candidate,plan,brief);
  result.append(el("h2",recipe.name,"name"),el("p",String(recipe.description||""),"description"),el("div",size+" fl oz · "+Math.round(size*metricFactor)+" ml cup · "+mode+" AI concept + measured draft","meta"));
  const ingredients=el("div",undefined,"recipe-section");ingredients.append(el("h3","Ingredients"));
  const table=el("table"),head=el("tr");
  ["Ingredient","US","Metric"].forEach(x=>head.append(el("th",x)));table.append(head);
  let liquid=0;
  const lines=[];
  for(const i of recipe.ingredients){
    const us=i.unit==="ml"?nfmt(i.amount/metricFactor)+" fl oz":nfmt(i.amount/28.349523125)+" oz wt";
    const metric=nfmt(i.amount)+" "+i.unit;if(i.unit==="ml")liquid+=i.amount;
    const tr=el("tr");[i.name,us,metric].forEach(x=>tr.append(el("td",x)));table.append(tr);
    lines.push(i.name+" — "+us+" / "+metric);
  }
  ingredients.append(table);result.append(ingredients);
  const prep=el("div",undefined,"recipe-section"),steps=el("ol");prep.append(el("h3","Preparation"));recipe.steps.forEach(x=>steps.append(el("li",x)));prep.append(steps);result.append(prep);
  for(const [title,key] of [["Flavor profile","flavor"],["Menu description","menu_description"]]){
    const section=el("div",undefined,"recipe-section");section.append(el("h3",title),el("p",String(recipe[key]||"Not provided by the model.")));result.append(section);
  }
  const max=size*metricFactor, issues=[];
  if(liquid>max)issues.push("Liquid amount exceeds the selected cup capacity.");
  else if(/iced|cold brew|frappé/i.test(type)&&liquid>max*.85)issues.push("The liquid amount leaves limited room for ice.");
  const validation=el("div",undefined,"validation");
  validation.append(el("strong",issues.length?"Review needed — volume warning":"Measurement check — draft only"),
    el("div","Total liquid: "+nfmt(liquid)+" ml of "+Math.round(max)+" ml nominal cup capacity. "+(issues.join(" ")||"Liquid volume does not exceed cup capacity.")+" Ice displacement, foam, ingredient suitability, taste and actual yield require physical barista testing."));
  validation.append(el("div","Coffee base and preparation use prototype sizing rules. Flavor idea and flavor additions originate from the AI model."));
  for(const note of recipe.notes)validation.append(el("div",note));
  result.append(validation);
  copyText=recipe.name+"\n"+(recipe.description||"")+"\n\n"+lines.join("\n")+"\n\n"+recipe.steps.map((s,i)=>(i+1)+". "+s).join("\n")+"\n\nFlavor: "+recipe.flavor+"\nMenu: "+recipe.menu_description+"\nDraft; physical testing required.";
  $("copy").hidden=false;
  return true;
}
$("copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(copyText);$("copy").textContent="Copied";setTimeout(()=>$("copy").textContent="Copy recipe",1500);}catch{setStatus("Clipboard unavailable. Select the recipe text to copy it.");}});
$("recipe-form").addEventListener("submit",async ev=>{
  ev.preventDefault();if(busy)return;busy=true;
  $("generate").disabled=$("key-save").disabled=$("local").disabled=true;
  $("output").setAttribute("aria-busy","true");$("copy").hidden=true;$("activity").replaceChildren();$("trace").hidden=true;
  const mode=cloud?"Cloud":"Local", size=Number($("size").value), type=$("type").value, milk=$("milk").value, brief=$("brief").value.trim();
  const request="Drink type: "+type+"\nCup size: "+size+" US fl oz ("+Math.round(size*metricFactor)+" ml)\nMilk: "+$("milk").value+"\nSeason: "+$("season").value+"\nVisitor's ingredient or flavor brief: "+$("brief").value.trim();
  $("result").className="wait";$("result").textContent="Preparing the recipe agent…";
  try{
    const plan=getBasePlan(type,size,milk);
    if(!cloud){
      setStatus("Preparing local model; the first download may take several minutes.");
      $("progress").hidden=false;
      await prepareLocalModel(p=>{$("progress").value=Math.max(0,Math.min(1,p.progress||0));setStatus(p.text||"Loading the local model…");});
      $("progress").hidden=true;
      addActivity("WebLLM local model initialized: "+MODEL);
    }else addActivity("OpenAI cloud model selected by visitor.");
    const e=await getEngine();
    addActivity("Public manifest and one-agent network loaded.");
    const before=e.trace.events?.length||0;
    setStatus("Generating a new recipe from the published agent network…");
    $("result").textContent="Creating your new recipe. This can take up to a few minutes on a local model.";
    const answer=await e.run(request+"\nThe measured base is supplied by the site: "+JSON.stringify(plan.base)+". Generate only flavor additions in ingredients. Do not repeat the measured base.");
    const toolEvents=e.trace.events.slice(before).filter(x=>x.kind==="tool_result"&&x.tool==="website_get_recipe_guidelines");
    if(toolEvents.some(x=>String(x.preview||"").includes('"status":"succeeded"')))addActivity("Recipe guideline capability executed successfully.");
    addActivity("Agent execution returned a response.");
    const ready=renderRecipe(answer,plan,mode,brief);
    setStatus(ready?"Measured draft ready for barista review.":"Model response requires review; try again.");
  }catch(err){
    $("result").className="wait";$("result").textContent="Unable to generate a recipe. "+String(err?.message||err)+"\nTry again, or check WebGPU and internet access. No sample recipe has been substituted.";
    setStatus("Generation not completed.");
  }finally{
    busy=false;$("generate").disabled=$("key-save").disabled=$("local").disabled=false;
    $("progress").hidden=true;$("output").setAttribute("aria-busy","false");
  }
});
