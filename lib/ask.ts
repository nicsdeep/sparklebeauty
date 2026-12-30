/**
 * Ask Sparkle's plain rules: what a visitor's message is about, read without AI. The shop's
 * database answers first (app/(shop)/actions.ts, askSparkle); the AI is asked only for what
 * these rules and a search cannot settle. No imports: used by the server and by the tests.
 */

export type AskRoute = "health" | "order" | "delivery" | "pay" | "hours" | "greeting" | "thanks";
export type AskFollowUp = "cheapest" | "dearest" | "more" | "best" | "compare";

/** The question the assistant asks before it recommends one product over another. */
export const ASK_NEED = "To point you to the right one, tell me a little: what do you want it for, and which one have you used before, if any?";

const HEALTH = /\b(cure[sd]?|treat(s|ed|ment)?|heal(s|ing)?|pregnan\w*|breast ?feed\w*|side ?effects?|dosage|dose|overdose|is it safe|safe (to|for|when|during|while)|disease|diabet\w*|blood pressure|hypertension|ulcers?|infection|cancer|asthma|allerg\w*|doctor|prescri\w*|medic(al|ine|ation)\w*|symptoms?|lose weight|weight loss|burn fat|fertility|conceive|miscarr\w*|periods? pain|eczema|rash)\b/i;
const ORDER = /\b(my order|track(ing)?|where is my|refund|return (it|this|my)|complain\w*|cancel my|spk-?\d+)\b/i;
const DELIVERY = /\b(deliver\w*|shipping|ship to|courier|rider|pick ?up|collect(ion)?|how long .*(take|arrive)|send (it )?to)\b/i;
const PAY = /\b(pay(ing|ment|ments)?|m-?pesa|mpesa|till number|paybill|card|visa|mastercard|cash)\b/i;
const HOURS = /\b(open(ing)?|clos(e|ed|ing)|hours|what time|located?|location|address|directions?|where (are|is) (you|the shop|your shop)|find you|phone number|call you|contacts?)\b/i;
const GREETING = /^(hi+|hey+|hello+|halo|habari( yako)?|niaje|sasa|mambo|good (morning|afternoon|evening))[\s!.,?]*$/i;
const THANKS = /^(thanks?( you)?( so much| very much)?|asante( sana)?|ok(ay)?( thanks?( you)?)?|great|perfect|bye|goodbye)[\s!.,?]*$/i;

/** A message the shop can answer with a fixed answer or a Settings fact, or null. Health always comes first. */
export function askRoute(question: string): AskRoute | null {
  const q = question.trim();
  if (HEALTH.test(q)) return "health";
  if (ORDER.test(q)) return "order";
  if (GREETING.test(q)) return "greeting";
  if (THANKS.test(q)) return "thanks";
  if (DELIVERY.test(q)) return "delivery";
  if (PAY.test(q)) return "pay";
  if (HOURS.test(q)) return "hours";
  return null;
}

/** A question about the products already on screen, or null. */
export function askFollowUp(question: string): AskFollowUp | null {
  const q = question.toLowerCase();
  if (/\b(cheap(er|est)?|lowest|least expensive|affordable|budget|low(er)? price)\b/.test(q)) return "cheapest";
  if (/\b(most expensive|expensive|highest|priciest|premium|high(er)? price)\b/.test(q)) return "dearest";
  if (/\b(others?|more|another|different ones?|anything else|what else|next)\b/.test(q)) return "more";
  if (/\b(difference|different|compare|comparison|versus|vs)\b/.test(q)) return "compare";
  if (/\b(best|better|recommend\w*|suggest\w*|advise|which (one|should|do you)|what (should|do you)|top|good one|choose|pick)\b/.test(q)) return "best";
  return null;
}

const STOP = new Set(("a an the and or of for to in on at with from by is are am was were be been do does did have has had having you your yours i me my mine we our us it its this that these those " +
  "there here any some all please pls kindly can could would will may want wanted need needed looking look find finding search searching show give get buy buying sell selling stock stocked available " +
  "availability what which who how much many price prices priced cost costs kes ksh shillings hi hello hey ok okay also just only really very good nice something anything one ones kind type types " +
  "shop store sparkle system website today now right " +
  "best better recommend recommended suggest cheap cheaper cheapest expensive lowest highest most least affordable budget among between them they difference different compare other others more another should choose pick top").split(" "));

/**
 * The words of a message that could name a product, as searches to try in order: all the words,
 * all without a plural "s", then each pair of neighbours ("body lotion" in "body lotion for dry
 * skin"). Empty when nothing is left.
 */
export function askSearches(question: string): string[] {
  const words = question.toLowerCase().replace(/[^a-z0-9&' -]/g, " ").split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w)).slice(0, 5);
  if (!words.length) return [];
  const single = words.map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
  const pairs = single.length > 2 ? single.slice(0, -1).map((w, i) => `${w} ${single[i + 1]}`) : [];
  return [...new Set([words.join(" "), single.join(" "), ...pairs])];
}
