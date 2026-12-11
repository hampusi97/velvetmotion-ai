/**
 * The user's scene leads. Character identity is added after it, and default
 * outfits or rooms are not allowed to replace what they asked to see.
 */

export type PromptCharacter = {
  name?: string;
  age?: number;
  visualDna?: string;
  figure?: string;
};

const PERSON_REQUEST =
  /\b(selfie|portrait|me|you|your|her|she|woman|girl|face|smile|smiling|wearing|outfit|person|companion|looking|slip|silk|dress|bikini|lingerie|nude|naked|gown|robe)\b/i;

const SCENE_CLAUSE =
  /\b(wearing|sweater|dress|shirt|blouse|jacket|hoodie|outfit|lingerie|robe|bedroom|room|kitchen|apartment|studio|portrait|selfie|lamp-lit|lamp|background|sitting|standing|indoor|cozy|pool|lounge|bookshop|gallery)\b/i;

export function requestsPerson(text: string): boolean {
  return PERSON_REQUEST.test(text);
}

export function identityClause(character?: PromptCharacter): string {
  if (!character) return "";
  const raw = character.visualDna || character.figure || "";
  const kept = raw
    .split(/[,.]/)
    .map((part) => part.trim())
    .filter((part) => part && !SCENE_CLAUSE.test(part))
    .slice(0, 4);
  const age =
    typeof character.age === "number" && character.age >= 18
      ? `${character.age}-year-old fictional adult`
      : "fictional adult 21+";
  return [character.name, age, kept.join(", ")].filter(Boolean).join(", ");
}

export function composeImagePrompt(opts: {
  userPrompt?: string;
  character?: PromptCharacter;
  style?: string;
  scene?: string;
  camera?: string;
  lighting?: string;
  wardrobe?: string;
  moodHint?: string;
}): string {
  const user = (opts.userPrompt || "").replace(/\s+/g, " ").trim();
  const aboutPerson = !user || requestsPerson(`${user} ${opts.scene || ""}`);

  if (!aboutPerson) {
    return [
      `Depict this exactly, full frame: ${user}`,
      opts.style ? `${opts.style} color grade` : "",
      "wide cinematic photograph, no people, no portrait, no face, no indoor room",
      `Required visible content: ${user}`,
    ]
      .filter(Boolean)
      .join(". ");
  }

  const identity = identityClause(opts.character);
  return [
    user ? `Depict this exactly: ${user}` : opts.moodHint,
    user ? "" : opts.scene,
    user ? "" : opts.style,
    user ? "" : opts.camera,
    user ? "" : opts.lighting,
    user ? "" : opts.wardrobe,
    identity ? `Secondary face identity only, do not copy a default outfit or room: ${identity}` : "fictional consenting adult 21+",
    user ? "The requested place and action must be clearly visible." : "",
    "photoreal photograph, natural lighting",
    user ? `Required visible content: ${user}` : "",
  ]
    .filter(Boolean)
    .join(". ");
}
