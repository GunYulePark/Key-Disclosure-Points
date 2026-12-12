"""Publish a matched correction snapshot and search index for the local development workbench."""
from __future__ import annotations

import argparse
from datetime import date, datetime
from hashlib import sha256
import json
import re
from shutil import copyfile
import subprocess
from time import monotonic, sleep
from uuid import uuid4

from collector import COMPANIES, CollectionError, KST, ROOT, fetch, write_json
from disclosure_revision_review import archived_viewer, enrich_candidate, scan, snapshot_lock
from inquiry_followup import attach_inquiry_followups
from prepare_revision_search import build_corpus, restore_suspension_status


FIRST_REVIEW = date(2023, 2, 21)
RESTORE_MANIFEST = ROOT / "research/revision-review-sources.json"
RELEASE_ID = re.compile(r"[a-f0-9]{32}")
DIGEST = re.compile(r"[a-f0-9]{64}")
RECEIPT = re.compile(r"[0-9]{14}")


def load(path):
    return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else None


def previous_release(publication, legacy_index):
    pointer = load(publication / "current.json")
    if pointer is None:
        return load(publication / "snapshot.json") or {}, legacy_index
    if (pointer.get("schemaVersion") != 1 or not RELEASE_ID.fullmatch(pointer.get("release", "")) or
            not DIGEST.fullmatch(pointer.get("snapshotSha256", ""))):
        raise ValueError("invalid_current_revision_release")
    folder = publication / "releases" / pointer["release"]
    raw = (folder / "snapshot.json").read_bytes()
    if sha256(raw).hexdigest() != pointer["snapshotSha256"]:
        raise ValueError("current_revision_snapshot_hash_changed")
    return json.loads(raw), folder / "index.json"


def receipt_fingerprints(items):
    return {item["receipt"]: item["fingerprint"] for item in items}


def reusable_snapshot(previous, cache, manifest):
    if (previous.get("schemaVersion") != 1 or previous.get("failures") or
            previous.get("start", "9999") > manifest["start"] or previous.get("through", "") < manifest["through"]):
        return False
    if (previous["through"] == manifest["through"] and
            receipt_fingerprints(previous["items"]) != receipt_fingerprints(manifest["receipts"])):
        return False
    digests = set()
    for item in previous["items"]:
        evidence = item["evidence"]
        sources = [row[key] for row in evidence["changes"] for key in ("table", "initialBody", "correctedBody", "statementNote") if row.get(key)]
        sources.extend(detail[key] for row in evidence["changes"] for detail in row.get("supportingRows", [])
                       for key in ("correction", "initialBody", "correctedBody") if detail.get(key))
        sources.extend(evidence[key]["source"] for key in ("referenceDateMismatch", "investmentDeadline", "initialDateNotation")
                       if key in evidence)
        digests.update(source["sha256"] for source in sources)
    for digest in digests:
        raw = cache / (digest + ".html")
        if not raw.is_file() or sha256(raw.read_bytes()).hexdigest() != digest:
            return False
    return True


def restore_manifest(path=RESTORE_MANIFEST):
    manifest = load(path) or {}
    receipts = manifest.get("receipts")
    if (manifest.get("schemaVersion") != 1 or not isinstance(receipts, list) or not receipts or
            not DIGEST.fullmatch(manifest.get("indexFingerprint", ""))):
        raise ValueError("invalid_revision_restore_manifest")
    start = date.fromisoformat(manifest["start"])
    through = date.fromisoformat(manifest["through"])
    if start > through or datetime.fromisoformat(manifest["lastCompleteAt"]).date() < through:
        raise ValueError("invalid_revision_restore_coverage")
    seen = set()
    for row in receipts:
        number = row.get("receipt", "")
        if (not RECEIPT.fullmatch(number) or number in seen or row.get("company") not in COMPANIES or
                not row.get("title") or not row.get("candidateId", "").startswith("filing-" + number + "-") or
                not DIGEST.fullmatch(row.get("fingerprint", ""))):
            raise ValueError("invalid_revision_restore_receipt")
        published = date(int(number[:4]), int(number[4:6]), int(number[6:8]))
        if not start <= published <= through:
            raise ValueError("revision_restore_receipt_outside_coverage")
        seen.add(number)
    return manifest


def restore_known_receipts(manifest, previous, now, request):
    through = date.fromisoformat(manifest["through"])
    first_seen = {item["receipt"]: item["firstSeenAt"] for item in previous.get("items", [])}
    items = []
    for row in manifest["receipts"]:
        receipt = row["receipt"]
        candidate = {"id": row["candidateId"], "receipt_no": receipt, "company_id": row["company"],
                     "date": f"{receipt[:4]}-{receipt[4:6]}-{receipt[6:8]}", "title": row["title"]}
        try:
            item = enrich_candidate(candidate, through, request)
        except (CollectionError, ValueError) as error:
            raise ValueError(f"revision_restore_source_unavailable {row['company']} {receipt}: {error}") from error
        if item is None or item["fingerprint"] != row["fingerprint"]:
            raise ValueError(f"revision_restore_evidence_changed {row['company']} {receipt}")
        items.append({**item, "firstSeenAt": first_seen.get(receipt, manifest["lastCompleteAt"])})
    return {key: manifest[key] for key in ("schemaVersion", "start", "through", "listedCorrections", "lastCompleteAt")} | {
        "lastAttemptAt": now, "failures": [], "items": sorted(items, key=lambda item: item["receipt"], reverse=True),
    }


def record_restore_manifest(publication):
    with snapshot_lock(publication / "current.json"):
        snapshot, index_file = previous_release(publication, publication / "missing-index.json")
        index = load(index_file) or {}
        pointer = load(publication / "current.json") or {}
        if (snapshot.get("failures") != [] or not snapshot.get("items") or not snapshot.get("lastCompleteAt") or
                not DIGEST.fullmatch(pointer.get("indexFingerprint", "")) or
                index.get("fingerprint") != pointer["indexFingerprint"] or index.get("corpus", {}).get("checkedThrough") != snapshot["through"]):
            raise ValueError("revision_restore_manifest_requires_complete_release")
        manifest = {key: snapshot[key] for key in ("schemaVersion", "start", "through", "lastCompleteAt", "listedCorrections")}
        manifest["indexFingerprint"] = pointer["indexFingerprint"]
        manifest["receipts"] = [{key: item[key] for key in ("company", "receipt", "title", "candidateId", "fingerprint")}
                                for item in snapshot["items"]]
        write_json(RESTORE_MANIFEST, manifest)
    print(f"Recorded restore metadata for {len(manifest['receipts'])} verified correction receipts")


def revision_requests():
    next_request = 0.0

    def request(url):
        nonlocal next_request
        for retry_delay in (0, 3, 10):
            wait = max(next_request - monotonic(), retry_delay)
            if wait > 0:
                sleep(wait)
            try:
                return fetch(url, allowed={"dart.fss.or.kr"})
            except CollectionError as error:
                if str(error) != "official_source_unavailable" or retry_delay == 10:
                    raise
            finally:
                next_request = monotonic() + 0.4

    return request


def publish(publication, legacy_index, cache, *, through, restore):
    pointer_file = publication / "current.json"
    attempt_file = publication / "attempt.json"
    with snapshot_lock(pointer_file):
        previous, index = previous_release(publication, legacy_index)
        manifest = restore_manifest() if restore else None
        reuse = manifest and reusable_snapshot(previous, cache, manifest)
        replay_start = date.fromisoformat(manifest["start"]) if manifest else FIRST_REVIEW
        start = min(date.fromisoformat(previous.get("start", replay_start.isoformat())), replay_start)
        previous_through = date.fromisoformat(previous.get("through", start.isoformat()))
        known_through = date.fromisoformat(manifest["through"]) if manifest else None
        requested = through if through is not None else (max(known_through, previous_through) if known_through else datetime.now(KST).date())
        pinned = manifest if known_through == requested else None
        if requested < previous_through or requested < start or requested > datetime.now(KST).date():
            raise ValueError("revision_refresh_date_outside_publication_window")

        release = uuid4().hex
        candidate = publication / "releases" / release
        candidate.mkdir(parents=True)
        now = datetime.now(KST).isoformat(timespec="seconds")
        attempt = {"schemaVersion": 1, "release": release, "through": requested.isoformat(), "startedAt": now}
        write_json(attempt_file, {**attempt, "state": "refreshing"})
        stage = "official_sources"
        try:
            request = archived_viewer(revision_requests(), cache)
            if reuse and previous_through == requested:
                snapshot = previous
            else:
                snapshot = restore_known_receipts(pinned, previous, now, request) if pinned else scan(
                    start, requested, previous=previous, now=now, request=request)
            snapshot_path = candidate / "snapshot.json"
            if failures := snapshot["failures"]:
                write_json(snapshot_path, snapshot)
                attempt["sourceFailures"] = len(failures)
                for failure in failures:
                    print(f'{failure["company"]} {failure["stage"]} {failure.get("receipt", "")} {failure["code"]}'.strip())
                raise ValueError("revision_sources_incomplete")
            attach_inquiry_followups(snapshot, request, cache)
            restore_suspension_status(snapshot, request, cache)
            write_json(snapshot_path, snapshot)

            stage = "search_index"
            corpus_path = candidate / "corpus.json"
            corpus = build_corpus(snapshot, cache, refresh=False)
            write_json(corpus_path, corpus)
            if index.is_file():
                copyfile(index, candidate / "index.json")
            process = subprocess.run(["node", str(ROOT / "scripts/merger-rag/revision-index.mjs"), str(corpus_path), release],
                                     cwd=ROOT, capture_output=True, text=True, encoding="utf-8", check=True)
            built = json.loads(process.stdout)
            if not DIGEST.fullmatch(built.get("fingerprint", "")) or built.get("chunkCount") != len(corpus["chunks"]):
                raise ValueError("revision_index_result_mismatch")
            if pinned and built["fingerprint"] != pinned["indexFingerprint"]:
                raise ValueError("revision_restore_index_changed")

            stage = "publication"
            pointer = {"schemaVersion": 1, "release": release, "through": snapshot["through"],
                       "snapshotSha256": sha256(snapshot_path.read_bytes()).hexdigest(), "indexFingerprint": built["fingerprint"]}
            write_json(pointer_file, pointer)
        except (Exception, KeyboardInterrupt) as error:
            write_json(attempt_file, {**attempt, "state": "failed", "stage": stage, "finishedAt": datetime.now(KST).isoformat(timespec="seconds")})
            if isinstance(error, subprocess.CalledProcessError) and error.stderr:
                print(error.stderr.strip())
            raise
        try:
            write_json(attempt_file, {**attempt, "state": "published", "finishedAt": datetime.now(KST).isoformat(timespec="seconds")})
        except OSError:
            print("The new release is active. The attempt record could not be finalized.")
    print(f"Published {len(snapshot['items'])} correction receipts and {built['chunkCount']} verified search rows through {pointer['through']}")
    print(f"Release {release} · index {pointer['indexFingerprint']}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--through", type=date.fromisoformat)
    action.add_argument("--restore", action="store_true", help="Rebuild the known review scope from the pinned receipts and verified originals")
    action.add_argument("--record-restore-manifest", action="store_true", help="Record receipt metadata from the complete active local release")
    options = parser.parse_args()
    local = ROOT / ".local"
    try:
        if options.record_restore_manifest:
            record_restore_manifest(local / "revision-review")
        else:
            publish(local / "revision-review", local / "revision-search/index.json", local / "revision-search/official",
                    through=options.through, restore=options.restore)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Revision review publication failed: {error}\n")


if __name__ == "__main__":
    main()
