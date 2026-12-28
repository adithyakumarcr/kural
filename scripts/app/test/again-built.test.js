const test = require("node:test"), assert = require("node:assert/strict"), { next } = require("../../again-built");
const GONE = "The job was not acquired by Runner of type hosted even after multiple attempts", why = (map) => async (j) => map[j.name] || [];
test("only jobs that got no computer are started again", async () => {
  const mac = { name: "macos", conclusion: "cancelled", steps: [] }, ok = { name: "linux", conclusion: "success", steps: [] }, red = { name: "windows", conclusion: "failure", steps: [{ conclusion: "failure" }] }, done = { status: "completed", conclusion: "failure" };
  assert.equal(await next(null, [], why({})), "wait"); assert.equal(await next({ status: "in_progress" }, [], why({})), "wait"); assert.equal(await next({ status: "completed", conclusion: "success" }, [], why({})), "done");
  assert.equal(await next(done, [mac, ok], why({ macos: [GONE] })), "again");
  assert.deepEqual(await next(done, [mac, red], why({ macos: [GONE] })), ["windows"], "a real failure needs a person");
  assert.deepEqual(await next(done, [mac], why({})), ["macos"], "cancelled by hand or by a newer push stays so");
  assert.deepEqual(await next(done, [{ ...mac, steps: [{ conclusion: "failure" }] }], why({ macos: [GONE] })), ["macos"]);
});
