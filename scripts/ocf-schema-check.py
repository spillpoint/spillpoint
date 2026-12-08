#!/usr/bin/env python3
"""The OCF export checked against OCF 1.2.0's own JSON schemas (11m review; run locally, CI doesn't).

O12 lets OCF's published material be read and run only locally, so the schemas are fetched into `local/`, which git
ignores, and never committed: OCF's v1.2.0 tag, cloned into `local/ocf-1.2.0` the first time, every `$ref` resolved
from the files there, nothing fetched while checking. The packages are those the export's round-trip tests write
(`scripts/ocf-schema-packages.ts`), each ledger as of each event's date:

    python3 -I scripts/ocf-schema-check.py
    python3 -I scripts/ocf-schema-check.py --ledgers local/ledger-fuzz.jsonl
    python3 -I scripts/ocf-schema-check.py --export ~/Downloads/quillfern-labs-inc-ocf-2024-08-01.zip

`--export` checks one package the page's "Export to OCF" downloaded (11n) instead: its MD5s, and every file and object
against its schema, its blanks all answered. It reads the .zip where it is and writes nothing.

For each package it checks, the Financings file and each purchase's cost basis among them since 12c2 (O16):
  - every file listed in the manifest with the MD5 of its text;
  - with its blanks filled in by the tests' stand-ins, the manifest and each file against its file schema, and each
    object against its own object's schema, found by its `object_type`;
  - with its blanks left out, that what the schemas find missing is exactly what the export lists to fill in (O17):
    every blank one the schema requires, and nothing else required missing.

It prints the counts, then each kind of failure with how many times it shows and the first few, by package. Needs
Python's `jsonschema`, 4.18 or later, and Node 22.18 or later for the packages. Nothing here is a real cap table.
"""

import argparse
import collections
import zipfile
import glob
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

try:
    import jsonschema
    from referencing import Registry, Resource
    from referencing.jsonschema import DRAFT7
except ImportError:
    sys.exit("ocf-schema-check needs Python's jsonschema, 4.18 or later: pip install 'jsonschema>=4.18'")

ROOT = Path(__file__).resolve().parent.parent
OCF_REPO = "https://github.com/Open-Cap-Table-Coalition/Open-Cap-Format-OCF.git"
OCF_TAG = "v1.2.0"


def fetch(schemas: Path) -> None:
    """OCF's v1.2.0 tag, cloned into local/ once (O12: run only locally, never committed)."""
    if (schemas / "schema").is_dir():
        return
    print(f"Fetching OCF {OCF_TAG} into {schemas.relative_to(ROOT)} ...")
    subprocess.run(["git", "clone", "--quiet", "--depth", "1", "--branch", OCF_TAG, OCF_REPO, str(schemas)], check=True)


def load(schemas: Path):
    """Every schema by its $id, the object schemas by their object_type, the file schemas by their file_type."""
    resources = []
    by_object, by_file = {}, {}
    for path in sorted(glob.glob(str(schemas / "schema" / "**" / "*.schema.json"), recursive=True)):
        with open(path, encoding="utf-8") as f:
            schema = json.load(f)
        resources.append((schema["$id"], Resource.from_contents(schema, default_specification=DRAFT7)))
        props = schema.get("properties", {})
        # An object type is a const, or an enum where OCF keeps an old name beside the new (TX_PLAN_SECURITY_*).
        object_type = props.get("object_type", {})
        for t in [object_type["const"]] if "const" in object_type else object_type.get("enum", []):
            by_object[t] = schema
        if "const" in props.get("file_type", {}):
            by_file[props["file_type"]["const"]] = schema
    registry = Registry().with_resources(resources)
    return registry, by_object, by_file


class Checker:
    def __init__(self, registry, by_object, by_file):
        self.registry = registry
        self.by_object = by_object
        self.by_file = by_file
        self.validators = {}

    def validator(self, schema):
        key = schema["$id"]
        if key not in self.validators:
            cls = jsonschema.validators.validator_for(schema)
            self.validators[key] = cls(schema, registry=self.registry, format_checker=cls.FORMAT_CHECKER)
        return self.validators[key]

    def errors(self, schema, instance):
        """The leaf errors: within a oneOf or anyOf, those of the branch that came closest."""
        out = []
        for e in self.validator(schema).iter_errors(instance):
            out.extend(leaves(e))
        return out


def leaves(error):
    if not error.context:
        return [error]
    branches = collections.defaultdict(list)
    for c in error.context:
        branches[c.relative_schema_path[0]].append(c)
    best = min(branches.values(), key=lambda errs: (sum(len(leaves(c)) for c in errs), errs[0].relative_schema_path[0]))
    return [leaf for c in best for leaf in leaves(c)]


def dotted(path) -> str:
    """A path inside an object as the export names a blank's field: a.b[0].c."""
    out = ""
    for p in path:
        out += f"[{p}]" if isinstance(p, int) else (f".{p}" if out else str(p))
    return out


def missing(error):
    """A `required` error's missing field names."""
    return [f for f in error.validator_value if isinstance(error.instance, dict) and f not in error.instance]


def objects(name: str, content: dict):
    """Each object of a file, with the id a blank names it by: a manifest's issuer, or each item."""
    if content.get("file_type") == "OCF_MANIFEST_FILE":
        issuer = content.get("issuer", {})
        yield issuer.get("object_type"), issuer.get("id"), issuer, ["issuer"]
        return
    for i, item in enumerate(content.get("items", [])):
        yield item.get("object_type"), item.get("id"), item, ["items", i]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--schemas", default=str(ROOT / "local" / "ocf-1.2.0"), help="where OCF's v1.2.0 tag is, or goes")
    parser.add_argument("--packages", default=str(ROOT / "local" / "ocf-schema-check.jsonl"), help="where the packages are written")
    parser.add_argument("--ledgers", help="random ledgers to add, one a line, as scripts/ledger-fuzz.py writes them")
    parser.add_argument("--examples", type=int, default=3, help="how many packages to name for each kind of failure")
    parser.add_argument("--export", help="one .zip the page's Export to OCF downloaded, checked in place of the round trip's packages (11n)")
    args = parser.parse_args()

    schemas = Path(args.schemas).resolve()
    if not str(schemas).startswith(str(ROOT / "local")):
        sys.exit("The schemas go under local/, which git ignores (O12).")
    fetch(schemas)
    registry, by_object, by_file = load(schemas)
    checker = Checker(registry, by_object, by_file)

    failures = collections.defaultdict(list)
    counts = collections.Counter()

    def fail(kind: str, where: str) -> None:
        failures[kind].append(where)

    def check_filled(filled: dict, where: str) -> None:
        """A package with its blanks filled in: the manifest's checksums, and every file and object against its schema."""
        counts["packages"] += 1
        if "Manifest.ocf.json" not in filled:
            fail("no Manifest.ocf.json", where)
            return
        # The manifest's checksums, of each file's text as written.
        manifest = json.loads(filled["Manifest.ocf.json"])
        listed = {e["filepath"]: e["md5"] for k, v in manifest.items() if k.endswith("_files") for e in v}
        for fname, text in filled.items():
            if fname == "Manifest.ocf.json":
                continue
            counts["files"] += 1
            if listed.get(fname) != hashlib.md5(text.encode("utf-8")).hexdigest():
                fail(f"MD5: {fname} isn't listed with its text's MD5", where)

        # Filled in: every file against its file schema, every object against its own.
        for fname, text in filled.items():
            content = json.loads(text)
            file_schema = by_file.get(content.get("file_type"))
            if file_schema is None:
                fail(f"no file schema for {content.get('file_type')}", where)
                continue
            # An item the file's oneOf refuses is named by its type: which branch came closest says little, and its
            # own object's schema, below, says why.
            failed_items = set()
            for e in checker.errors(file_schema, content):
                path = list(e.absolute_path)
                if len(path) >= 2 and path[0] == "items" and isinstance(path[1], int):
                    failed_items.add(path[1])
                else:
                    fail(f"{fname} against {file_schema['title']}: {dotted(path) or '(file)'}: {e.validator} {short(e)}", where)
            for i in sorted(failed_items):
                fail(f"{fname} against {file_schema['title']}: a {content['items'][i].get('object_type')} item fits none of its types", where)
            for object_type, oid, obj, _ in objects(fname, content):
                counts["objects"] += 1
                # 12c2: each round's Financing, and each purchase written with its cost basis, checked like the rest.
                if object_type == "FINANCING":
                    counts["financings"] += 1
                if object_type == "TX_STOCK_ISSUANCE" and "cost_basis" in obj:
                    counts["cost bases"] += 1
                schema = by_object.get(object_type)
                if schema is None:
                    fail(f"{object_type} isn't an object type OCF 1.2.0 has", where)
                    continue
                for e in checker.errors(schema, obj):
                    fail(f"{object_type}: {dotted(e.absolute_path) or '(object)'}: {e.validator} {short(e)}", where)

    if args.export:
        # 11n: one package the page downloaded, its files at the zip's top, every blank answered.
        with zipfile.ZipFile(args.export) as z:
            filled = {Path(n).name: z.read(n).decode("utf-8") for n in z.namelist() if n.endswith(".ocf.json")}
        check_filled(filled, Path(args.export).name)
        report(failures, counts, args.examples, "the export")
        return

    command = ["node", str(ROOT / "scripts" / "ocf-schema-packages.ts"), args.packages]
    if args.ledgers:
        command += ["--ledgers", args.ledgers]
    subprocess.run(command, check=True, cwd=ROOT, env={**os.environ, "NODE_NO_WARNINGS": "1"})

    with open(args.packages, encoding="utf-8") as lines:
        for line in lines:
            pkg = json.loads(line)
            where = f"{pkg['name']} as of {pkg['date']}"
            check_filled({f["name"]: f["text"] for f in pkg["filled"]}, where)

            # Blank: what the schemas find missing is exactly what the export lists to fill in (O17).
            listed_blanks = {(b["file"], b["id"], b["field"]) for b in pkg["toFill"]}
            required = set()
            for f in pkg["blank"]:
                content = json.loads(f["text"])
                if content.get("file_type") == "OCF_MANIFEST_FILE":
                    for e in checker.errors(by_file["OCF_MANIFEST_FILE"], content):
                        if e.validator == "required" and not list(e.absolute_path):
                            required.update((f["name"], None, m) for m in missing(e))
                for object_type, oid, obj, _ in objects(f["name"], content):
                    schema = by_object.get(object_type)
                    if schema is None:
                        continue
                    for e in checker.errors(schema, obj):
                        if e.validator != "required":
                            continue
                        for m in missing(e):
                            required.add((f["name"], oid, dotted(list(e.absolute_path) + [m])))
            counts["blanks"] += len(listed_blanks)
            for b in sorted(listed_blanks - required, key=str):
                fail(f"a blank the schema doesn't require: {b[0]}'s {b[2]}", where)
            for r in sorted(required - listed_blanks, key=str):
                fail(f"required, missing and not listed to fill in: {r[0]}'s {r[2]}", where)

    report(failures, counts, args.examples, None)


def report(failures, counts, examples: int, export) -> None:
    """The counts, then each kind of failure with how many times it shows and the first few packages it's in."""
    packages = f"{counts['packages']} package{'' if counts['packages'] == 1 else 's'}"
    blanks = "" if export else f"; {counts['blanks']} blanks listed"
    print(f"{packages}, {counts['files']} files and {counts['objects']} objects checked against OCF {OCF_TAG}'s schemas{blanks}.")
    print(f"Among them, {counts['financings']} Financings and {counts['cost bases']} stock issuances with a cost basis (12c2).")
    if not failures:
        print("The export passes: every MD5 matches, and every file and object is valid." if export else "Every package passes: every MD5 matches, every object is valid filled in, and its blanks are exactly what the schemas require.")
        return
    print(f"{sum(len(v) for v in failures.values())} failures, {len(failures)} kinds:")
    for kind, wheres in sorted(failures.items(), key=lambda kv: -len(kv[1])):
        packages = list(dict.fromkeys(wheres))
        print(f"  {len(wheres)} × {kind}")
        for w in packages[:examples]:
            print(f"      {w}")
    sys.exit(1)


def short(error) -> str:
    message = error.message
    return message if len(message) <= 160 else message[:157] + "..."


if __name__ == "__main__":
    main()
