// Evaluate the formulas read back from a generated workbook against the independently worked case.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HyperFormula } from "hyperformula";

const tables = JSON.parse(readFileSync(0, "utf8"));
const baseline = [5.4, 16.4, 21.6, 16.4, 17.6, -2.4, 1, "Short of space", "Fits this check"];
const staggered = [3, 14, 0, 14, 15.2, 0, 3.4, "Conflicts with OP-32", "Conflicts with OP-32"];
const withdrawn = ["", "", "", "", "", "", "", "Hold", "Hold"];
const guidance = {
  Independent: "Separate strips meet the access assumption in OP-32. Check each layout below.",
  Staggered: "Requires alternating access. This conflicts with OP-32 even if the pair fits.",
  Withdrawn: "No shared rule. Both layouts need a new basis.",
};

function exercise(book) {
  const calc = HyperFormula.buildFromSheets(book, { licenseKey: "gpl-v3" });
  const address = (cell, sheet = "Comparison") => calc.simpleCellAddressFromString(cell, calc.getSheetId(sheet));
  const get = (cell, sheet) => calc.getCellValue(address(cell, sheet));
  const put = (cell, value, sheet) => calc.setCellContents(address(cell, sheet), [[value]]);
  const read = (cells, sheet) => cells.map(cell => get(cell, sheet));
  const observed = () => read(["B11", "F11", "J11", "G16", "G17", "I16", "I17", "K16", "K17"]);
  const inputs = () => read(["F7", "F8", "H7", "H8", "L7", "L8", "B19", "B21"], "Inputs");
  const original = calc.getAllSheetsValues();
  const sources = inputs();
  assert.deepEqual(sources.slice(0, 6), [6, 5, 2.4, 3, 54, 45]);
  assert.deepEqual(observed(), baseline, "Original independent access");
  assert.deepEqual(read(["B6", "F6"]), ["Independent", "Standing"]);
  assert.deepEqual(read(["L21", "L22", "L23", "L24"], "Widths"), [16.4, 14, 17.6, 18.6]);
  for (const [record, evidence, statement] of [
    ["Standing", "OP-17  ·  Operations will schedule the two crews separately for all outages until this agreement is superseded.",
      "The agreement supported alternating access in 2018. The operating requirement has since changed."],
    ["One outage", "OP-17  ·  Operations will schedule the two crews separately for the June 2018 outage only.",
      "One outage was covered. The original decision assumed more than the agreement promised."],
    ["Missing", "Search log  ·  The archive search found the approved drawing and no copy of the operating agreement.",
      "The earlier terms are unknown. The drawing alone cannot establish how long the agreement lasted."],
  ]) {
    put("F6", record);
    for (const [rule, expected] of [
      ["Staggered", staggered], ["Independent", baseline], ["Withdrawn", withdrawn], ["Independent", baseline],
    ]) {
      put("B6", rule);
      const step = record + " / " + rule;
      assert.deepEqual(observed(), expected, step);
      assert.equal(get("B12"), guidance[rule], step + " guidance");
      assert.equal(get("B5", "Widths"), rule + "    /    " + guidance[rule], step + " chart heading");
      assert.deepEqual(inputs(), sources, "The source accounts must not move");
      assert.deepEqual(read(["L21", "L22", "L23", "L24"], "Widths"), [expected[3], 14, expected[4], 18.6]);
      assert.equal(get("E21"), "Both units require independent access at any time, including simultaneous unplanned work.");
      assert.equal(get("E22"), evidence, step + " earlier record");
      assert.equal(get("E23"), statement, step + " earlier decision");
    }
  }
  put("F6", "Standing");
  assert.deepEqual(calc.getAllSheetsValues(), original, "Reversing the choices must restore every value");
  put("I16", 3, "Inputs");
  assert.deepEqual(observed(), [5.4, 16.4, 21.6, 16.4, 19.4, -2.4, -0.8, "Short of space", "Short of space"]);
  put("B6", "Staggered");
  assert.deepEqual(observed(), [3, 14, 0, 14, 17, 0, 1.6, "Conflicts with OP-32", "Conflicts with OP-32"]);
  put("I16", 1.2, "Inputs");
  assert.deepEqual(observed(), staggered);
  // Unit A now governs. Unit B and the approved drawing still say 3 m.
  put("H7", 4, "Inputs");
  assert.deepEqual(observed(), [4, 15, 9, 15, 16.2, -1, 2.4, "Short of space", "Conflicts with OP-32"],
    "Wider strip on Unit A");
  assert.deepEqual(read(["G21", "G23", "L21", "L23"], "Widths"), [4, 4, 15, 16.2]);
  put("H7", 2.4, "Inputs");
  assert.deepEqual(observed(), staggered);
  put("B6", "Independent");
  assert.deepEqual(calc.getAllSheetsValues(), original);
  for (const [cell, change] of [["J8", 10], ["F7", 0], ["H7", -1], ["H8", null]]) {
    const prior = get(cell, "Inputs");
    put(cell, change, "Inputs");
    assert.deepEqual(observed(), withdrawn);
    put(cell, prior, "Inputs");
    assert.deepEqual(calc.getAllSheetsValues(), original);
  }
  return original;
}

const result = exercise(tables);
// Every planted defect agrees with the initial decision. Require the specific differing step.
for (const [row, column, rule, replacement, failure] of [
  [11, "B", "Staggered", "MIN(Inputs!H7,Inputs!H8)", /Standing \/ Staggered/],
  [16, "K", "Staggered", '"Fits this check"', /Standing \/ Staggered/],
  [17, "G", "Staggered", "F11", /Standing \/ Staggered/],
  [12, "B", "Staggered", '"' + guidance.Independent + '"', /Standing \/ Staggered guidance/],
  [12, "B", "Withdrawn", '"' + guidance.Independent + '"', /Standing \/ Withdrawn guidance/],
  [11, "B", "Staggered", "Inputs!H8", /Wider strip on Unit A/],
  [11, "B", "Staggered", "Records!F8", /Wider strip on Unit A/],
]) {
  const faulty = structuredClone(tables);
  const cells = faulty.Comparison[row - 1];
  const index = column.charCodeAt(0) - 65;
  cells[index] = `=IF(B6="${rule}",${replacement},${cells[index].slice(1)})`;
  assert.throws(() => exercise(faulty), failure);
}
process.stdout.write(JSON.stringify(result));
