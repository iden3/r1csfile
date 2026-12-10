import assert from "assert";
import fs from "fs";
import os from "os";
import path from "path";

import * as binFileUtils from "@iden3/binfileutils";
import { readR1cs, writeR1cs } from "../src/r1csfile.js";

const exampleFileName = path.join("test", "testutils", "example.r1cs");

describe("Write R1CS file", function () {
    this.timeout(60000);

    let dir;
    let nFiles = 0;
    let cir;

    // The name of a file that does not exist yet
    function newFileName() {
        return path.join(dir, "file" + (nFiles++) + ".r1cs");
    }

    // Runs fn and returns the files that were opened while it ran
    async function filesOpenedBy(fn) {
        const handles = [];
        const open = fs.promises.open;
        fs.promises.open = async function (...args) {
            const handle = await open.apply(this, args);
            handles.push(handle);
            return handle;
        };
        try {
            await fn();
        } finally {
            fs.promises.open = open;
        }
        return handles;
    }

    before(async () => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), "r1csfile-"));
        cir = await readR1cs(exampleFileName, {loadConstraints: true, loadMap: true, singleThread: true});
    });

    after(async () => {
        await cir.curve.terminate();
        // fastfile releases the descriptor of a file after its close has finished, and
        // Windows does not remove a file that is open, so the removal is tried again
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
    });

    it("Write the example file as it was read", async () => {
        const fileName = newFileName();

        await writeR1cs(fileName, cir);

        assert.ok(fs.readFileSync(fileName).equals(fs.readFileSync(exampleFileName)));
    });

    it("Read the file that was written", async () => {
        const fileName = newFileName();
        await writeR1cs(fileName, cir);

        const res = await readR1cs(fileName, {loadConstraints: true, loadMap: true, F: cir.F});

        for (const name of ["n8", "prime", "nVars", "nOutputs", "nPubInputs", "nPrvInputs", "nLabels", "nConstraints"]) {
            assert.equal(res[name], cir[name], name);
        }
        assert.deepEqual(res.map, cir.map);
        assert.deepEqual(res.constraints, cir.constraints);
    });

    it("Close the file when it can not be read", async () => {
        // A file of the type of the r1cs files that has no sections
        const fileName = newFileName();
        const fd = await binFileUtils.createBinFile(fileName, "r1cs", 1, 0);
        await fd.close();

        const handles = await filesOpenedBy(async () => {
            await assert.rejects(readR1cs(fileName, {singleThread: true}), /Missing section 1/);
        });

        assert.equal(handles.length, 1);
        // The descriptor of a file that is closed is -1
        assert.equal(handles[0].fd, -1);
    });

    it("Close the file when it can not be written", async () => {
        const fileName = newFileName();
        const wrong = Object.assign({}, cir, {map: cir.map.slice(1)});

        const handles = await filesOpenedBy(async () => {
            await assert.rejects(writeR1cs(fileName, wrong), /Invalid map size/);
        });

        assert.equal(handles.length, 1);
        assert.equal(handles[0].fd, -1);
    });
});
