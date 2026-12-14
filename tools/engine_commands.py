"""Compare the selected adapter and client at their declarations and forwarding sites."""

from pathlib import Path
import re

from engine_pins import expect


def capture(pattern, text, name):
    matches = re.findall(pattern, text, re.M | re.S)
    expect(len(matches) == 1, f"Expected one {name}, found {len(matches)}")
    return matches[0]


def names(text, label, *, quoted=True):
    parts = [s.strip() for s in text.rstrip().removesuffix(",").split(",")]
    pattern = r'"[a-z_]+"' if quoted else r"[a-z_]+"
    expect(all(re.fullmatch(pattern, name) for name in parts) and len(parts) == len(set(parts)),
           f"Unexpected or repeated command in {label}")
    return {s.strip('"') for s in parts}


def to_web(rust):
    if rust.startswith("Vec<") and rust.endswith(">"):
        return f"Array<{to_web(rust[4:-1])}>"
    if rust.startswith("Option<") and rust.endswith(">"):
        return to_web(rust[7:-1]) + " | null"
    return {"PathBuf": "string", "String": "string", "()": "void"}.get(rust, rust)


def arguments(text):
    if not text:
        return []
    pairs = []
    for arg in text.split(","):
        name, separator, kind = arg.strip().partition(":")
        expect(separator and name and kind.strip(), f"Unrecognized argument {arg}")
        pairs.append((name, kind.strip().removeprefix("&")))
    return pairs


def key(name):
    expect(re.fullmatch("[a-z]+(?:_[a-z]+)*", name), f"Check Tauri's camel-case mapping for {name}")
    prefix, *rest = name.split("_")
    return prefix + "".join(word.capitalize() for word in rest)


def check_commands(engine: Path, ui: Path):
    native = (engine / "crates/tauri/src/lib.rs").read_text()
    handlers = (engine / "crates/tauri/src/commands.rs").read_text()
    api = (engine / "crates/core/src/engine.rs").read_text()
    commands = (ui / "src/engine/commands.ts").read_text()
    client = (ui / "src/engine/client.ts").read_text()
    transport = (ui / "src/tauri/index.ts").read_text()
    count, values = capture(r"^pub const COMMANDS: \[&str; (\d+)\] = \[(.*?)\];", handlers, "native command list")
    capture(r"^pub use commands::COMMANDS;$", native, "adapter command export")
    family = names(values, "native command list")
    expect(int(count) == len(family), "Native command count changed")
    registered = capture(r"tauri::generate_handler!\[(.*?)\];", handlers, "adapter registrations")
    exposed = capture(r"^export const engineCommands = \[(.*?)\] as const;", commands, "UI command list")
    for where, actual in (("adapter registrations", names(registered, "handler", quoted=False)),
                          ("UI command list", names(exposed, "client"))):
        expect(actual == family, f"Different {where}: {sorted(family ^ actual)}")

    for constant, prop, value in (("PREFIX", "enginePrefix", "engine:"), ("EVENT", "engineEvent", "engine")):
        rust = capture(rf'^pub const {constant}: &str = "([^"]+)";', native, constant)
        web = capture(rf'^export const {prop} = "([^"]+)";', commands, prop)
        expect(rust == web == value, f"Unexpected {constant} or {prop}")
    capture(r"^  invoke: [^\n]+ => invoke<T>\(enginePrefix \+ command, args\),$", transport, "transport invocation")
    capture(r"^  listen: [^\n]+ => listen<T>\(event, \(e\) => handler\(e.payload\)\),$", transport, "transport listener")
    capture(r"^    subscribe: \(onEvent, onMark\) => t\.listen<Numbered \| Mark>\(engineEvent,", client, "event listener")
    capture(r"^pub struct Mark \{\s*pub last: u64,\s*\}", native, "native mark")
    capture(r"^export interface Mark \{\s*last: number;\s*\}", client, "client mark")

    functions = re.findall(
        r'^#\[tauri::command\(rename = "engine:(\w+)"\)\]\s*async fn (\w+)\(s: S<\'_>([^)]*)\)'
        r' -> Result<([^\n]+)> \{\n(.*?)^\}', handlers, re.M | re.S)
    expect(len(functions) == len(family) == handlers.count("#[tauri::command")
           and {row[0] for row in functions} == family, "Adapter commands and handlers differ")

    interface = capture(r"^export interface Operations \{(.*?)^\}", commands, "Operations")
    extension = capture(r"^export interface EngineClient extends Operations \{(.*?)^\}", client, "EngineClient")
    capture(r"^    \.\.\.operations\(t\),$", client, "client operations")
    interface += extension
    methods = re.findall(r"^  (\w+)\(([^\n]*)\): Promise<([^\n]+)>;", interface, re.M)
    expected = {key(name) for name in family} | {"subscribe"}
    expect({method for method, *_ in methods} == expected and len(methods) == len(expected),
           "EngineClient and command list differ")
    signatures = {method: (args, result) for method, args, result in methods}
    calls = re.findall(r'^    (\w+): \(([^)]*)\) => t\.invoke\("(\w+)"(?:, \{ ([^}]+) \})?\),', commands, re.M)
    expect(len(calls) == len(family) == commands.count("t.invoke(")
           and {row[2] for row in calls} == family, "Client invokes a different command set")
    forwards = {name: (method, params, sent) for method, params, name, sent in calls}
    for name, function, params, result, body in functions:
        expect(function == name, f"Renamed adapter command {name}")
        args = arguments(params.removeprefix(", "))
        names_only = ", ".join(arg for arg, _ in args)
        wire = ", ".join(key(arg) for arg, _ in args)
        method = key(name)
        expect(forwards[name] == (method, wire, wire), f"Client forwards different arguments to {name}, expected {wire}")
        js_args, js_result = signatures[method]
        web_args = [(key(param) + "?", "TurnSettings") if kind == "Option<TurnSettings>"
                    else (key(param), to_web(kind)) for param, kind in args]
        expect(arguments(js_args) == web_args and js_result == to_web(result), f"Client signature differs for {name}")

        actual, output = capture(rf"^    pub (?:async )?fn {name}\(&self([^)]*)\)(?: -> ([^\n]+))? \{{",
                                 api, f"Engine method {name}")
        bare = output[7:-1] if output.startswith("Result<") and output.endswith(">") else output or "()"
        core = [(arg, {"str": "String", "Option<&ThreadId>": "Option<ThreadId>"}.get(kind, kind))
                for arg, kind in arguments(actual.removeprefix(", "))]
        expect(core == args and bare == result, f"Engine signature differs for {name}")
        passed = capture(rf"started\(&s\)\.await\?\.{name}\(((?:[a-z_, &]|\.as_ref\(\))*)\)", body,
                         f"forwarding site for {name}")
        expect(passed.replace("&", "").replace(".as_ref()", "") == names_only,
               f"Adapter forwards different arguments to {name}")
    return sorted(family)
