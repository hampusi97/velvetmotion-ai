import test from "node:test";
import assert from "node:assert/strict";
import {
  isTypingTarget,
  kenBurnsMotion,
  stepFromKey,
  stepFromSwipe,
  stepFromWheel,
  usableShortVideo,
} from "./shortsPlayback";

test("stock sample clips are rejected and companion files are kept", () => {
  assert.equal(
    usableShortVideo("https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4"),
    null,
  );
  assert.equal(usableShortVideo("/videos/chloe-parker.webm"), "/videos/chloe-parker.webm");
});

test("wheel flick and arrow keys move exactly one short", () => {
  const first = stepFromWheel({ accum: 0, lockedUntil: 0 }, 90, 1000);
  assert.equal(first.step, 1);
  assert.equal(stepFromWheel(first.gate, 200, 1100).step, 0);
  assert.equal(stepFromKey("ArrowDown"), 1);
  assert.equal(stepFromKey("ArrowUp"), -1);
  assert.equal(stepFromKey("k"), -1);
  assert.equal(stepFromSwipe(70), 1);
  assert.equal(isTypingTarget({ tagName: "INPUT" } as unknown as EventTarget), true);
  assert.equal(isTypingTarget({ tagName: "BUTTON" } as unknown as EventTarget), false);
  assert.notEqual(kenBurnsMotion(0), kenBurnsMotion(1));
});
