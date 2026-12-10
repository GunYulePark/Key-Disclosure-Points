"""Compare chunk boundaries while retaining source spans for each fragment."""
from __future__ import annotations

from dataclasses import dataclass
from hashlib import sha256
import re

from case_pack import compact


@dataclass(frozen=True)
class Part:
    id: str
    text: str
    location: dict

    def whole(self):
        return Fragment(self.id, 0, len(self.text))


@dataclass(frozen=True)
class Fragment:
    part: str
    start: int
    end: int


@dataclass(frozen=True)
class Group:
    context: tuple[Part, ...]
    body: tuple[Part, ...]


def fixed_chunks(parts, size, overlap):
    if not 0 <= overlap < size:
        raise ValueError('invalid_fixed_chunk_size')
    positions = []
    offset = 0
    for part in parts:
        positions.append((offset, offset + len(part.text), part.id))
        offset += len(part.text) + 1
    length = max(0, offset - 1)
    for start in range(0, length, size - overlap):
        end = min(start + size, length)
        spans = tuple(Fragment(part_id, max(start, low) - low, min(end, high) - low)
                      for low, high, part_id in positions if low < end and high > start)
        if spans:
            yield spans
        if end == length:
            break


def fragment_length(fragments):
    return sum(part.end - part.start for part in fragments) + max(0, len(fragments) - 1)


def paragraph_fragments(part, room):
    if len(part.text) <= room:
        yield part.whole()
        return
    if part.location['kind'] in ('html-row', 'pdf-row'):
        raise ValueError('table_row_exceeds_chunk_budget')
    start = 0
    boundaries = [match.end() for match in re.finditer(r'(?<!\d)[.!?](?:[”’"])?\s+', part.text)] + [len(part.text)]
    for end in boundaries:
        if end - start > room:
            raise ValueError('sentence_exceeds_chunk_budget')
        yield Fragment(part.id, start, end)
        start = end


def structure_chunks(groups, size):
    for group in groups:
        prefix = tuple(part.whole() for part in group.context)
        room = size - fragment_length(prefix) - bool(prefix)
        if room <= 0:
            raise ValueError('context_exceeds_chunk_budget')
        current = prefix
        for part in group.body:
            for fragment in paragraph_fragments(part, room):
                if fragment_length((*current, fragment)) > size:
                    yield current
                    current = prefix
                current = (*current, fragment)
        if current != prefix:
            yield current


def origin_id(source, sha, fragment):
    value = f'{source}\0{sha}\0{fragment.part}\0{fragment.start}\0{fragment.end}'
    return sha256(value.encode()).hexdigest()[:24]


def chunk_id(source, sha, method, fragments):
    origins = '|'.join(origin_id(source, sha, frag) for frag in fragments)
    return sha256(f'{method}\0{origins}'.encode()).hexdigest()[:24]


def covers(chunk, required):
    for span in required:
        covered = span.start
        for fragment in chunk:
            if fragment.part == span.part and fragment.start <= covered < fragment.end:
                covered = fragment.end
        if covered < span.end:
            return False
    return True


def required_span(parts, spec):
    if isinstance(spec, str):
        return parts[spec].whole()
    part = parts[spec['part']]
    offsets = [match.start() for match in re.finditer(r'\S', part.text)]
    needle = compact(spec['text'])
    flat = compact(part.text)
    start = flat.find(needle)
    if not needle or start < 0 or flat.find(needle, start + 1) >= 0:
        raise ValueError(f'non_unique_expected_span:{part.id}')
    return Fragment(part.id, offsets[start], offsets[start + len(needle) - 1] + 1)


def compare_cases(parts, chunks, checks, links=None):
    """Evaluate known source parts, so identical strings in different rows cannot pass."""
    links = links or {}
    results = []
    for check in checks:
        primary = tuple(required_span(parts, key) for key in check['target'])
        supporting = tuple(required_span(parts, key) for key in check.get('context', ()))
        linked = tuple(required_span(parts, key) for key in check.get('linked', ()))
        required = primary + supporting + linked
        primary_hits = [chunk for chunk in chunks if covers(chunk, primary)]
        complete = any(covers(chunk, required) for chunk in primary_hits)
        by_link = any(covers(chunk, primary + supporting) and
                      all(covers(chunk, (span,)) or
                          any(span.part in links.get(anchor.part, ()) for anchor in primary)
                          and any(covers(candidate, (span,)) for candidate in chunks)
                          for span in linked) for chunk in primary_hits)
        results.append({'id': check['id'], 'targetIntact': bool(primary_hits), 'contextInChunk': complete,
                        'contextWithLinks': by_link})
    return results
