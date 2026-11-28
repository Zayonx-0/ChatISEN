"""Dérive le MLD des migrations SQL, après la réorganisation des schémas de la 004."""

import re

VIEWS = {
    "12-donnees-chat": ("Identité, messagerie et exploitation", (
        "identity.users", "identity.sessions", "identity.audit_log", "groups.conversations",
        "groups.members", "groups.creation_commands", "messaging.messages", "realtime.streams",
        "realtime.events", "realtime.user_events", "realtime.outbox", "operations.restart_gate",
        "public._chatisen_migrations",
    )),
    "13-donnees-media": ("Appels, fichiers, qualité et notifications", (
        "calls.calls", "calls.participants", "calls.media_jobs", "calls.webhook_receipts",
        "quality.samples", "files.files", "notifications.push_subscriptions", "notifications.push_deliveries",
    )),
}
TABLE = r"\w+(?:\.\w+)?"
ALTER = rf"^ALTER TABLE ({TABLE})\s+(.+?);"


def identifiers(value):
    return tuple(column.strip() for column in value.split(","))


def qualified(name):
    return name if "." in name else f"public.{name}"


def parse_table(body):
    key = re.search(r"PRIMARY KEY\s*\(([^)]+)\)", body)
    primary = set(identifiers(key[1])) if key else set()
    unique = [identifiers(key) for key in re.findall(r"UNIQUE\s*\(([^)]+)\)", body)]
    refs = []
    columns = {}
    for name, kind, options in re.findall(r"^  ([a-z_]\w*) ([a-z]\w*(?:\([\d,]+\))?)([^\n]*)", body, re.M):
        if "PRIMARY KEY" in options:
            primary.add(name)
        if "UNIQUE" in options:
            unique.append((name,))
        reference = re.search(rf"REFERENCES ({TABLE})\((\w+)\)", options)
        if reference:
            refs.append(((name,), qualified(reference[1]), (reference[2],)))
        columns[name] = (kind, "NOT NULL" in options or name in primary)
    for source, parent, target in re.findall(rf"FOREIGN KEY\s*\(([^)]+)\) REFERENCES ({TABLE})\(([^)]+)\)", body):
        refs.append((identifiers(source), qualified(parent), identifiers(target)))
    if not primary or not primary.issubset(columns):
        raise ValueError(f"Clé primaire non reconnue dans {body}")
    return columns, primary, unique, refs


def physical_tables(migrations):
    tables, aliases = {}, {}
    for ddl in migrations.values():
        pattern = rf"^CREATE TABLE (?:IF NOT EXISTS )?({TABLE}) \(\n(.*?)\n\);|^DROP TABLE ({TABLE});|{ALTER}"
        for match in re.finditer(pattern, ddl, re.M | re.S):
            name, body, dropped, altered, actions = match.groups()
            if name:
                tables[qualified(name)] = parse_table(body)
                continue
            if dropped:
                del tables[qualified(dropped)]
                continue
            name = qualified(altered)
            columns, primary, unique, refs = tables[name]
            schema, short = name.split(".")
            if actions.startswith(("SET SCHEMA ", "RENAME TO ")):
                new = f"{actions.split()[-1]}.{short}" if actions.startswith("SET SCHEMA ") else f"{schema}.{actions.split()[-1]}"
                tables[new] = tables.pop(name)
                aliases[name] = new
            elif rename := re.fullmatch(r"RENAME COLUMN (\w+) TO (\w+)", actions):
                old, new = rename.groups()
                tables[name] = ({new if field == old else field: value for field, value in columns.items()},
                                {new if field == old else field for field in primary}, unique,
                                [(tuple(new if field == old else field for field in source), parent, target)
                                 for source, parent, target in refs])
            else:
                for field, kind, options in re.findall(r"ADD COLUMN (?:IF NOT EXISTS )?(\w+) (\w+(?:\([\d,]+\))?)([^\n]*)", actions):
                    columns[field] = (kind, "NOT NULL" in options)
                for field in re.findall(r"DROP COLUMN (\w+)", actions):
                    del columns[field]
                if actions == "DROP CONSTRAINT media_jobs_kind_call_id_participant_user_id_state_key":
                    unique.remove(("kind", "call_id", "participant_user_id", "state"))
                for source, parent, target in re.findall(rf"FOREIGN KEY \(([^)]+)\) REFERENCES ({TABLE})\(([^)]+)\)", actions):
                    refs.append((identifiers(source), qualified(parent), identifiers(target)))
    for name, (_, _, _, refs) in tables.items():
        current = []
        for source, parent, target in refs:
            while parent in aliases:
                parent = aliases[parent]
            # La migration 004 supprime les FK entre schémas.
            if name.split(".")[0] == parent.split(".")[0] and parent in tables:
                current.append((source, parent, target))
        refs[:] = current
    return tables


def physical_views(migrations, style):
    tables = physical_tables(migrations)
    covered = {table for _, group in VIEWS.values() for table in group}
    if covered != tables.keys():
        raise ValueError(f"Tables à répartir dans le MLD : {covered ^ tables.keys()}")

    for view, (title, group) in VIEWS.items():
        lines = ["@startuml", "!pragma layout smetana", style, "hide circle", "hide empty methods",
                 f"title PostgreSQL 17 — {title}"]
        aliases = {name: name.replace(".", "_") for name in group}
        for schema in dict.fromkeys(name.split(".")[0] for name in group):
            lines.append(f'package "{schema}" {{')
            for table in (name for name in group if name.startswith(schema + ".")):
                columns, primary, unique, refs = tables[table]
                links = {column for source, _, _ in refs for column in source}
                lines.append(f'entity "{table.split(".")[1]}" as {aliases[table]} #E6F2FA {{')
                for name, (kind, required) in columns.items():
                    labels = [label for label, flag in (
                        ("PK", name in primary), ("FK", name in links), ("UQ", (name,) in unique)
                    ) if flag]
                    suffix = f"  [{', '.join(labels)}]" if labels else ""
                    lines.append(f"  {{field}} {'* ' if required else '  '}{name} : {kind}{suffix}")
                for key in unique:
                    if len(key) > 1:
                        lines.append(f"  {{field}} UQ ({', '.join(key)})")
                lines.append("}")
            lines.append("}")
        for table in group:
            columns, _, unique, refs = tables[table]
            for source, parent, _ in refs:
                optional = any(not columns[column][1] for column in source)
                lines.append(f'{aliases[parent]} {"|o" if optional else "||"}--'
                             f'{"o|" if source in unique else "o{"} {aliases[table]} : {", ".join(source)}')
        lines.extend(["legend bottom",
                      "  * obligatoire · PK clé primaire · FK clé étrangère · UQ unicité",
                      "  Les références entre schémas sont des UUID contrôlés par les modules.",
                      "  Voir le SQL des migrations pour les index partiels et contraintes détaillées.",
                      "endlegend", "@enduml"])
        yield view, "\n".join(lines) + "\n"
