// BOODOO KAVU AI v1.1. Deterministic draft beverage sizing and ingredient normalization.
// These are prototype sizing heuristics, not proprietary standards or taste-tested recipes.
export const ML_PER_FL_OZ = 29.5735295625;
const round = n => Math.round(n * 10) / 10;
const line = (name, amount, unit) => ({ name, amount: round(amount), unit });
const label = i => i.name + " (" + i.amount + " " + i.unit + ")";
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const baseNames = /^(?:brewed\s+)?(?:espresso(?:\s+shots?)?|coffee|cold brew(?: coffee)?|(?:cold|hot|filtered)\s+water|water|ice(?:\s+cubes?)?|milk|(?:whole|oat|almond|soy|coconut|skim|dairy|plant|steamed|frothed)\s+milk|milk foam|foam|cream|whipped cream)$/i;
const milkTypes = new Set(["Whole Milk","Oat Milk","Almond Milk","Soy Milk","Coconut Milk"]);
export function getBasePlan(type, size, milk) {
  if (![8,12,16,20,24].includes(size)) throw new Error("Choose a supported cup size.");
  if (!["Iced Latte","Hot Latte","Cold Brew","Cappuccino","Americano","Frappé","Signature Drink"].includes(type)) throw new Error("Choose a supported drink type.");
  if (!milkTypes.has(milk) && milk!=="No Milk") throw new Error("Choose a milk preference.");
  if (["Iced Latte","Hot Latte","Cappuccino"].includes(type) && milk==="No Milk") throw new Error("Choose a milk for a latte or cappuccino, or select Americano or Cold Brew for a milk-free drink.");
  const cap=size*ML_PER_FL_OZ;
  const iced=["Iced Latte","Cold Brew","Frappé","Signature Drink"].includes(type);
  const espresso=size<=8?30:44;
  const liquidTarget=Math.round(cap*(type==="Cappuccino"?0.58:type==="Frappé"?0.48:iced?0.56:0.82));
  const base=[];
  if(type==="Cold Brew"){
    const splash=milk==="No Milk"?0:Math.round(liquidTarget*.20);
    base.push(line("Ready-to-drink cold brew",liquidTarget-splash,"ml"));
    if(splash)base.push(line(milk,splash,"ml"));
  } else{
    base.push(line("Brewed espresso",espresso,"ml"));
    const remainder=liquidTarget-espresso;
    if(type==="Americano"||milk==="No Milk"){
      const splash=type==="Americano"&&milk!=="No Milk"?Math.round(remainder*.15):0;
      base.push(line(type==="Americano"?"Hot water":"Cold water",remainder-splash,"ml"));
      if(splash)base.push(line(milk,splash,"ml"));
    }else base.push(line(milk,remainder,"ml"));
  }
  if(iced)base.push(line("Ice",Math.round(cap*(type==="Frappé"?0.30:0.25)),"g"));
  return {type,size,milk,cap,iced,base,addInBudget:Math.max(10,Math.floor(cap*(iced?0.11:0.10)))};
}
function canonicalize(i, size) {
  if (!i || typeof i.name!=="string" || !Number.isFinite(i.amount) || i.amount<=0 || !["ml","g"].includes(i.unit)) return null;
  const name=i.name.trim().replace(/\s+/g," ");
  if(!name||name.length>80||baseNames.test(name))return null;
  // Avoid this ambiguous extra base being counted as a flavor. Never silently substitute milk.
  if(/\b(?:milk|water|espresso|cold brew|ice|cream)\b/i.test(name)&&!/\b(?:syrup|extract|powder|chocolate|flavor|flavour)\b/i.test(name))return null;
  // Unknown flavor additions cannot be given a professionally verified dose. Display a draft
  // amount only within conservative prototype ranges; flag it for human review.
  const spice=/\b(?:cinnamon|nutmeg|cardamom|clove|ground ginger|ground spice|pepper|turmeric|matcha)\b/i.test(name);
  const syrup=/\b(?:syrup|sauce|honey|nectar|puree|purée|juice)\b/i.test(name);
  const extract=/\b(?:extract|essence|bitters)\b/i.test(name);
  const scale=clamp(size/12,.65,1.6);
  let unit=i.unit, amount=i.amount;
  if(extract){unit="ml";amount=i.unit===unit?clamp(amount,.2,1.5):.5;}
  else if(syrup){unit="ml";amount=i.unit===unit?clamp(amount,3,18*scale):10*scale;}
  else if(spice){unit="g";amount=i.unit===unit?clamp(amount,.1,.8*scale):.3;}
  else amount=unit==="ml"?clamp(amount,1,12*scale):clamp(amount,.2,8*scale);
  return {item:line(name,amount,unit),changed:unit!==i.unit||round(amount)!==i.amount};
}
function prepSteps(plan, modifiers){
  const base=plan.base, coffee=base[0], ice=base.find(i=>i.name==="Ice"), remaining=base.filter(i=>i!==coffee&&i!==ice);
  const extras=modifiers.map(label).join(", ");
  const brew=coffee.name==="Brewed espresso"?"Brew the measured espresso: "+label(coffee)+".":"Measure "+label(coffee)+". Use ready-to-drink cold brew, not concentrate.";
  const s=[brew,"Measure the flavor additions: "+extras+"."];
  if(plan.type==="Frappé"){
    s.push("Blend the measured coffee, "+remaining.map(label).join(", ")+", "+label(ice)+" and the listed flavor additions until smooth.");
    s.push("Pour into the selected cup. Check actual yield before serving.");
  }else if(plan.iced){
    s.push("Mix the flavor additions with the measured coffee. Stir or whisk powders to distribute evenly; use garnish-style solids on top instead.");
    s.push("Place "+label(ice)+" in the cup. "+(remaining.length?"Add "+remaining.map(label).join(", ")+", then pour the coffee mixture over it.":"Pour the coffee mixture over the ice."));
    s.push("Check the fill level and taste. Serve chilled.");
  }else if(plan.type==="Cappuccino"||plan.type==="Hot Latte"){
    s.push("Mix the flavor additions into the espresso; reserve any garnish-style solids for the top.");
    s.push("Steam "+label(remaining[0])+" and add it to the espresso; "+(plan.type==="Cappuccino"?"retain the microfoam to build the cappuccino.":"pour the milk and its microfoam into the selected cup."));
    s.push("Check the final volume and taste before serving.");
  }else{
    s.push("Mix the flavor additions into the espresso; reserve any garnish-style solids for the top.");
    s.push("Add "+remaining.map(label).join(", ")+". Stir gently and check the cup's fill level.");
    s.push("Taste before serving.");
  }
  return s;
}
export function assembleRecipe(candidate, plan, brief=""){
  if(!candidate || typeof candidate.name!=="string" || !candidate.name.trim() ||
     !Array.isArray(candidate.ingredients)) throw new Error("The model did not return a usable flavor concept. Try generating again.");
  const modifiers=[],notes=[],seen=new Set();
  let liquidBudget=plan.addInBudget;
  for(const input of candidate.ingredients.slice(0,8)){
    const rec=canonicalize(input,plan.size);
    if(!rec){notes.push("An invalid or duplicate base ingredient was excluded.");continue;}
    const i=rec.item,k=i.name.toLowerCase();
    if(seen.has(k))continue;
    if(i.unit==="ml"){
      if(liquidBudget<.2){notes.push("An extra liquid flavor was excluded to preserve cup volume.");continue;}
      if(i.amount>liquidBudget){i.amount=round(liquidBudget);rec.changed=true;}
      liquidBudget-=i.amount;
    }
    if(rec.changed)notes.push(i.name+": amount or unit standardized by the draft sizing rules.");
    seen.add(k);modifiers.push(i);
    if(modifiers.length>=4)break;
  }
  if(!modifiers.length)throw new Error("No usable AI-generated flavor additions. Try a shorter brief with specific food ingredients.");
  let ingredients=[...plan.base,...modifiers];
  const liquid=ingredients.filter(i=>i.unit==="ml").reduce((s,i)=>s+i.amount,0);
  if(liquid>plan.cap)throw new Error("The draft exceeds the selected cup capacity.");
  const missed=brief.split(",").map(x=>x.trim()).filter(x=>x.length>=3&&x.length<35).filter(x=>!ingredients.some(i=>i.name.toLowerCase().includes(x.toLowerCase())||x.toLowerCase().includes(i.name.toLowerCase())));
  if(missed.length)notes.push("Check requested flavors or preferences not matched verbatim: "+missed.join(", ")+".");
  return {name:candidate.name.trim().slice(0,100),description:String(candidate.description||"AI-generated flavor concept").slice(0,400),
    ingredients,steps:prepSteps(plan,modifiers),flavor:String(candidate.flavor||"Taste at the bench").slice(0,400),
    menu_description:String(candidate.menu_description||"").slice(0,500),notes};
}
