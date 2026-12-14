# Maintenance access

**What would you recommend for the next outage, and why?**

This is a worked example with invented dimensions and operating terms.
Use it to compare the ordinary file with the scratchpad. It contains
the alternative records and expected results, so keep it out of a fresh
participant’s brief.

## Try the workbook

From the App root with Python 3.12 or newer and openpyxl 3.1.5 available,
choose a new path outside the checkout.

```sh
python3 tools/maintenance_access.py /tmp/maintenance-access.xlsx
```

Open the workbook in a spreadsheet that recalculates formulas.
The authoring package is used only to make the workbook. The desktop
does not read the file or require that package.

1. In **Comparison**, change B6 from **Independent** to **Staggered**.
   Look at **Widths**. The east bay now fits. Check the access terms
   in **Records** before using that result.
2. In F6 switch from **Standing** to **One outage** to **Missing**.
   These are alternative versions of one earlier file. Compare what
   you can say about the 2018 decision with what you would do today.
3. Set B6 to **Withdrawn**. Both layouts lose their working width.
   The two source accounts, the original drawing and the available
   widths remain. Select **Independent** to restore the calculation.
4. On **Inputs**, change the north hall’s utility rack in I16 from
   1.2 m to 3.0 m. Check which margin changes and reverse the edit.
   The units and their relationship did not change.

## Try the same change in the scratchpad

Use the [opt-in study](../../../apps/desktop/README.md#try-two-accounts).
Copy the two passages from **Inputs** B19 and B21 into separate accounts.
For the relationship, try “Both crews can work at once. Keep separate
strips.” Choose **Try a variation**, enter “Only one crew at a time.
Share the wider strip.” and keep a separate copy. Try another change,
edit an original and discard the variation. Withdraw the relationship.
You can leave without asking an agent or saving anything.

The study preserves the wording and the passages each variation used.
The workbook calculates the consequences. Moving the text does not
move the calculation. An engineer still has to judge which operating
terms are supported and who can agree to a change.

## Check the result

Both units have a 9 m service face. Each crew needs the entire strip
during its work. Independent access requires 2.4 + 3.0 = 5.4 m.
Alternating access takes the greater of the two widths, 3.0 m.
The extra 2.4 m across 9 m is 21.6 m². The check assumes straight,
parallel faces of equal length and omits all other design constraints.

| Arrangement | Pair width | East bay margin | North hall margin with rack | Current access terms |
| --- | ---: | ---: | ---: | --- |
| Independent | 16.4 m | −2.4 m | +1.0 m | Consistent |
| Staggered | 14.0 m | 0.0 m | +3.4 m | Conflicts with OP-32 |
| Withdrawn | Unknown | Unknown | Unknown | Needs a new basis |

With a 3.0 m rack the independent arrangement is 0.8 m too wide
for the north hall. The east bay result stays the same.

A standing agreement supports the original assumption until the new
requirement took effect. A one-outage agreement left the lifetime
assumption unsupported from the start. A missing record establishes
neither account. L-14 and L-29 both use R-7. The layout register
records the two unit inputs, but leaves out the operating decision on
which sharing relies and the group responsible for it. A drawing that
still fits cannot supply either fact.

The [case](case.json) is the editable source for regeneration.

## Carry the correction to another job

The [single-file draft](reconciliation/WORKFLOW.md) asks for a check
of the operating terms separately from the dimensions. It contains no
case-specific answer. Try it on a different use of the same arrangement
or with a record missing. The [desktop guide](../../../apps/desktop/README.md#try-a-correction-before-keeping-it)
describes inspection, refusal and a separate choice to keep a method.
This draft deliberately shares the name `reconciliation` with a Library
entry. It has no effect on discovery here.

## Exercise the calculation

With openpyxl 3.1.5 already available, run the following from the App
root. The optional comparison uses HyperFormula 3.1.0 in a separate
development package. Neither the library nor its dependencies enter
the App build. This is a local comparison, separate from the hosted
desktop tests.

```sh
npm ci --prefix tools/maintenance --ignore-scripts
npm test --prefix tools/maintenance
```

The check generates and reopens a temporary workbook. It recalculates
the actual formulas against the table above for all three earlier
records and checks what both sheets say about OP-32. It varies the rack
width, then makes Unit A’s strip the wider one at 4.0 m. The staggered
pair now needs 15.0 m. It restores the original values and checks that
seven wrong formulas that agree at startup fail at the expected step.

To check the original case, let the spreadsheet recalculate and save a
copy with the original selections and dimensions. Run
`python3 tools/maintenance_access.py --verify /tmp/maintenance-access.xlsx`
on that copy with the same tools. This checks the reference records,
formulas and every saved formula result. A flat export with identical numbers
or a workbook without calculated results cannot pass.

The [recorded comparison](../../../apps/desktop/src/study/maintenance.test.tsx)
uses synthetic passages and ordinary arithmetic. It cannot establish
that someone independently discovered the missing connection.
