// Site-owned read-only recipe development rules. Draft guidelines, not a proprietary brand standard.
export const guidelines = Object.freeze({
  serving_sizes_fl_oz: [8,12,16,20,24],
  fluid_ounce_ml: 29.5735295625,
  espresso_note: "Use brewed espresso from an espresso machine; a double shot commonly yields about 40–60 ml. Adjust for the drink.",
  volume_note: "Total liquid should not exceed cup capacity. With an iced or foamy beverage, reserve space; ice displacement and foam must be confirmed by a physical test.",
  preparation: "Dissolve syrups or spices into a suitable liquid; account for every ingredient once; keep steps reproducible.",
  originality: "Make a new combination rather than claim to reproduce a specific chain's recipe.",
  review: "All recipes are creative drafts pending physical barista testing."
});
export function registerActions(actions) {
  actions.register({
    name:"get_recipe_guidelines",
    description:"Read the coffee studio's serving, ingredient measurement, volume and preparation guidelines before creating a recipe.",
    effect:"read",
    inputSchema:{type:"object", properties:{}, additionalProperties:false},
    execute:()=>structuredClone(guidelines)
  });
}
