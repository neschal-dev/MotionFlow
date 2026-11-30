/**
 * Used by apply-test.jsx: runs the panel's own planning code for data read in After Effects.
 * Usage: node plan-cli.mjs request.json reply.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import { addressOf, buildPlan } from "../../core/applyPlan.js";
import { compareWithSamples, inspectSegment, sampleTimes } from "../../core/inspect.js";
import { analyzeSelection, isSpatial } from "../../core/keyframes.js";

/** The first segment of the first property. */
function firstSegment(snapshot) {
  const [analysis] = analyzeSelection(snapshot).properties;
  return { property: analysis.source, segment: analysis.segments[0] };
}

const tasks = {
  plan: ({ snapshot, curve }) => buildPlan(snapshot, curve),
  inspect({ snapshot }) {
    const { property, segment } = firstSegment(snapshot);
    return {
      inspection: inspectSegment(property, segment),
      request: {
        compositionId: snapshot.composition.id,
        address: addressOf(property),
        spatial: isSpatial(property.valueType),
        totalKeys: property.totalKeys,
        keys: [segment.from, segment.to].map((key) => ({ index: key.index, expected: key })),
        times: sampleTimes(segment),
      },
    };
  },
  compare({ snapshot, option, values }) {
    const { property, segment } = firstSegment(snapshot);
    return compareWithSamples(property, segment, option, values);
  },
};

const [input, output] = process.argv.slice(2);
let reply;
try {
  // ExtendScript may start the file with a byte order mark.
  const request = JSON.parse(readFileSync(input, "utf8").replace(/^\uFEFF/, ""));
  reply = { ok: true, data: tasks[request.task](request) };
} catch (error) {
  reply = { ok: false, error: String(error.stack ?? error) };
}
writeFileSync(output, JSON.stringify(reply));
