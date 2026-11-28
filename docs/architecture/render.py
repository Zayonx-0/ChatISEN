"""Export the C4 workspace and render its views locally as SVG. Requires PyYAML for the contracts."""

import argparse
import hashlib
import json
import re
import subprocess
import textwrap
from pathlib import Path
from tempfile import TemporaryDirectory

import contracts
from global_view import render_global_view
from global_view_demo import render_global_view as render_demo_view
from infra_view import render_infra_view
from mcd_view import render_mcd_view
from modules_view import render_modules_view
from schema import physical_views

GLOBAL_VIEW = "05-architecture-globale"
DEMO_VIEW = "25-demo-globale"  # Archive du 25 novembre
# Board published before the second review (tag archi-microservices-v1). Frozen, never regenerated.
FROZEN_VIEW = "26-cible-microservices"
FROZEN_SHA256 = "55f57a21aaaacc05936643ff2b0f38d39053aa3cfc76eb8c930c8d35bde31d38"
DRAWN = {"30-infrastructure": render_infra_view, "31-modules": render_modules_view, "32-mcd": render_mcd_view}
CONTRACT_VIEW = "33-contrats-api"


def run(*args):
    subprocess.run(args, check=True)


def inventory_tables(document, requested):
    """Embed the named inventory tables in the offline reader."""
    tables = {}
    for section in re.split(r"^## ", document, flags=re.M)[1:]:
        title, _, body = section.partition("\n")
        if title not in requested:
            continue
        rows = [
            [cell.strip() for cell in line.strip("|").split("|")]
            for line in body.splitlines() if line.startswith("|")
        ]
        if len(rows) < 3 or any(len(row) != len(rows[0]) for row in rows):
            raise ValueError(f"Invalid inventory table: {title}")
        tables[title] = [rows[0], *rows[2:]]
    if set(tables) != requested:
        raise ValueError(f"Unknown inventory tables: {requested - set(tables)}")
    return tables


def sequence_source(source, title):
    """Map the Structurizr sequence export to PlantUML participants and steps."""
    participants = {}
    lines = [
        "@startuml",
        "skinparam backgroundColor white",
        "skinparam shadowing false",
        "skinparam defaultFontName SansSerif",
        "skinparam defaultFontColor #10283F",
        "skinparam sequenceParticipantBackgroundColor #E8F1FA",
        "skinparam sequenceParticipantBorderColor #38678E",
        "skinparam sequenceLifeLineBorderColor #8DA6BC",
        "skinparam sequenceArrowColor #37516E",
        "hide footbox",
        "autonumber",
        title,
    ]
    for line in source.splitlines():
        if line.startswith("title "):
            continue
        elif line.startswith("participant "):
            _, _, name = line.rpartition(" as ")
            alias = f"p{len(participants)}"
            participants[name] = alias
            label = r"\n".join(textwrap.wrap(name, width=24))
            lines.append(f'participant "{label}" as {alias}')
        elif line.strip():
            match = re.fullmatch(r"(.+?)(-->|->)(.+?): (.+)", line)
            if match is None:
                raise ValueError(f"Unexpected sequence export line: {line}")
            source, arrow, destination, message = match.groups()
            label = r"\n".join(textwrap.wrap(message, width=62, break_on_hyphens=False))
            lines.append(f"{participants[source]} {arrow} {participants[destination]}: {label}")
    lines.append("@enduml")
    return "\n".join(lines) + "\n"


def check_http_routes(root, openapi):
    route = re.compile(r"""\bapp\.(get|post|patch|put|delete)\(\s*['"]/api/v1(/[^'"]*)['"]""")
    registered = {
        (method.upper(), re.sub(r":(\w+)", r"{\1}", path))
        for handler in (root / "apps/api/src").rglob("*.ts")
        for method, path in route.findall(handler.read_text(encoding="utf-8"))
    }
    declared = {(verb, path) for verb, path, _ in contracts.operations(openapi)}
    http_routes = registered - {("GET", "/ws")}
    if declared != http_routes:
        raise ValueError(f"OpenAPI differs from Fastify routes: {sorted(declared ^ http_routes)}")


def render_external(cli, plantuml, workspace, output, openapi, migrations, expected, levels):
    model = workspace.with_name("c4.dsl")
    details = workspace.parent / "details"
    appendix = details / "vues.dsl"
    style = (details / "style.iuml").read_text(encoding="utf-8")
    run("bash", str(cli), "validate", "-workspace", str(appendix))
    with TemporaryDirectory(prefix="chatisen-diagrams-") as temp:
        work = Path(temp)
        for fmt in ("plantuml", "websequencediagrams"):
            run("bash", str(cli), "export", "-workspace", str(appendix), "-format", fmt, "-output", str(work))

        sources = []
        for diagram in sorted(work.glob("structurizr-*.puml")):
            if diagram.stem.endswith("-key"):
                continue
            name = diagram.stem.removeprefix("structurizr-")
            source = diagram.with_suffix(".wsd")
            puml = work / f"{name}.puml"
            exported = diagram.read_text(encoding="utf-8")
            if source.exists():
                title = next(line for line in exported.splitlines() if line.startswith("title "))
                content = sequence_source(source.read_text(encoding="utf-8"), re.sub(r"</?size(?::\d+)?>", "", title))
            else:
                content = exported.replace(
                    "@startuml\n",
                    "@startuml\n!pragma layout smetana\nskinparam backgroundColor white\n",
                    1,
                )
            puml.write_text(content, encoding="utf-8")
            sources.append(puml)

        if not sources:
            raise RuntimeError("Structurizr did not export any diagrams")
        implementation = [(path.stem, path.read_text(encoding="utf-8").replace("!include style.iuml", style))
                          for path in sorted(details.glob("*.puml"))]
        generated = [(CONTRACT_VIEW, contracts.rest_uml(openapi, style)),
                     ("34-schemas-json", contracts.schema_uml(openapi, style))]
        for name, content in [*implementation, *generated, *physical_views(migrations, style)]:
            puml = work / f"{name}.puml"
            if puml in sources:
                raise ValueError(f"Duplicate view key {name}")
            puml.write_text(content, encoding="utf-8")
            sources.append(puml)
        if {p.stem for p in sources} != expected:
            raise ValueError("The viewer catalogue and the exported view keys must match")
        run("java", "-Djava.awt.headless=true", "-jar", str(plantuml), "-failfast2", "-tsvg", "-charset", "UTF-8", *map(str, sources))
        # Le workspace référence le SVG du MLD lors de sa validation.
        (work / "svg").mkdir()
        for source in sources:
            (work / "svg" / source.with_suffix(".svg").name).write_bytes(source.with_suffix(".svg").read_bytes())
        (work / model.name).write_bytes(model.read_bytes())
        (work / workspace.name).write_bytes(workspace.read_bytes())
        run("bash", str(cli), "validate", "-workspace", str(work / workspace.name))
        run("bash", str(cli), "export", "-workspace", str(work / workspace.name), "-format", "json", "-output", str(work))
        exported = json.loads((work / "workspace.json").read_text(encoding="utf-8"))
        native_keys = {view["key"] for kind, group in exported["views"].items() if kind.endswith("Views")
                       for view in group}
        if native_keys != set(levels):
            raise ValueError(f"The Structurizr workspace and the four main levels differ: {native_keys ^ set(levels)}")
        output.mkdir(exist_ok=True)
        for source in sources:
            svg = source.with_suffix(".svg")
            (output / svg.name).write_bytes(svg.read_bytes())


def render(cli=None, plantuml=None):
    workspace = Path(__file__).with_name("workspace.dsl")
    output = workspace.parent / "svg"
    folder = workspace.parent
    openapi = contracts.load(folder / "api" / "openapi.yaml")
    asyncapi = contracts.load(folder / "api" / "asyncapi.yaml")
    contracts.check_openapi(openapi)
    contracts.check_asyncapi(asyncapi)
    check_http_routes(folder.parent.parent, openapi)
    migrations = {path.name: path.read_text(encoding="utf-8") for path in
                  sorted((folder.parent.parent / "db" / "migrations").glob("*.sql"))}
    catalogue = json.loads((folder / "vues.json").read_text(encoding="utf-8"))
    levels = [view["id"] for view in catalogue[:4]]
    extras = [view["id"] for view in catalogue[5:]]
    if ([key[:3] for key in levels] != ["01-", "02-", "03-", "04-"] or catalogue[4]["id"] != GLOBAL_VIEW
            or extras != [*DRAWN, CONTRACT_VIEW]):
        raise ValueError("Expected four C4 levels, the global board, then the dedicated views")
    records = [record for level in catalogue for record in (level, *level["details"])]
    listed = [record["id"] for record in records]
    drawn = {GLOBAL_VIEW, DEMO_VIEW, FROZEN_VIEW, *DRAWN}
    if len(set(listed)) != len(listed) or not drawn <= set(listed):
        raise ValueError("The viewer catalogue must list each diagram once")
    external = set(listed) - drawn
    if cli is not None:
        render_external(cli, plantuml, workspace, output, openapi, migrations, external, levels)
    elif any(not (output / f"{key}.svg").is_file() for key in external):
        raise ValueError("Missing SVGs: run the full render first")
    for view in records:
        for label, link in view["links"]:
            if not link.startswith("https://") and not (folder / link.split("#")[0]).is_file():
                raise ValueError(f"{view['id']}: missing source {label}: {link}")
    # A classic script works from file:// in Safari and Chromium, without fetch or a local server.
    requested = {name for record in records for name in record.get("tables", [])}
    documents = ("infrastructure-gcp.md", "dossier-architecture.md")
    inventory = "\n".join((folder / name).read_text(encoding="utf-8") for name in documents)
    contract_tables = {"Routes REST": contracts.rest_table(openapi),
                       "Topics WebSocket": contracts.topic_table(asyncapi)}
    tables = inventory_tables(inventory, requested - set(contract_tables))
    tables.update({name: rows for name, rows in contract_tables.items() if name in requested})
    presentation = render_global_view()
    flow_ids = {flow.split()[0] for flow, *_ in tables["Flux de la cible"][1:]}
    visible_labels = presentation.split("</style>", 1)[1]
    if set(re.findall(r"\bT\d{2}\b", visible_labels)) != flow_ids:
        raise ValueError("The global diagram and the inventory must reference the same flows")
    output.mkdir(exist_ok=True)
    (output / f"{GLOBAL_VIEW}.svg").write_text(presentation, encoding="utf-8")
    # The original renderer joins its parts with a plain newline, as it did when it was published.
    (output / f"{DEMO_VIEW}.svg").write_text(render_demo_view(), encoding="utf-8")
    for name, draw in DRAWN.items():
        (output / f"{name}.svg").write_text(draw(), encoding="utf-8")
    if hashlib.sha256((output / f"{FROZEN_VIEW}.svg").read_bytes()).hexdigest() != FROZEN_SHA256:
        raise ValueError("The archived microservices board must stay unchanged")
    viewer_data = {"views": catalogue, "migrations": migrations,
                   "inventory": tables, "pending": sorted(external) if cli is None else []}
    (folder / "lecteur.js").write_text("const architecture = " + json.dumps(
        viewer_data, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--python-only", action="store_true", help="regenerate the Python SVGs and offline reader")
    parser.add_argument("structurizr_cli", type=Path, nargs="?", help="path to structurizr.sh")
    parser.add_argument("plantuml_jar", type=Path, nargs="?", help="path to the PlantUML jar")
    args = parser.parse_args()
    if args.python_only and not (args.structurizr_cli or args.plantuml_jar):
        render()
    elif not args.python_only and args.structurizr_cli and args.plantuml_jar:
        render(args.structurizr_cli.resolve(), args.plantuml_jar.resolve())
    else:
        parser.error("use --python-only or provide both renderer paths")
