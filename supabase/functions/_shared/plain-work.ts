// Is a skill shown by the way someone describes their work? "Cleaned 6 years of price data" is data
// cleaning and "write unit tests" is unit testing, although neither name appears. The guards use this
// so an honest rewrite in the job's own words is kept. Only names for plain work count: a product or a
// field of study ("Google Sheets", "Machine Learning") must still be named.

/** What the last word of such a name can be. A name like "Machine Learning" only sounds like plain work, so this is a list, not a rule. */
const ACTIONS = new Set(
  `billing booking calling cleaning counting drafting editing emailing entry finding gathering handling mapping onboarding packing picking pitching planning processing
reporting sales scheduling scraping screening servicing sourcing teaching testing tracking writing`.split(/\s+/),
);

/**
 * Plain work people describe in other words than its name, by the name the skill list uses. One line
 * must have a word of each group: "talked to 40 customers a day" is customer service. A few common ones
 * only, each true whoever says it; anything that needs training or a tool must be named.
 */
const IN_OTHER_WORDS: Record<string, readonly string[]> = {
  'customer service': ['customer client guest caller visitor shopper', 'serve handle help attend assist support talk greet solve answer guide deal baat madad sambhala'],
  'inventory management': ['stock inventory', 'keep kept check count manage maintain track update order record handle rakha gina'],
  'social media management': ['instagram facebook linkedin youtube', 'handle manage run ran post grow grew'],
  'content writing': ['article blog caption content script', 'write'],
};

const IRREGULAR: Record<string, string> = {
  entry: 'enter', entries: 'enter', found: 'find', sale: 'sell', sales: 'sell', sold: 'sell', taught: 'teach', written: 'write', wrote: 'write',
};

/** "scheduled", "schedules" and "scheduling" share a stem, and so do "planned" and "plan". */
export function stem(word: string): string {
  const base = IRREGULAR[word] ?? word;
  const cut = base.replace(/(ings?|ed|es|(?<!s)s|e)$/, '');
  return (cut.length >= 3 ? cut : base).replace(/([^aeiouls])\1$/, '$1');
}

export const wordsOf = (s: string): string[] => s.toLowerCase().match(/[a-z0-9]+/g) ?? [];

const OTHER_STEMS = new Map(Object.entries(IN_OTHER_WORDS).map(([name, groups]) => [name, [groups.map((g) => g.split(' ').map(stem))]]));

/** Whether one line of `text` uses every word of the skill's name, in any form and order, or describes the work in other words. */
export function shownByWork(skill: string, text: string): boolean {
  const name = wordsOf(skill);
  const byName = name.length > 0 && ACTIONS.has(name[name.length - 1]) && name.every((w) => w.length >= 3);
  const groups = [...(byName ? [name.map((w) => [stem(w)])] : []), ...(OTHER_STEMS.get(name.join(' ')) ?? [])];
  return groups.length > 0 && text.split(/\n|(?<=[.!?;])\s+/).some((line) => {
    const said = new Set(wordsOf(line).map(stem));
    return groups.some((all) => all.every((oneOf) => oneOf.some((w) => said.has(w))));
  });
}
