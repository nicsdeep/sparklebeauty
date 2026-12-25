import {
  Baby, Bath, Brush, Droplet, Droplets, Eye, FlaskConical, Gem, HeartPulse, Leaf, Milk, Paintbrush,
  Feather, Palette, Pill, Scissors, ShowerHead, Smile, SprayCan, Sun, TestTube, Waves, Wind, type LucideIcon,
} from "lucide-react";

export type ProductType = { label: string; Icon: LucideIcon };

const SKIN = ["skincare", "personal-care", "makeup", "cosmetics"];

// Read from the product's name, most specific first; a rule with categories applies only in those.
// Used only for the "photo coming soon" tile, so a wrong guess costs a less fitting icon, nothing more.
const RULES: [RegExp, string, LucideIcon, string[]?][] = [
  [/\bwigs?\b/, "Wig", Waves],
  // Hair products named after the hair they're for ("Curl Activator", "Locs Spray") come before the hair.
  [/\b(activator|fertili[sz]er|booster|polisher|texturi[sz]er|hair ?food|h\/food|anti[ /-]?dandruff|anti[ /-]?d|antid|relaxer|leave[- ]in|growth)\b/, "Hair treatment", FlaskConical],
  [/\b(hair removal|depilatory|waxing)\b/, "Hair removal", Feather],
  [/\b(wipes|cotton wool|cotton buds)\b/, "Wipes and cotton", Feather],
  [/\b(after ?shave)\b/, "Aftershave", SprayCan],
  [/\b(mask|masque)\b/, "Face mask", Smile, SKIN],
  [/\b(spray|mist)\b/, "Face mist", SprayCan, SKIN],
  [/\bgel\b/, "Gel", Droplet, SKIN],
  [/\b(dye|peroxide|bleach)\b/, "Hair colour", Brush, ["hair-care"]],
  [/\b(nails?|polish|acrylic|cuticle|uv (gel|lamp|light|machine)|gel machine|builder gel|gel colou?rs?)\b/, "Nails", Paintbrush],
  [/\b(braid|braids|braiding|locs?|lock|twist)\b.*\b(spray|gel|mousse)\b/, "Styling", Droplet],
  [/\b(shampoo|conditioner|co-?wash)\b/, "Shampoo and conditioner", ShowerHead],
  [/\b(cap|needle|sponge|comb|bonnet|scarf|net|clips?|pins?|band|bands|earrings?|necklace|jewell?ery)\b/, "Accessory", Gem],
  [/\b(weaves?|extensions?|bundles?|clip[- ]ins?|closures?|frontals?|ponytail)\b/, "Hair extension", Scissors],
  [/\blocs?\b/, "Faux locs", Waves],
  [/\btwists?\b/, "Twists", Waves],
  [/\b(curls?|curly|kinky|afro)\b/, "Curly hair", Waves],
  [/\b(braids?|braiding|crochet|bulk|cornrow)\b/, "Braiding hair", Waves],
  [/\b(deodorant|roll[- ]?ons?|antiperspirant)\b/, "Deodorant", Wind],
  [/\b(perfume|parfum|eau de|cologne|fragrance|body mist|splash)\b/, "Fragrance", SprayCan],
  [/\b(sunscreen|sunblock|spf)\b/, "Sun care", Sun],
  [/\b(supplements?|capsules?|tablets?|tabs|pills|softgels?|gumm(y|ies)|multivitamins?|\d+ ?mg)\b/, "Supplement", Pill],
  [/\btea\b/, "Herbal tea", Leaf],
  [/\b(lip|lips|lipstick|gloss)\b/, "Lip care", Smile],
  [/\b(mascara|eyeliner|brow|lash|lashes|eyeshadow)\b/, "Eye makeup", Eye],
  [/\b(powder|foundation|concealer|blush|bronzer|highlighter|primer|palette|setting)\b/, "Makeup", Palette],
  [/\b(brush|brushes|blender|applicator)\b/, "Beauty tool", Brush],
  [/\b(treatment|edge|edges|mask|masque)\b/, "Hair treatment", FlaskConical],
  [/\b(serum|ampoule|essence)\b/, "Serum", TestTube],
  [/\b(soap|body wash|shower gel|cleanser|face wash|foam)\b/, "Cleanser", Bath],
  [/\b(scrub|exfoliat\w*|peel)\b/, "Scrub", Leaf],
  [/\b(toner|mist)\b/, "Toner", Droplet],
  [/\b(lotion|body milk|milk)\b/, "Lotion", Milk],
  [/\b(oil|oils)\b/, "Oil", Droplet],
  [/\b(jelly|vaseline)\b/, "Jelly", Droplets],
  [/\b(cream|creme|butter|moisturi[sz]er|balm)\b/, "Cream", Droplets],
  [/\b(gel|spray|mousse|wax|pomade)\b/, "Styling", Droplet],
  [/\b(baby|kids?)\b/, "Kids", Baby],
];

const BY_CATEGORY: Record<string, ProductType> = {
  wigs: { label: "Wig", Icon: Waves },
  "hair-pieces": { label: "Hair piece", Icon: Scissors },
  braids: { label: "Braiding hair", Icon: Waves },
  "kids-braids": { label: "Kids braids", Icon: Baby },
  extensions: { label: "Hair extension", Icon: Scissors },
  "hair-care": { label: "Hair care", Icon: FlaskConical },
  cosmetics: { label: "Cosmetics", Icon: Palette },
  makeup: { label: "Makeup", Icon: Palette },
  skincare: { label: "Skincare", Icon: Droplets },
  perfumes: { label: "Fragrance", Icon: SprayCan },
  accessories: { label: "Accessory", Icon: Gem },
  nails: { label: "Nails", Icon: Paintbrush },
  "personal-care": { label: "Personal care", Icon: Bath },
  "health-wellness": { label: "Wellness", Icon: HeartPulse },
};

/** The kind of product, from its name, else its category (e.g. "Lotion", "Fragrance"). */
export function productType(name: string, category: string): ProductType {
  const n = name.toLowerCase();
  const hit = RULES.find(([re, , , only]) => (!only || only.includes(category)) && re.test(n));
  if (hit) return { label: hit[1], Icon: hit[2] };
  return BY_CATEGORY[category] ?? { label: "Beauty", Icon: Droplets };
}

// Soft tints from the theme, so neighbouring cards of the same kind don't all look the same.
const TINTS = [
  "bg-brand-50 text-brand-600",
  "bg-info-bg text-info-fg",
  "bg-mint-bg text-mint-fg",
  "bg-amber-bg text-amber-fg",
  "bg-teal-bg text-teal-fg",
] as const;

/** A tint picked from the product's name: the same product always gets the same one. */
export function productTint(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
}
