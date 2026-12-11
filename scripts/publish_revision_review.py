"""Publish a matched correction snapshot and search index for the local development workbench."""
from __future__ import annotations

import argparse
from datetime import date, datetime
from hashlib import sha256
import json
import re
from shutil import copyfile
import subprocess
from uuid import uuid4

from collector import KST, ROOT, fetch, write_json
from disclosure_revision_review import archived_viewer, scan, snapshot_lock
from prepare_revision_search import build_corpus


FIRST_REVIEW = date(2023, 2, 21)
REPLAY_THROUGH = date(2026, 12, 11)
RELEASE_ID = re.compile(r"[a-f0-9]{32}")
DIGEST = re.compile(r"[a-f0-9]{64}")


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


def reusable_snapshot(previous, cache):
    if (previous.get("schemaVersion") != 1 or previous.get("failures") or
            previous.get("start", "9999") > FIRST_REVIEW.isoformat() or previous.get("through", "") < REPLAY_THROUGH.isoformat()):
        return False
    for item in previous["items"]:
        evidence = item["evidence"]
        sources = [row[key] for row in evidence["changes"] for key in ("table", "initialBody", "correctedBody") if row.get(key)]
        sources.extend(detail[key] for row in evidence["changes"] for detail in row.get("supportingRows", [])
                       for key in ("correction", "initialBody", "correctedBody") if detail.get(key))
        sources.extend(evidence[key]["source"] for key in ("referenceDateMismatch", "investmentDeadline", "initialDateNotation")
                       if key in evidence)
        if any(not (cache / (source["sha256"] + ".html")).is_file() for source in sources):
            return False
    return True


def publish(publication, legacy_index, cache, *, through, restore):
    pointer_file = publication / "current.json"
    attempt_file = publication / "attempt.json"
    with snapshot_lock(pointer_file):
        previous, index = previous_release(publication, legacy_index)
        reuse = restore and reusable_snapshot(previous, cache)
        start = min(date.fromisoformat(previous.get("start", FIRST_REVIEW.isoformat())), FIRST_REVIEW)
        previous_through = date.fromisoformat(previous.get("through", start.isoformat()))
        requested = through if through is not None else (max(REPLAY_THROUGH, previous_through) if restore else datetime.now(KST).date())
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
            snapshot = previous if reuse and previous_through == requested else scan(
                start, requested, previous=previous, now=now, request=archived_viewer(fetch, cache))
            snapshot_path = candidate / "snapshot.json"
            write_json(snapshot_path, snapshot)
            if failures := snapshot["failures"]:
                attempt["sourceFailures"] = len(failures)
                for failure in failures:
                    print(f'{failure["company"]} {failure["stage"]} {failure.get("receipt", "")} {failure["code"]}'.strip())
                raise ValueError("revision_sources_incomplete")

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
    parser.add_argument("--through", type=date.fromisoformat)
    parser.add_argument("--restore", action="store_true", help="Reproduce the known review cutoff using the verified cache when available")
    options = parser.parse_args()
    local = ROOT / ".local"
    try:
        publish(local / "revision-review", local / "revision-search/index.json", local / "revision-search/official",
                through=options.through, restore=options.restore)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Revision review publication failed: {error}\n")


if __name__ == "__main__":
    main()
