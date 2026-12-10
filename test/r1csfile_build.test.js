import assert from "assert";
import path from "path";
import { createRequire } from "module";

import * as r1csfile from "../src/r1csfile.js";

const require = createRequire(import.meta.url);

// The build that a package gets when it loads this one with require
const cjs = require("../build/main.cjs");

describe("build/main.cjs", function () {
    this.timeout(60000);

    it("Has the exports of the source", () => {
        assert.deepEqual(Object.keys(cjs).sort(), Object.keys(r1csfile).sort());
    });

    it("Reads the example file as the source does", async () => {
        const fileName = path.join("test", "testutils", "example.r1cs");

        const fromSrc = await r1csfile.readR1cs(fileName, {loadConstraints: true, loadMap: true, singleThread: true});
        const fromCjs = await cjs.readR1cs(fileName, {loadConstraints: true, loadMap: true, singleThread: true});

        for (const name of ["n8", "prime", "nVars", "nOutputs", "nPubInputs", "nPrvInputs", "nLabels", "nConstraints"]) {
            assert.equal(fromCjs[name], fromSrc[name], name);
        }
        assert.deepEqual(fromCjs.map, fromSrc.map);
        assert.deepEqual(fromCjs.constraints, fromSrc.constraints);

        await fromSrc.curve.terminate();
        await fromCjs.curve.terminate();
    });
});
