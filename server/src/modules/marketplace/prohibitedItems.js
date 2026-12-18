const PROHIBITED_CATEGORY_KEYWORDS = new Set([
  'FIREARM',
  'FIREARMS',
  'WEAPON',
  'WEAPONS',
  'AMMUNITION',
  'EXPLOSIVE',
  'EXPLOSIVES',
  'CHEMICAL',
  'CHEMICALS',
  'TOXIN',
  'TOXINS',
  'DRUG',
  'DRUGS',
  'NARCOTIC',
  'NARCOTICS',
  'NICOTINE',
  'TOBACCO',
  'VAPE',
  'VAPING',
  'ALCOHOL',
  'LIQUOR',
  'COUNTERFEIT',
  'STOLEN',
  'ILLEGAL',
]);

const PROHIBITED_CONTENT_PATTERNS = [
  { label: 'firearms or weapons', pattern: /\b(firearm|gun|pistol|revolver|rifle|shotgun|ammunition|ammo|switchblade|brass knuckles|taser|stun gun|pepper spray|knife weapon)\b/i },
  { label: 'explosives or pyrotechnics', pattern: /\b(explosive|dynamite|gunpowder|firecracker|fireworks|detonator|c4|rdx)\b/i },
  { label: 'dangerous chemicals or toxins', pattern: /\b(cyanide|arsenic|mercury|sulfuric acid|hydrochloric acid|nitric acid|poison|pesticide|herbicide|toxic chemical|biohazard)\b/i },
  { label: 'drugs or nicotine products', pattern: /\b(cocaine|heroin|cannabis|marijuana|weed|lsd|mdma|methamphetamine|opioid|steroid|e-cigarette|vape|juul|nicotine|cigarette|cigarettes|tobacco|hookah|gutka)\b/i },
  { label: 'alcohol or intoxicating liquor', pattern: /\b(alcohol|whisky|whiskey|vodka|rum|gin|beer|wine bottle|tequila|brandy|liquor|moonshine|bootleg)\b/i },
  { label: 'counterfeit or stolen goods', pattern: /\b(counterfeit|fake id|forged certificate|fake degree|stolen|pirated key|cracked license|carding|skimmer)\b/i },
  { label: 'prohibited prescription or illegal items', pattern: /\b(prescription only|rx without prescription|illegal contraband)\b/i },
];

export function findProhibitedItemViolation({
  category = '',
  subcategory = '',
  title = '',
  description = '',
  brand = '',
} = {}) {
  const normalizedCategory = String(category || '').trim().toUpperCase();
  if (PROHIBITED_CATEGORY_KEYWORDS.has(normalizedCategory)) {
    return {
      prohibited: true,
      reason: `Prohibited category "${category}" is not permitted on CampusX.`,
    };
  }

  const combinedText = [category, subcategory, title, description, brand]
    .filter(Boolean)
    .join(' ');

  for (const rule of PROHIBITED_CONTENT_PATTERNS) {
    if (rule.pattern.test(combinedText)) {
      return {
        prohibited: true,
        reason: `Listings containing ${rule.label} are strictly prohibited on CampusX.`,
      };
    }
  }

  return { prohibited: false, reason: '' };
}
