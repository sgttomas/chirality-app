"""Build an editable, synthetic outage comparison outside the desktop."""

import argparse
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory


CASE = Path(__file__).resolve().parents[1] / "docs/examples/maintenance-access/case.json"
RULES = ("Independent", "Staggered", "Withdrawn")
INK, MUTED, PAPER, RULE = "203744", "48616C", "F5F6F3", "D5DEDE"
TEAL, TINT, INPUT, BLUE = "176A62", "E4F2EE", "E7F0FA", "15508B"
WHITE, RUST, ROSE = "FFFFFF", "8A422B", "FCEAE2"


def read_case():
    return json.loads(CASE.read_text())


def build(data):
    # The workbook is an optional ordinary-file exercise. App has no spreadsheet runtime.
    from openpyxl import Workbook
    from openpyxl.chart import BarChart, Reference
    from openpyxl.chart.data_source import AxDataSource, StrRef
    from openpyxl.formatting.rule import CellIsRule
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter
    from openpyxl.worksheet.datavalidation import DataValidation
    from openpyxl.worksheet.page import PageMargins

    book = Workbook()
    book.remove(book.active)
    book.properties.creator = "Chirality"
    book.properties.title = data["title"] + " | Worked example"
    book.calculation.fullCalcOnLoad = True
    book.calculation.calcMode = "auto"

    def fill(color):
        return PatternFill("solid", fgColor=color)

    def sheet(name, last, color):
        tab = book.create_sheet(name)
        tab.sheet_view.showGridLines = False
        tab.sheet_view.zoomScale = 90
        tab.sheet_properties.pageSetUpPr.fitToPage = True
        tab.sheet_properties.tabColor = color
        tab.page_setup.orientation = "landscape"
        tab.page_setup.paperSize = tab.PAPERSIZE_A3
        tab.page_setup.fitToWidth = tab.page_setup.fitToHeight = 1
        tab.page_margins = PageMargins(left=.3, right=.3, top=.4, bottom=.4, header=.1, footer=.1)
        tab.print_area = f"A1:N{last}"
        tab.freeze_panes = "B5"
        for col in range(1, 15):
            tab.column_dimensions[get_column_letter(col)].width = 3 if col in (1, 14) else 11.5
        for row in range(1, last + 1):
            tab.row_dimensions[row].height = 22
        tab.row_dimensions[1].height = 9
        tab.oddFooter.left.text = "Chirality    /    Synthetic layout study"
        tab.oddFooter.right.text = "&A     ·     &P"
        return tab

    def put(tab, span, value, *, bg=WHITE, fg=INK, size=11, bold=False, align="left", fmt=None, edge=False):
        if ":" in span:
            tab.merge_cells(span)
        cell = tab[span.split(":")[0]]
        cell.value = value
        cell.fill = fill(bg)
        cell.font = Font(name="Calibri", size=size, bold=bold, color=fg)
        cell.alignment = Alignment(horizontal=align, vertical="center", indent=1 if align != "center" else 0,
                                   wrap_text=True)
        if fmt:
            cell.number_format = fmt
        if edge:
            cell.border = Border(bottom=Side(style="thin", color=RULE))
        return cell

    def banner(tab, name, label, description):
        tab.row_dimensions[2].height = 40
        put(tab, "B2:I2", name, bg=INK, fg=WHITE, size=21, bold=True)
        put(tab, "J2:M2", label, bg=INK, fg=WHITE, size=11, align="right")
        put(tab, "B3:M3", description, bg=PAPER, fg=MUTED, size=12)
        tab.row_dimensions[3].height = 28
        tab.row_dimensions[4].height = 10

    def band(tab, row, label):
        put(tab, f"B{row}:M{row}", label, bg=TEAL, fg=WHITE, size=11, bold=True)
        tab.row_dimensions[row].height = 24

    def label(tab, span, text):
        put(tab, span, text, bg=PAPER, fg=MUTED, size=10, bold=True)

    def option(tab, span, choices):
        put(tab, span, choices[0], bg=INPUT, fg=BLUE, bold=True, size=14)
        select = DataValidation(type="list", formula1='"' + ",".join(choices) + '"', allow_blank=False)
        select.showErrorMessage = True
        select.error = "Pick a listed option."
        tab.add_data_validation(select)
        select.add(span.split(":")[0])

    def number(tab, span, value, *, edit=False, fmt="0.0"):
        put(tab, span, value, bg=INPUT if edit else WHITE, fg=BLUE if edit else INK,
            bold=True, align="right", fmt=fmt, edge=True)

    def dimension(tab, span, value):
        number(tab, span, value, edit=True)
        positive = DataValidation(type="decimal", operator="greaterThan", formula1="0", allow_blank=False)
        positive.showErrorMessage = True
        positive.error = "Enter a positive dimension in metres."
        tab.add_data_validation(positive)
        positive.add(span.split(":")[0])

    plan = sheet("Comparison", 28, TEAL)
    sections = sheet("Widths", 26, INK)
    inputs = sheet("Inputs", 26, BLUE)
    records = sheet("Records", 24, RUST)
    banner(inputs, "Source accounts", "GA-12   /   GA-19",
           "Blue cells are trial inputs in metres. Both service faces run along the same straight length.")
    band(inputs, 5, "01     Unit envelopes")
    for col, title in [("B6:C6", "Source"), ("D6:E6", "Unit"), ("F6:G6", "Width"),
                       ("H6:I6", "Access strip"), ("J6:K6", "Length"), ("L6:M6", "Footprint, m²")]:
        label(inputs, col, title)
    for r, unit in enumerate(data["accounts"], 7):
        inputs.row_dimensions[r].height = 27
        put(inputs, f"B{r}:C{r}", unit["ref"], edge=True)
        put(inputs, f"D{r}:E{r}", unit["name"], bold=True, edge=True)
        for start, end, key in [("F", "G", "width"), ("H", "I", "access"), ("J", "K", "length")]:
            dimension(inputs, f"{start}{r}:{end}{r}", unit[key])
        number(inputs, f"L{r}:M{r}", f'=IF(AND(COUNT(F{r},J{r})=2,MIN(F{r},J{r})>0),F{r}*J{r},"")')
        put(inputs, f"B{r+3}:C{r+3}", unit["ref"], fg=TEAL, bold=True)
        put(inputs, f"D{r+3}:M{r+3}", unit["note"])
        inputs.row_dimensions[r+3].height = 30

    band(inputs, 13, "02     Two uses of the same pair")
    for span, text in [("B14:C14", "Drawing"), ("D14:F14", "Location"), ("G14:H14", "Width available"),
                       ("I14:J14", "Other width"), ("K14:M14", "What else must fit")]:
        label(inputs, span, text)
    for r, layout in enumerate(data["layouts"], 15):
        inputs.row_dimensions[r].height = 28
        put(inputs, f"B{r}:C{r}", layout["ref"], edge=True)
        put(inputs, f"D{r}:F{r}", layout["name"], edge=True)
        dimension(inputs, f"G{r}:H{r}", layout["available"])
        number(inputs, f"I{r}:J{r}", layout["fixed"], edit=True)
        put(inputs, f"K{r}:M{r}", "Utility rack" if layout["fixed"] else "Pair only", edge=True)

    band(inputs, 18, "03     Passages for the scratchpad")
    for r in (7, 8):
        row = 19 + (r - 7) * 2
        put(inputs, f"B{row}:M{row}", f'=B{r}&"  ·  "&D{r}&"  |  "&F{r}&" m wide, "&J{r}&" m long. "&D{r+3}&" Clear strip: "&H{r}&" m."',
            bg=PAPER, size=12)
        inputs.row_dimensions[row].height = 40
    put(inputs, "B23:M23", "Each strip is exclusive during use. The simple width check assumes parallel rectangular units, equal lengths and no other overlap.",
        fg=MUTED)
    put(inputs, "B24:M24", "Clearances are invented for this exercise. Actual layout, access and operating conditions require a separate engineering review.",
        fg=MUTED)
    inputs.row_dimensions[23].height = inputs.row_dimensions[24].height = 32

    banner(records, "Operating records", "EXAMPLE     /     2018–2027",
           "The earlier file has three possible versions. Use one at a time. The approved drawing and the current plan stay fixed.")
    band(records, 5, "01     Approved layout and current operating plan")
    for r, rec in [(6, data["decision"]), (7, data["current"])]:
        put(records, f"B{r}:C{r}", rec["ref"], fg=TEAL, bold=True, edge=True)
        put(records, f"D{r}:E{r}", rec["date"], edge=True)
        put(records, f"F{r}:M{r}", rec["record"], edge=True)
        records.row_dimensions[r].height = 42
    label(records, "B8:E8", "Strip drawn in D-18, m")
    number(records, "F8:G8", data["decision"]["access"])
    band(records, 10, "02     Earlier operating terms")
    for i, rec in enumerate(data["evidence"]):
        r = 11 + 2 * i
        put(records, f"B{r}:C{r}", rec["key"], bg=TINT, fg=TEAL, bold=True)
        put(records, f"D{r}:E{r}", rec["date"], bg=TINT)
        put(records, f"F{r}:M{r}", rec["ref"] + "  ·  " + rec["record"], bg=TINT)
        put(records, f"B{r+1}:M{r+1}", rec["conclusion"], fg=MUTED)
        records.row_dimensions[r].height = 38
        records.row_dimensions[r+1].height = 26

    band(records, 18, "03     Layout register")
    for span, text in [("B19:C19", "Reference"), ("D19:I19", "Recorded inputs"), ("J19:M19", "Responsible group")]:
        label(records, span, text)
    for r, row in enumerate(data["links"], 20):
        for left, right, value in zip("BDJ", "CIM", row, strict=True):
            put(records, f"{left}{r}:{right}{r}", value, edge=True)

    banner(plan, data["title"], "NEXT OUTAGE    /    " + data["date"].upper(), data["question"])
    for span, title in [("B5:E5", "R-7   ·   Arrangement to try"), ("F5:I5", "Evidence at original approval"),
                        ("J5:M5", "Current requirement   ·   OP-32")]:
        label(plan, span, title)
    option(plan, "B6:E6", RULES)
    option(plan, "F6:I6", [term["key"] for term in data["evidence"]])
    put(plan, "J6:M6", "Independent access", bg=PAPER, size=14, bold=True)
    plan.row_dimensions[6].height = 32
    put(plan, "B7:M7", "Change either blue selection. See Widths for the layout, Inputs for dimensions and Records for operating terms.",
        fg=MUTED, size=10)
    band(plan, 9, "01     Service strips and unit widths")
    for span, title in [("B10:E10", "Access width"), ("F10:I10", "Combined pair width"), ("J10:M10", "Change in strip area vs D-18")]:
        label(plan, span, title)
    dims = "Inputs!F7,Inputs!F8,Inputs!H7,Inputs!H8,Inputs!J7,Inputs!J8"
    valid = f'AND(COUNT({dims})=6,MIN({dims})>0,Inputs!J7=Inputs!J8)'
    access = f'=IF({valid},IF(B6="Independent",SUM(Inputs!H7,Inputs!H8),IF(B6="Staggered",MAX(Inputs!H7,Inputs!H8),"")),"")'
    for span, formula, fmt in [
        ("B11:E11", access, '0.0" m"'),
        ("F11:I11", '=IF(ISNUMBER(B11),Inputs!F7+Inputs!F8+B11,"")', '0.0" m"'),
        ("J11:M11", '=IF(ISNUMBER(B11),(B11-Records!F8)*Inputs!J7,"")', '+0.0" m²";-0.0" m²";0.0" m²"'),
    ]:
        put(plan, span, formula, fg=TEAL, bg=TINT, size=20, bold=True, fmt=fmt)
    plan.row_dimensions[11].height = 38
    put(plan, "B12:M12", '=IF(B6="Withdrawn","No shared rule. Both layouts need a new basis.",IF(NOT(ISNUMBER(B11)),"Check dimensions, equal lengths and the selected arrangement.",IF(B6="Staggered","Requires alternating access. This conflicts with OP-32 even if the pair fits.","Separate strips meet the access assumption in OP-32. Check each layout below.")))',
        bold=True, size=12)
    plan.row_dimensions[12].height = 32
    band(plan, 14, "02     Layout consequences")
    for span, title in [("B15:D15", "Location"), ("E15:F15", "Available, m"), ("G15:H15", "Needed, m"),
                        ("I15:J15", "Margin, m"), ("K15:M15", "Disposition")]:
        label(plan, span, title)
    for r in (16, 17):
        t = r - 1
        put(plan, f"B{r}:D{r}", f"=Inputs!D{t}", bold=True, edge=True)
        number(plan, f"E{r}:F{r}", f'=IF(AND(ISNUMBER(Inputs!G{t}),Inputs!G{t}>0),Inputs!G{t},"")')
        number(plan, f"G{r}:H{r}", f'=IF(AND(ISNUMBER(F11),ISNUMBER(Inputs!I{t}),Inputs!I{t}>=0),F11+Inputs!I{t},"")')
        number(plan, f"I{r}:J{r}", f'=IF(COUNT(E{r},G{r})=2,ROUND(E{r}-G{r},6),"")', fmt='+0.0;-0.0;0.0')
        put(plan, f"K{r}:M{r}", f'=IF(NOT(ISNUMBER(I{r})),"Hold",IF(I{r}<0,"Short of space",IF(B6="Independent","Fits this check","Conflicts with OP-32")))',
            bold=True, edge=True)
        plan.row_dimensions[r].height = 28
        plan.conditional_formatting.add(f"I{r}", CellIsRule(operator="lessThan", formula=["0"], fill=fill(ROSE),
                                                           font=Font(color=RUST, bold=True)))
    put(plan, "B18:M18", "North hall carries the entire pair plus its utility rack. A positive margin is unused width in this comparison.",
        fg=MUTED, size=10)
    band(plan, 20, "03     Revisit the basis")
    for r, caption, value in [(21, "Current plan", "=Records!F7"), (22, "Earlier file", None), (23, "Earlier decision", None)]:
        label(plan, f"B{r}:D{r}", caption)
        if value is None:
            n = 11 if r == 22 else 12
            value = f'=IF(F6=Records!B11,Records!{"F" if r == 22 else "B"}{n},IF(F6=Records!B13,Records!{"F" if r == 22 else "B"}{n+2},IF(F6=Records!B15,Records!{"F" if r == 22 else "B"}{n+4},"Check the selected evidence")))'
        put(plan, f"E{r}:M{r}", value, edge=True, bold=r == 23)
        plan.row_dimensions[r].height = 37
    put(plan, "B25:M25", "Who would have to agree before the two units could rely on taking turns again?", size=12, bold=True)
    put(plan, "B26:M26", "Compare the recorded inputs of R-7 with what makes the fit acceptable in each location.", fg=MUTED)
    put(plan, "B28:L28", "Synthetic dimensions and terms for exploration. No allowance for other design constraints.", bg=PAPER, fg=MUTED, size=10)
    put(plan, "M28", "1 / 4", bg=PAPER, fg=MUTED, size=10, align="right")
    banner(sections, "Width comparison", "R-7    /    L-14    +    L-29",
           "Read the coloured sections against the available width below each one. Only the width is to scale.")
    put(sections, "B5:M5", '=Comparison!B6&"    /    "&Comparison!B12', bg=TINT, fg=TEAL, bold=True)
    sections.row_dimensions[5].height = 33
    for col, title in zip("EFGHIJK", ["Unit A", "A access", "Shared", "B access", "Unit B", "Rack", "Available"], strict=True):
        label(sections, col + "20", title)
    label(sections, "B20:D20", "Dimensions, m")
    label(sections, "L20:M20", "Total width")
    for r, line in [(21, 16), (23, 17)]:
        for row, suffix in [(r, "need"), (r + 1, "limit")]:
            put(sections, f"B{row}:D{row}", f'=Comparison!B{line}&"  /  {suffix}"', edge=True)
        terms = [
            "Inputs!F7", 'IF(Comparison!B6="Independent",Inputs!H7,0)',
            'IF(Comparison!B6="Staggered",Comparison!B11,0)',
            'IF(Comparison!B6="Independent",Inputs!H8,0)', "Inputs!F8", f"Inputs!I{line-1}",
        ]
        for col, term in zip("EFGHIJ", terms, strict=True):
            number(sections, col + str(r), f'=IF(ISNUMBER(Comparison!G{line}),{term},"")', fmt='0.0;-0.0;"–"')
        number(sections, f"L{r}:M{r}", f'=IF(COUNT(E{r}:J{r})=6,SUM(E{r}:J{r}),"")')
        number(sections, f"K{r+1}", f"=Comparison!E{line}")
        number(sections, f"L{r+1}:M{r+1}", f"=K{r+1}")

    chart = BarChart()
    chart.type = "bar"
    chart.grouping = "stacked"
    chart.overlap = 100
    chart.gapWidth = 48
    chart.legend.position = "b"
    chart.x_axis.scaling.orientation = "maxMin"
    chart.y_axis.crosses = "max"
    chart.y_axis.scaling.min = 0
    chart.y_axis.numFmt = '0.0" m"'
    chart.width, chart.height = 23.2, 10.2
    chart.add_data(Reference(sections, min_col=5, max_col=11, min_row=20, max_row=24), titles_from_data=True)
    categories = Reference(sections, min_col=2, min_row=21, max_row=24)
    for series, color in zip(chart.series, [INK, "319886", "AB613B", "83C5BA", BLUE, "A98444", "C8D4D9"], strict=True):
        series.cat = AxDataSource(strRef=StrRef(f=str(categories)))
        series.graphicalProperties.solidFill = color
        series.graphicalProperties.line.noFill = True
    sections.add_chart(chart, "B6")
    put(sections, "B26:M26", "Withdrawing R-7 leaves the two limits visible. The separate access demands remain on Inputs.",
        bg=PAPER, fg=MUTED)
    return book


def exercise(book):
    matrix = {sheet.title: list(sheet.values) for sheet in book}
    script = Path(__file__).with_name("maintenance") / "compare.mjs"
    if not (script.parent / "node_modules/hyperformula/package.json").is_file():
        raise ValueError("Install the isolated comparison tools with npm ci --prefix tools/maintenance --ignore-scripts")
    output = subprocess.check_output(["node", script], input=json.dumps(matrix), text=True)
    print("Independent, staggered and withdrawn rules, all three records, two rack widths and restoration agree.")
    print("Rejected a smaller shared strip, a false fit and a missing rack on the staggered branch.")
    return json.loads(output)


def verify_recalculated(path):
    """Compare the original case after calculation with independently worked results."""
    from openpyxl import load_workbook
    from openpyxl.formula.tokenizer import Tokenizer

    def signature(value):
        parts = []
        for token in Tokenizer(value).items:
            text = token.value
            if token.subtype == "RANGE":
                for title in example.sheetnames:
                    text = text.replace(f"'{title}'!", f"{title}!")
            parts.append((token.type, token.subtype, text))
        return parts

    example = build(read_case())
    reference = load_workbook(path)
    for sheet in example:
        for row in sheet:
            for cell in row:
                if cell.value is None:
                    continue
                observed = reference[sheet.title][cell.coordinate].value
                if cell.data_type == "f" and isinstance(observed, str) and signature(observed) == signature(cell.value):
                    continue
                if observed != cell.value and not (cell.value == "" and observed is None):
                    raise ValueError(f"Changed reference or formula at {sheet.title}!{cell.coordinate}")
    expected = exercise(reference)
    book = load_workbook(path, data_only=True)
    for sheet in reference:
        for row in sheet:
            for cell in row:
                if cell.data_type != "f":
                    continue
                value = expected[sheet.title][cell.row - 1][cell.column - 1]
                observed = book[sheet.title][cell.coordinate].value
                if type(observed) in (int, float):
                    observed = round(observed, 6)
                if type(observed) is bool or observed != value:
                    raise ValueError(f"Wrong result at {sheet.title}!{cell.coordinate}. Check the inputs and recalculate.")
    print("Original records, formulas and all saved formula results agree.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path, nargs="?", help="Path to the example .xlsx workbook")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--verify", action="store_true", help="Check the original case after recalculation and saving")
    mode.add_argument("--exercise", action="store_true", help="Recalculate an isolated workbook across the worked cases")
    args = parser.parse_args()
    if args.exercise:
        from openpyxl import load_workbook
        if args.destination:
            parser.error("--exercise creates its own temporary workbook")
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "access.xlsx"
            build(read_case()).save(path)
            exercise(load_workbook(path))
        return
    if not args.destination:
        parser.error("Provide the workbook path")
    if args.verify:
        return verify_recalculated(args.destination)
    if args.destination.suffix != ".xlsx":
        parser.error("Choose a new .xlsx file")
    book = build(read_case())
    with args.destination.open("xb") as handle:
        book.save(handle)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, KeyError, ImportError, subprocess.CalledProcessError) as error:
        raise SystemExit(f"Maintenance comparison failed. {error}") from None
