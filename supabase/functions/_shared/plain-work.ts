// Is a skill shown by the way someone describes their work? "Cleaned 6 years of price data" is data
// cleaning and "matched bank statements with the books" is bank reconciliation, although neither name
// appears. The guards use this so an honest rewrite in the job's own words is kept. Only names for
// plain work count: a product, a licence, a trained method or a field of study ("Google Sheets",
// "Ventilator Care", "Machine Learning") must still be named by the person. And only their own work
// counts, done to that very thing: a "junior accountant" who "handled GST returns" ran no team.
import { canonicalSkillKey } from './contracts/skill-match.ts';
import { doneTo, type Line, ownWork, PEOPLE, readLine, stem, wordsOf } from './done-to.ts';

const TEAM = `team group people labour manpower guard ${PEOPLE}`;
const DEVICES = 'printer laptop computer password wifi internet router network pc';
const EVENTS = 'event fest festival camp workshop seminar webinar exhibition tournament competition';
const BROKEN = 'damage defect defective broken wrong faulty spoiled expired crack';

/**
 * Plain work people describe in other words than its name: the names, then the ways to say it, each in one line.
 *   "collect gather > feedback detail"       one of the first words, done to one of the others
 *   "manage lead >> team staff"              to the thing itself: "managed 12 staff", not "managed staff records"
 *   "match reconcile + bank + statement"     only one word of every group
 * Words after a "+" can stand anywhere in the line. Only what is true whoever says it.
 */
export const IN_OTHER_WORDS: readonly (readonly [names: string, ...ways: string[]])[] = [
  // Office and data
  ['data entry', 'enter type fill punch > bill invoice record form detail order voucher attendance receipt data name number', 'update maintain > record register sheet data detail excel'],
  ['record keeping, record maintenance', 'keep maintain write update > file document record register'],
  ['filing, file management, document management', 'keep arrange maintain sort store >> file paper document'],
  ['mis reporting, report preparation', 'make prepare send create submit > report + daily weekly monthly'],
  ['data analysis', 'analyse > data sale price survey number result trend'],
  ['data visualization', 'make create build prepare draw > chart graph + excel sheet data sale survey report number', 'make create build prepare > dashboard'],
  ['data collection', 'collect gather > feedback detail data information form', 'survey + customer shop shopkeeper dealer farmer student family household people'],
  ['market research', 'survey research compare + customer shop shopkeeper dealer competitor consumer buyer price'],
  ['web research, online research, internet research, research', 'search research + internet online', 'find > price detail information data supplier + internet online'],
  ['calendar management, appointment scheduling, meeting coordination', 'fix book arrange schedule plan > appointment meeting'],
  ['proofreading', 'check correct fix > spelling grammar'],
  ['budgeting, budget management, expense tracking', 'plan manage track prepare keep handle > budget expense'],
  // Customers and sales
  ['customer service, customer support, customer handling, customer care', 'serve help attend assist support greet guide answer talk deal speak > customer client guest caller visitor shopper',
    'handle manage >> customer client guest caller visitor shopper', 'solve answer handle resolve > problem query question complaint issue doubt call + customer client guest caller visitor shopper', 'show explain suggest + customer visitor shopper'],
  ['guest relations, guest handling, guest service, front desk operations, front office, reception', 'receive welcome greet attend check arrange > guest visitor', 'answer handle receive attend manage > reception desk', 'checkin checkout + guest visitor', 'arrange book > cab taxi room table tour sightseeing + guest visitor'],
  ['complaint handling, complaint resolution, query handling, query resolution, grievance handling', 'solve handle answer resolve listen > complaint grievance',
    'solve handle answer resolve listen > query problem issue doubt question + customer client user guest caller student parent'],
  ['call handling, inbound calls, voice process', 'take answer attend handle receive > call'],
  ['telecalling', 'call > customer client lead + plan offer product loan policy scheme insurance membership sell', 'make > call + plan offer product loan policy scheme insurance membership sell'],
  ['chat and email support, email support, chat support', 'reply answer write respond handle solve + email mail chat + customer client user buyer'],
  ['email writing', 'write draft reply > email mail'],
  ['sales', 'sell', 'visit + shop store retailer dealer outlet customer farmer doctor + order sell sale target'],
  ['field sales, direct sales', 'visit + shop store retailer dealer outlet customer farmer doctor + order sell sale target'],
  ['retail sales', 'sell + shop store showroom counter mall'],
  ['lead generation, customer acquisition', 'find bring add generate get > customer client dealer shop lead + new'],
  ['payment collection, payment follow-up, collections', 'collect > payment money due dues amount', 'followup recover remind + payment due dues amount'],
  ['merchandising, visual merchandising', 'arrange put decorate display > shelf display rack mannequin', 'put arrange display > poster + shop store mall', 'arrange put place display + shelf rack + product item goods stock'],
  ['shelf stocking, stock replenishment, replenishment', 'fill refill restock arrange > shelf rack'],
  ['vendor management, supplier management, vendor coordination', 'manage handle >> vendor supplier', 'negotiate + vendor supplier', 'deal followup coordinate > vendor supplier'],
  // Money and stock
  ['invoicing, invoice processing', 'make prepare create raise generate send > invoice'],
  ['cash handling, cash management', 'handle manage count tally deposit > cash money', 'take collect receive > cash money payment + customer counter bank deposit'],
  ['bookkeeping', 'keep maintain write update enter > cashbook ledger khata', 'keep maintain write update enter > book + cash account'],
  ['bank reconciliation', 'match reconcile tally compare + bank + statement passbook entry'],
  ['payroll processing, salary processing', 'make prepare calculate process > salary wage + staff worker employee sheet slip'],
  ['attendance management, attendance tracking', `keep maintain mark track record take update handle manage > attendance + student class ${PEOPLE}`],
  ['inventory management, stock management, inventory control, stock control, store keeping, stock keeping', 'keep check count manage maintain track update order record handle look > stock inventory'],
  ['order picking', 'pick + order'],
  ['dispatch, dispatch coordination', 'load > truck vehicle van tempo', 'send dispatch ship > goods parcel material shipment'],
  ['delivery, last mile delivery, home delivery, food delivery, parcel delivery', 'deliver > order parcel package food courier'],
  // People and events
  ['candidate sourcing', 'search source find > cv resume candidate profile'],
  ['resume screening', 'screen shortlist check sort filter > cv resume candidate'],
  ['interview coordination, interview scheduling', 'fix schedule arrange coordinate set book plan > interview'],
  ['employee onboarding', 'formality onboard + employee joiner hire staff new join', 'give conduct arrange run plan handle explain > induction orientation + employee joiner hire staff new'],
  ['training', `train teach guide >> student trainee people ${PEOPLE}`, `help > ${PEOPLE} + learn`, `conduct give provide organise arrange run hold > training session + student trainee people ${PEOPLE}`],
  ['staff training, team training, new hire training, employee training', `train teach guide >> ${PEOPLE}`, `help > ${PEOPLE} + learn`, `conduct give provide organise arrange run hold > training session + ${PEOPLE}`],
  ['shift scheduling, staff scheduling, roster management, rostering', 'make prepare plan manage set > roster', 'make prepare plan manage set > chart schedule + duty shift'],
  ['team management, team handling, team supervision, people management, staff management, manpower handling', `manage lead supervise handle look head incharge responsible >> ${TEAM}`],
  ['event management, event planning, event coordination', `organise plan manage arrange coordinate host conduct run handle > ${EVENTS}`, 'organise arrange coordinate manage host conduct plan > function day programme program + annual college school cultural',
    `manage handle arrange coordinate > registration stage sponsorship logistics decoration seating stall guest volunteer + ${EVENTS}`],
  ['community outreach, community engagement', 'talk speak explain tell teach meet > villager village slum resident community', 'talk speak visit tell explain teach meet + family household + camp survey awareness'],
  ['fundraising', 'raise + donation fund', 'collect + donation'],
  ['social media management', 'handle manage run grow update > instagram facebook linkedin youtube twitter social', 'post upload write + instagram facebook linkedin youtube twitter + page account channel'],
  ['content writing', 'write > article blog caption content newsletter'],
  ['graphic design', 'design > poster banner flyer logo brochure pamphlet', 'make create > poster banner flyer logo brochure pamphlet + canva photoshop illustrator coreldraw figma'],
  ['video editing', 'edit > video reel vlog'],
  // Computers
  ['technical support, it support, desktop support', `solve fix repair resolve support install reset > ${DEVICES}`, `solve resolve handle > ticket problem issue query + ${DEVICES}`],
  ['troubleshooting', 'solve fix find repair resolve trace > fault issue error', `solve fix find repair resolve trace + machine motor ${DEVICES}`],
  ['software testing, app testing', 'test > app software website', 'test > version + app software website'],
  ['bug tracking, bug reporting', 'report track log record put > bug defect'],
  ['code review', 'review > code'],
  ['frontend development, web development, website development', 'build make create develop design > website webpage'],
  ['api development, rest api development', 'write build make create develop > api'],
  ['query optimization, query optimisation, sql optimization', 'optimise > query', 'fix improve > query + slow'],
  // Workshop, kitchen, site
  ['quality check, quality checking, quality control, quality inspection', `check remove separate sort reject inspect + ${BROKEN}`, 'check inspect > size weight quality'],
  ['root cause analysis', 'find identify trace > reason cause'],
  ['machine operation, machine operating, machine handling', 'run operate handle work > machine'],
  ['machine maintenance, equipment maintenance', 'service grease repair maintain oil > machine motor pump engine vehicle equipment'],
  ['house wiring, electrical wiring', 'wiring + house home flat building shop'],
  ['solar installation, solar panel installation', 'fit install > solar'],
  ['housekeeping, room cleaning', 'clean sweep mop > room floor toilet bed bathroom', 'change > bed sheet linen'],
  ['kitchen hygiene, food hygiene, hygiene', 'clean wash hygiene hygienic + kitchen food utensil'],
  ['food safety', 'fssai safe safety + food kitchen'],
  ['food preparation', 'cook', 'prepare cut chop > food vegetable dish meal snack sweet breakfast lunch dinner'],
  // Care and teaching
  ['patient care, nursing care, bedside care', 'look care attend help feed bathe >> patient'],
  ['patient monitoring', 'check monitor record watch + patient + bp pulse oxygen temperature vital condition'],
  ['vital signs, vital signs monitoring', 'check record monitor measure take + bp + pulse temperature oxygen'],
  ['injection administration', 'give administer > injection'],
  ['medication administration', 'give administer > injection dose', 'give administer > medicine tablet + patient iv fluid'],
  ['medicine dispensing, dispensing', 'give dispense > medicine tablet prescription'],
  ['phlebotomy, blood sample collection', 'collect draw take > sample + blood'],
  ['classroom management', 'manage handle control > class classroom'],
  ['student assessment, student evaluation', 'check mark grade correct evaluate > notebook homework', 'check grade correct evaluate > exam answer paper sheet'],
];

/** Words that say what is done. A name with one of them is shown by doing it to the rest of the name: "Data Cleaning" by "cleaned price data". */
const ACTIONS = new Set(
  `analysis assembly billing booking calling checking cleaning collection cooking coordination counselling counting cutting delivery dispatch documentation
drafting driving editing emailing entry filing finding fitting gathering handling inspection installation invoicing loading maintenance mapping measurement
onboarding operation packing picking pitching planning preparation processing reporting repair repairing research review scheduling scraping screening
servicing sourcing stitching supervision support taking teaching testing tracking training translation typing unloading wiring writing`.split(/\s+/),
);
/** Small words in a name that prove nothing: "Loading and Unloading". */
const JOINERS = new Set(['and', 'for', 'of', 'the', 'to', 'up', 'with']);
/** Where or how it is done, so anywhere in the line: "Site Supervision" by "supervised 12 workers at two sites". */
const PLACES = new Set('classroom counter factory field floor home kitchen lab laboratory office online plant shop site store ward warehouse workshop'.split(' ').map(stem));
/** Trained methods and fields with everyday words in their names: billing at a medical store is no Medical Billing. */
const TRAINED = new Set(['Clinical Research', 'Food Processing', 'Image Processing', 'Load Testing', 'Medical Billing', 'Operations Research', 'Personal Training', 'Signal Processing', 'Stress Testing'].map(canonicalSkillKey));

/** One way to show a skill: what is done, what it is done to (all of `to` groups), and words anywhere in the line. */
type Way = { done: readonly string[]; to: readonly (readonly string[])[]; whole: boolean; also: readonly (readonly string[])[] };
const group = (words: string) => words.trim().split(/\s+/).map(stem);
const WAYS = new Map<string, Way[]>();
for (const [names, ...ways] of IN_OTHER_WORDS) {
  const parsed = ways.map((way): Way => {
    const [first, ...also] = way.split(' + ');
    const [done, to] = first.split(/ >>? /);
    return { done: group(done), to: to ? [group(to)] : [], whole: first.includes(' >> '), also: also.map(group) };
  });
  for (const name of names.split(', ')) WAYS.set(canonicalSkillKey(name), [...(WAYS.get(canonicalSkillKey(name)) ?? []), ...parsed]);
}

/** Any other name for plain work, by its own words. "Training and Development" is a field: "training in web development" doesn't show it. */
function byName(skill: string): Way[] {
  const name = wordsOf(skill).filter((w) => !JOINERS.has(w));
  const actions = name.filter((w) => ACTIONS.has(w)).map(stem);
  if (actions.length === 0 || TRAINED.has(canonicalSkillKey(skill)) || name.some((w) => w.length < 3 || w === 'development')) return [];
  const rest = name.filter((w) => !ACTIONS.has(w)).map(stem);
  const also = [...actions.slice(1), ...rest.filter((w) => PLACES.has(w))].map((w) => [w]);
  return [{ done: [actions[0]], to: rest.filter((w) => !PLACES.has(w)).map((w) => [w]), whole: false, also }];
}

function shows(line: Line, way: Way): boolean {
  if (!way.also.every((words) => words.some((w) => line.stems.includes(w)))) return false;
  return line.stems.some((done, at) => {
    if (!way.done.includes(done) || !ownWork(line, at)) return false;
    if (way.to.length === 0) return true;
    const things = doneTo(line, at).filter((t) => t.whole || !way.whole);
    return way.to.every((words) => things.some((t) => words.includes(t.stem)));
  });
}

/** Whether one line of `text` says the person did what the skill names, in its own words or in others. */
export function shownByWork(skill: string, text: string): boolean {
  const ways = WAYS.get(canonicalSkillKey(skill)) ?? byName(skill);
  return ways.length > 0 && text.split(/\n|(?<=[.!?;])\s+/).map(readLine).some((line) => ways.some((way) => shows(line, way)));
}
