"""Check DART text directives against the pinned HTML and recorded XPath locally."""
from __future__ import annotations

import argparse
from collections import Counter
from hashlib import sha256
import json
import re
import unicodedata
from urllib.parse import parse_qs, quote, unquote, urlsplit

from check_rag_parsing import local_path
from collector import ROOT, write_json
from disclosure_revision_review import parse_html, row_cells, words


def canonical(value):
    return " ".join(unicodedata.normalize("NFC", value).casefold().split())


def block_text(node):
    return canonical(" ".join(row_cells(node)) if node.tag == "tr" else words(node))


def directive(fragment):
    if ":~:text=" not in fragment:
        return None
    pieces = fragment.split(":~:text=", 1)[1].split("&", 1)[0].split(",")
    prefix = pieces.pop(0)[:-1] if len(pieces) > 1 and pieces[0].endswith("-") else ""
    suffix = pieces.pop()[1:] if len(pieces) > 1 and pieces[-1].startswith("-") else ""
    if not 1 <= len(pieces) <= 2 or not all(pieces):
        raise ValueError("unsupported_dart_directive")
    return canonical(unquote(prefix)), tuple(canonical(unquote(piece)) for piece in pieces), canonical(unquote(suffix))


def anchor_matches(before, text, decoded):
    prefix, pieces, suffix = decoded
    start = text.find(pieces[0])
    while start >= 0:
        end = start + len(pieces[0])
        if len(pieces) == 2:
            second = text.find(pieces[1], end)
            end = second + len(pieces[1]) if second >= 0 else -1
        if (end >= 0 and (not prefix or (before + " " + text[:start]).rstrip().endswith(prefix))
                and (not suffix or text[end:].lstrip().startswith(suffix))):
            return True
        start = text.find(pieces[0], start + 1)
    return False


def read_input(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def stored_proofs(value, field=""):
    if isinstance(value, dict):
        if {"url", "xpath", "sha256"}.issubset(value):
            yield field, value
            return
        for key, entry in value.items():
            yield from stored_proofs(entry, key)
    if isinstance(value, list):
        for entry in value:
            yield from stored_proofs(entry, field)


def case_targets(kind, name, cache, suffix, treasury_cache):
    snapshot = read_input(ROOT / "src" / name)
    for filing in snapshot.get("filings", [*snapshot.get("historical", []), *snapshot.get("periodic", [])]):
        receipt = filing["receipt"]
        periodic = kind == "transition" and "periodEnd" in filing
        directory = treasury_cache if periodic else cache
        for field, proof in stored_proofs(filing):
            extension = "-dividend.html" if field == "priorCashDividend" else "-stock.html" if periodic else suffix
            yield kind, receipt, field, proof["url"], proof["xpath"], (), proof["sha256"], directory / (receipt + extension)


def holdings_conflict_targets(cache):
    for field, source in read_input(ROOT / "src/holdings-correction-conflict-rows.json").items():
        params = parse_qs(urlsplit(source["url"]).query)
        tokens = []
        for key in ("rcpNo", "dcmNo", "eleId", "offset"):
            token, = params.get(key, ())
            if not re.fullmatch(r"[0-9]+", token):
                raise ValueError("invalid_holdings_conflict_original")
            tokens.append(token)
        path = cache / ("-".join(tokens) + ".html")
        yield "holdings_conflict", tokens[0], field, source["url"], source["xpath"], (), source["sha256"], path


def targets(dividend_cache, treasury_cache, treasury_index, revision_cache, revision_corpus):
    dividends = read_input(ROOT / "src" / "dividend-review-rows.json")
    for filing in dividends["versions"]:
        receipt = filing["receipt"]
        for field, row in filing["fields"].items():
            base = filing["url"]
            if anchor := row.get("anchor"):
                base += "#:~:text=" + quote(anchor, safe="").replace("-", "%2D")
            yield "dividend", receipt, field, base, row["xpath"], row.get("supportingRows", ()), filing["sha256"], dividend_cache / f"{receipt}.html"
    treasury = read_input(treasury_index)["corpus"]
    seen = set()
    for chunk in treasury["chunks"]:
        receipt = chunk["receipt"]
        for row in chunk["verifiedRows"]:
            key = receipt, row["field"], row["xpath"]
            if key not in seen:
                seen.add(key)
                yield "treasury", receipt, row["field"], row["url"], row["xpath"], (), chunk["sha256"], treasury_cache / f"{receipt}-stock.html"
    for chunk in read_input(revision_corpus)["chunks"]:
        yield ("revision", chunk["receipt"], chunk["field"] + "/" + chunk["role"], chunk["rowUrl"] or chunk["url"],
               chunk["xpath"], (), chunk["sha256"], revision_cache / (chunk["sha256"] + ".html"))


def candidates_for(blocks, decoded):
    prefix, pieces, suffix = decoded
    for index, (position, text) in enumerate(blocks):
        before = " ".join(value for _, value in blocks[max(0, index - 2):index])
        if anchor_matches(before, text, decoded):
            yield position
        elif len(pieces) == 2 and anchor_matches(before, text, (prefix, pieces[:1], "")):
            # The verified note can follow the opening text of a range in a later paragraph.
            for target, following in blocks[index + 1:index + 17]:
                if anchor_matches("", following, ("", pieces[1:], suffix)):
                    yield target
                    break


def source_blocks(root):
    nodes = root.xpath('//tr[not(.//tr)]|//tr[.//tr]/td[not(.//tr)]|//p[not(ancestor::head)]|//pre|//h1|//h2|//h3|//h4')
    tree = root.getroottree()
    return [(tree.getpath(node), block_text(node)) for node in nodes]


def source_tree(path, digest, documents):
    key = path, digest
    if key not in documents:
        raw = path.read_bytes()
        if sha256(raw).hexdigest() != digest:
            raise ValueError(f"citation_original_changed: {path.name}")
        root = parse_html(raw)
        documents[key] = root, source_blocks(root)
    return documents[key]


def locator_state(root, blocks, positions, fragment):
    if any(len(root.xpath(position)) != 1 for position in positions):
        return {"state": "invalid_xpath"}
    decoded = directive(fragment)
    if not decoded:
        return {"state": "section_only"}
    candidates = list(dict.fromkeys(candidates_for(blocks, decoded)))
    # A paragraph inside a table cell can echo the enclosing row's match; count the deeper match once.
    candidates = [position for position in candidates if not any(other.startswith(position + "/") for other in candidates)]
    if not any(candidate in positions or any(candidate.startswith(position + "/") for position in positions) for candidate in candidates):
        return {"state": "target_not_matched", "matches": candidates}
    if len(candidates) != 1:
        return {"state": "ambiguous", "matches": candidates}
    return {"state": "matched"}


def audit(records):
    documents = {}
    for corpus, receipt, field, url, xpath, supporting, digest, path in records:
        item = {"corpus": corpus, "receipt": receipt, "field": field, "xpath": xpath, "url": url}
        parsed = urlsplit(url)
        if (parsed.scheme, parsed.netloc, parsed.path) != ("https", "dart.fss.or.kr", "/report/viewer.do") or parse_qs(parsed.query).get("rcpNo") != [receipt]:
            yield {**item, "state": "wrong_receipt"}
            continue
        root, blocks = source_tree(path, digest, documents)
        yield {**item, **locator_state(root, blocks, (xpath, *supporting), parsed.fragment)}


def audit_kind(records, dart_cache, kind_cache):
    documents = {}
    archived = {(receipt, digest, xpath) for corpus, receipt, _, _, xpath, _, digest, _ in records
                if corpus == "revision"}
    for row in read_input(ROOT / "src/revision-kind-rows.json"):
        receipt, digest, xpath = (row[key] for key in ("dartReceipt", "dartSha256", "dartXPath"))
        kind_receipt, kind_digest, kind_xpath, url = (row[key] for key in ("kindReceipt", "kindSha256", "kindXPath", "kindUrl"))
        result = {"corpus": "kind_revision", "receipt": receipt, "field": kind_receipt, "xpath": kind_xpath, "url": url}
        parsed = urlsplit(url)
        rel = f"/external/{receipt[:4]}/{receipt[4:6]}/{receipt[6:8]}/{kind_receipt[-6:]}/"
        address = re.fullmatch(re.escape(rel) + r"([0-9]{14})/[0-9]{5}\.htm", parsed.path)
        if ((receipt, digest, xpath) not in archived or (parsed.scheme, parsed.netloc) != ("https", "kind.krx.co.kr") or
                kind_receipt[:8] != receipt[:8] or parsed.query or not address):
            yield {**result, "state": "wrong_receipt"}
            continue
        dart, _ = source_tree(dart_cache / (digest + ".html"), digest, documents)
        kind, blocks = source_tree(kind_cache / (address[1] + "-content.html"), kind_digest, documents)
        original = dart.xpath(xpath)
        alternative = kind.xpath(kind_xpath)
        if len(original) != 1 or len(alternative) != 1 or canonical(words(original[0])) != canonical(words(alternative[0])):
            yield {**result, "state": "original_row_changed"}
            continue
        state = locator_state(kind, blocks, (kind_xpath,), parsed.fragment)
        yield {**result, **(state if state["state"] != "section_only" else {"state": "unverified_kind_row"})}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dividend-cache", required=True, type=local_path)
    parser.add_argument("--treasury-cache", required=True, type=local_path)
    parser.add_argument("--treasury-index", required=True, type=local_path)
    parser.add_argument("--revision-cache", required=True, type=local_path)
    parser.add_argument("--revision-corpus", required=True, type=local_path)
    parser.add_argument("--ckd510-cache", type=local_path)
    parser.add_argument("--pay-cache", type=local_path)
    parser.add_argument("--transition-cache", type=local_path)
    parser.add_argument("--kind-cache", type=local_path, help="Verified KIND document HTML named by its official document number")
    parser.add_argument("--holdings-conflict-cache", type=local_path)
    parser.add_argument("--kyongbo-suspension-cache", type=local_path)
    parser.add_argument("--kyongbo-trading-cache", type=local_path)
    parser.add_argument("--output", required=True, type=local_path)
    options = parser.parse_args()
    records = list(targets(options.dividend_cache, options.treasury_cache, options.treasury_index,
                           options.revision_cache, options.revision_corpus))
    for kind, name, cache, suffix in (
        ("ckd510", "ckd510-filing-evidence.json", options.ckd510_cache, "-contract.html"),
        ("pay", "compensation-review-evidence.json", options.pay_cache, "-pay.html"),
        ("transition", "treasury-transition-evidence.json", options.transition_cache, "-body.html"),
    ):
        if cache:
            records.extend(case_targets(kind, name, cache, suffix, options.treasury_cache))
    if options.holdings_conflict_cache:
        records.extend(holdings_conflict_targets(options.holdings_conflict_cache))
    if options.kyongbo_suspension_cache:
        report = read_input(ROOT / "src/kyongbo-suspension-status.json")
        archived = options.kyongbo_suspension_cache / (report["receipt"] + "-status-80.html")
        records.extend(("kyongbo_suspension", report["receipt"], field, row["url"], row["xpath"], (), report["sha256"], archived)
                       for field, row in report["rows"].items())
    if options.kyongbo_trading_cache:
        suffixes = {"halt": "market-halt", "release": "body", "reason": "body", "confirmed": "market-confirmation"}
        for field, report in read_input(ROOT / "src/kyongbo-trading-status.json").items():
            row, receipt = report["row"], report["receipt"]
            path = options.kyongbo_trading_cache / f"{receipt}-{suffixes[field]}.html"
            records.append(("kyongbo_trading", receipt, field, row["url"], row["xpath"], (), report["sha256"], path))
    results = list(audit(records))
    if options.kind_cache:
        results.extend(audit_kind(records, options.revision_cache, options.kind_cache))
    counts = {kind: dict(Counter(item["state"] for item in results if item["corpus"] == kind))
              for kind in dict.fromkeys(item["corpus"] for item in results)}
    write_json(options.output, {"counts": counts, "results": results})
    print(json.dumps(counts, ensure_ascii=False))
    return int(any(item["state"] not in {"matched", "section_only"} for item in results))


if __name__ == "__main__":
    raise SystemExit(main())
