import test from "node:test";
import assert from "node:assert/strict";
import { composeImagePrompt } from "./imagePrompt";
import { buildContextualMediaSpec } from "./sceneRequest";

const chloe = {
  name: "Chloe",
  age: 22,
  visualDna:
    "22-year-old woman with warm chestnut waves, soft hazel eyes, natural freckles, wearing an oversized cream off-shoulder knit sweater in a cozy lamp-lit bedroom, candid smartphone portrait",
};

test("sunset prompt stays a seascape and does not inherit the portrait scene", () => {
  const prompt = composeImagePrompt({
    userPrompt: "a sunset over the ocean",
    character: chloe,
    style: "Neon Noir",
    scene: "golden-hour infinity pool",
    camera: "cinematic 85mm portrait lens",
    wardrobe: "elegant evening fashion",
  });
  assert.equal(prompt.startsWith("Depict this exactly, full frame: a sunset over the ocean"), true);
  assert.match(prompt, /a sunset over the ocean/);
  assert.doesNotMatch(prompt, /sweater|bedroom|portrait lens|evening fashion|Chloe/i);
});

test("cafe selfie keeps the smile and cafe ahead of identity", () => {
  const spec = buildContextualMediaSpec({
    userText: "Send me a selfie of you smiling at a cafe",
  });
  assert.match(spec.visualPrompt, /smiling at a cafe/i);
  const prompt = composeImagePrompt({ userPrompt: spec.visualPrompt, character: chloe });
  assert.match(prompt, /smiling at a cafe/i);
  assert.ok(prompt.indexOf("smiling at a cafe") < prompt.indexOf("Secondary face identity"));
  assert.match(prompt, /chestnut waves/);
  assert.doesNotMatch(prompt, /sweater|bedroom/i);
  const overridden = buildContextualMediaSpec({
    userText: "Send me a selfie of you smiling at a cafe",
    inlineImagePrompt: "bedroom portrait in a sweater",
  });
  assert.match(overridden.visualPrompt, /smiling at a cafe/i);
  assert.doesNotMatch(overridden.visualPrompt, /bedroom|sweater/i);
});
