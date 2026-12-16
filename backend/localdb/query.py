"""Compile Firestore-shaped queries into SQLite JSON1 SQL.

The store never materializes a collection in Python. sqlite applies
collection scope, filters, order, and limit, then this module decodes
only the surviving rows (or a selected projection).
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from typing import Any

from .codec import denormalise_value
from .paths import validate_collection_name, validate_path_prefix


_FIELD_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*$")
_OPERATOR_ALIASES = {
    "==": "==",
    "=": "==",
    "eq": "==",
    "equal": "==",
    "!=": "!=",
    "ne": "!=",
    "not_equal": "!=",
    "not-equal": "!=",
    "<": "<",
    "lt": "<",
    "less_than": "<",
    "<=": "<=",
    "lte": "<=",
    "le": "<=",
    "less_than_or_equal": "<=",
    ">": ">",
    "gt": ">",
    "greater_than": ">",
    ">=": ">=",
    "gte": ">=",
    "ge": ">=",
    "greater_than_or_equal": ">=",
    "in": "in",
    "not-in": "not-in",
    "not_in": "not-in",
    "array-contains": "array-contains",
    "array_contains": "array-contains",
    "array-contains-any": "array-contains-any",
    "array_contains_any": "array-contains-any",
}


@dataclass(frozen=True)
class QuerySpec:
    collection_path: str
    collection_group: bool = False
    filters: list[tuple[str, str, Any]] = field(default_factory=list)
    orders: list[tuple[str, str]] = field(default_factory=list)
    limit_count: int | None = None
    offset_count: int = 0
    selected: list[str] | None = None
    limit_to_last: bool = False


@dataclass(frozen=True)
class CompiledQuery:
    sql: str
    params: list[Any]
    selected: list[str] | None
    reverse: bool = False


def normalize_operator(operator: Any) -> str:
    if not isinstance(operator, str):
        operator = getattr(operator, "value", None) or str(operator)
    raw = operator.strip()
    mapped = (
        _OPERATOR_ALIASES.get(raw)
        or _OPERATOR_ALIASES.get(raw.lower())
        or _OPERATOR_ALIASES.get(raw.lower().replace("_", "-"))
        or _OPERATOR_ALIASES.get(raw.lower().replace("-", "_"))
    )
    if mapped is None:
        raise ValueError(f"unsupported query operator: {operator}")
    return mapped


def descending_order(direction: Any) -> bool:
    name = getattr(direction, "name", None)
    token = str(name if name is not None else direction).upper()
    return token in {"DESC", "DESCENDING"} or token.endswith(".DESCENDING")


def encode_array_value(value: Any) -> str | None:
    """Stable side-table encoding for scalar array membership."""

    if isinstance(value, (dict, list, tuple)):
        return None
    try:
        return json.dumps(value, ensure_ascii=True, allow_nan=False, separators=(",", ":"))
    except (TypeError, ValueError):
        return None


def array_index_rows(path: str, data: dict[str, Any]) -> list[tuple[str, str, str]]:
    rows: list[tuple[str, str, str]] = []
    for key, value in data.items():
        if not isinstance(key, str) or not isinstance(value, list):
            continue
        seen: set[str] = set()
        for item in value:
            encoded = encode_array_value(item)
            if encoded is None or encoded in seen:
                continue
            seen.add(encoded)
            rows.append((path, key, encoded))
    return rows


def document_path_meta(path: str) -> tuple[str, str, str, str, int]:
    """Return collection, parent_collection, collection_id, document_id, depth."""

    parts = path.split("/")
    return parts[0], "/".join(parts[:-1]), parts[-2], parts[-1], len(parts)


def _json_path(field_path: str) -> str:
    if not _FIELD_RE.match(field_path):
        raise ValueError(f"invalid query field: {field_path}")
    return "$." + field_path


def _type_sql(field_path: str) -> str:
    return f"json_type(data_json, '{_json_path(field_path)}')"


def _unwrap_sql(field_path: str) -> str:
    path = _json_path(field_path)
    tagged = _json_path(field_path) + ".__localdb_type__"
    value_path = _json_path(field_path) + ".value"
    return (
        "CASE json_extract(data_json, "
        f"'{tagged}') "
        f"WHEN 'timestamp' THEN json_extract(data_json, '{value_path}') "
        f"WHEN 'date' THEN json_extract(data_json, '{value_path}') "
        f"ELSE json_extract(data_json, '{path}') END"
    )


def _bind_scalar(value: Any) -> Any:
    if isinstance(value, bool):
        return int(value)
    if isinstance(value, (int, float, str)) or value is None:
        return value
    if isinstance(value, (list, dict)):
        raise ValueError("query value must be a scalar")
    return str(value)


def _bind_json(value: Any) -> str:
    payload = list(value) if isinstance(value, tuple) else value
    return json.dumps(payload, ensure_ascii=True, allow_nan=False, separators=(",", ":"), sort_keys=True)


def _present_sql(field_path: str) -> str:
    type_sql = _type_sql(field_path)
    return f"({type_sql} IS NOT NULL AND {type_sql} != 'null')"


# Two result columns per selected field; SQLite allows 2,000 by default.
MAX_SQL_SELECT_FIELDS = 500


def sql_selectable(fields: list[str]) -> bool:
    """Whether every field path can be extracted in SQLite (plain dotted identifiers, not too many)."""

    return len(fields) <= MAX_SQL_SELECT_FIELDS and all(
        isinstance(item, str) and bool(_FIELD_RE.match(item)) for item in fields
    )


def selection_columns(selected: list[str]) -> str:
    """Two columns per selected field: its JSON type (NULL when absent) and its value.

    SQLite pulls the fields out of ``data_json``, so a large document (a price
    doc's ~100KB ``history_window``) is never shipped to or parsed by Python.
    Decode a row with ``decode_selected``.
    """

    columns: list[str] = []
    for index, field_path in enumerate(selected):
        path = _json_path(field_path)
        columns.append(f"json_type(data_json, '{path}') AS t{index}")
        columns.append(f"json_extract(data_json, '{path}') AS s{index}")
    return ", ".join(columns)


# A list filter that matches up to this many documents is read from the array index first.
ARRAY_FIRST_MAX = 1000
# Keeps the count's own limit inside a SQLite integer, whatever limit the query has.
MAX_ARRAY_COUNT = 1_000_000_000


def compile_array_count(spec: QuerySpec) -> tuple[CompiledQuery, int] | None:
    """A count of the array-index entries behind the query's list filter, and the most it may be for ``array_first``.

    None when there is no such filter (nested field paths are not in the array index).
    The walk in result order stops once it has ``limit`` matches, so for a name in many
    documents it is the faster plan. When no more documents match than the limit asks for,
    only a range on the sort field can stop it early: measured on the news collection, that
    saves the walk ~30 ms at best (NVDA, one day) and costs it up to 900 ms (ten tickers, a month).
    """

    position = _array_filter_position(spec)
    if position is None:
        return None
    allowed = ARRAY_FIRST_MAX
    if isinstance(spec.limit_count, int):
        allowed = min(max(allowed, spec.limit_count + (spec.offset_count or 0)), MAX_ARRAY_COUNT)
    matches, params = _array_matches_sql(spec, position)
    sql = f"SELECT COUNT(*) FROM ({matches} LIMIT ?)"
    return CompiledQuery(sql=sql, params=[*params, allowed + 1], selected=None), allowed


def _array_filter_position(spec: QuerySpec) -> int | None:
    for position, (field_path, operator, _) in enumerate(spec.filters):
        if not isinstance(field_path, str) or "." in field_path or field_path == "__name__":
            continue
        if normalize_operator(operator) in {"array-contains", "array-contains-any"}:
            return position
    return None


def _array_matches_sql(spec: QuerySpec, position: int) -> tuple[str, list[Any]]:
    """The paths in the array index that match one list filter, kept to the collection's own paths."""

    field_path, operator, expected = spec.filters[position]
    if normalize_operator(operator) == "array-contains":
        expected = [expected]
    encoded = _encode_array_values(expected)
    placeholders = ", ".join("?" for _ in encoded)
    sql = f"SELECT path FROM document_array_values WHERE field = ? AND value IN ({placeholders})"
    params: list[Any] = [field_path, *encoded]
    if not spec.collection_group:
        # "0" is the character after "/": every path under the collection, and no sibling's.
        prefix = validate_path_prefix(spec.collection_path)
        sql += " AND path >= ? AND path < ?"
        params.extend([prefix + "/", prefix + "0"])
    return sql, params


def compile_query(spec: QuerySpec, *, array_first: bool = False) -> CompiledQuery:
    """``array_first`` reads the documents a list filter matches and sorts them, instead of
    walking the collection in result order and checking each document. The rows are the same;
    see ``compile_array_count`` for when it is faster."""

    filter_position = _array_filter_position(spec)
    array_position = filter_position if array_first else None
    # The unary plus keeps SQLite from picking a parent_collection index over the matched paths.
    pinned = "+" if array_position is not None else ""
    collection_path = validate_path_prefix(spec.collection_path)
    params: list[Any] = []
    where_parts: list[str] = []

    if spec.collection_group:
        where_parts.append(f"{pinned}collection_id = ?")
        params.append(validate_collection_name(collection_path))
    else:
        where_parts.append(f"{pinned}parent_collection = ?")
        params.append(collection_path)

    # Fields whose range filter pins the present check to 1: sorting by it again would
    # stop SQLite from walking the order index in order (it falls back to a temp sort).
    ranged: set[str] = set()
    for position, (field_path, operator, expected) in enumerate(spec.filters):
        if not isinstance(field_path, str):
            raise ValueError("where requires field, operator, and value")
        if position == array_position:
            matches, extra = _array_matches_sql(spec, position)
            clause = f"path IN ({matches})"
        else:
            clause, extra = _filter_sql(field_path, operator, expected)
        where_parts.append(clause)
        params.extend(extra)
        if field_path != "__name__" and normalize_operator(operator) in {"<", "<=", ">", ">="}:
            ranged.add(field_path)

    selected = list(spec.selected) if spec.selected is not None else None
    if selected is not None:
        if not selected or not all(isinstance(item, str) and item for item in selected):
            raise ValueError("select must be a list of field paths")
        select_sql = "path, document_hash, updated_at, " + selection_columns(selected)
    else:
        select_sql = "path, data_json, document_hash, updated_at"

    reverse = False
    orders = spec.orders
    if spec.limit_to_last:
        if spec.limit_count is None:
            raise ValueError("limit_to_last requires a limit")
        reverse = True
        if orders:
            orders = [
                (field_path, "ASCENDING" if descending_order(direction) else "DESCENDING")
                for field_path, direction in orders
            ]
            order_sql = _order_sql(orders, ranged)
        else:
            order_sql = "path DESC"
    else:
        order_sql = _order_sql(orders, ranged)
    if filter_position is not None and orders:
        # Both plans must give equal sort values in one order, or a page could change with the
        # plan. Order indexes already hold ties by rowid, so this costs the walk nothing.
        order_sql += ", rowid " + ("DESC" if descending_order(orders[-1][1]) else "ASC")

    sql = f"SELECT {select_sql} FROM documents WHERE " + " AND ".join(where_parts)
    if order_sql:
        sql += " ORDER BY " + order_sql
    else:
        sql += " ORDER BY path"

    if spec.offset_count:
        if not isinstance(spec.offset_count, int) or spec.offset_count < 0:
            raise ValueError("offset must be a non-negative integer")
    if spec.limit_count is not None:
        if not isinstance(spec.limit_count, int) or spec.limit_count < 0:
            raise ValueError("limit must be a non-negative integer")
        sql += " LIMIT ?"
        params.append(spec.limit_count)
        if spec.offset_count:
            sql += " OFFSET ?"
            params.append(spec.offset_count)
    elif spec.offset_count:
        sql += " LIMIT -1 OFFSET ?"
        params.append(spec.offset_count)

    return CompiledQuery(sql=sql, params=params, selected=selected, reverse=reverse)


def _filter_sql(field_path: str, operator: str, expected: Any) -> tuple[str, list[Any]]:
    op = normalize_operator(operator)
    if field_path == "__name__":
        return _name_filter_sql(op, expected)

    if op == "array-contains":
        return _array_contains_sql(field_path, [expected])
    if op == "array-contains-any":
        if not isinstance(expected, (list, tuple)) or not expected:
            raise ValueError("array-contains-any requires a non-empty list")
        return _array_contains_sql(field_path, list(expected))
    if op == "in":
        if not isinstance(expected, (list, tuple)) or not expected:
            raise ValueError("in requires a non-empty list")
        return _in_sql(field_path, list(expected), negate=False)
    if op == "not-in":
        if not isinstance(expected, (list, tuple)) or not expected:
            raise ValueError("not-in requires a non-empty list")
        return _in_sql(field_path, list(expected), negate=True)

    if op in {"==", "!="}:
        return _equality_sql(field_path, op, expected)
    if op in {"<", "<=", ">", ">="}:
        unwrap = _unwrap_sql(field_path)
        present = _present_sql(field_path)
        # "= 1" keeps the present check one expression (it is 0 or 1, never NULL), so it
        # matches the column after parent_collection in an order index (order_index_columns,
        # e.g. documents_parent_published_order) and SQLite serves the range from that index
        # instead of parsing every doc in the collection.
        return f"{present} = 1 AND {unwrap} {op} ?", [_bind_scalar(expected)]
    raise ValueError(f"unsupported query operator: {operator}")


def _equality_sql(field_path: str, op: str, expected: Any) -> tuple[str, list[Any]]:
    unwrap = _unwrap_sql(field_path)
    present = _present_sql(field_path)
    if expected is None:
        if op == "==":
            return f"{_type_sql(field_path)} = 'null'", []
        return f"{_type_sql(field_path)} IS NOT NULL AND {_type_sql(field_path)} != 'null'", []
    if isinstance(expected, (list, tuple, dict)):
        json_kind = "object" if isinstance(expected, dict) else "array"
        type_sql = _type_sql(field_path)
        bound = _bind_json(expected)
        if op == "==":
            return f"{type_sql} = '{json_kind}' AND {unwrap} = ?", [bound]
        return f"(NOT {present} OR {type_sql} != '{json_kind}' OR {unwrap} != ?)", [bound]
    if op == "==":
        return f"{present} AND {unwrap} = ?", [_bind_scalar(expected)]
    return f"(NOT {present} OR {unwrap} != ?)", [_bind_scalar(expected)]


def _name_filter_sql(op: str, expected: Any) -> tuple[str, list[Any]]:
    if op == "==":
        return "document_id = ?", [str(expected)]
    if op == "!=":
        return "document_id != ?", [str(expected)]
    if op in {"<", "<=", ">", ">="}:
        return f"document_id {op} ?", [str(expected)]
    if op == "in":
        if not isinstance(expected, (list, tuple)) or not expected:
            raise ValueError("in requires a non-empty list")
        placeholders = ", ".join("?" for _ in expected)
        return f"document_id IN ({placeholders})", [str(item) for item in expected]
    if op == "not-in":
        if not isinstance(expected, (list, tuple)) or not expected:
            raise ValueError("not-in requires a non-empty list")
        placeholders = ", ".join("?" for _ in expected)
        return f"document_id NOT IN ({placeholders})", [str(item) for item in expected]
    raise ValueError(f"unsupported query operator for __name__: {op}")


def _in_sql(field_path: str, expected: list[Any], *, negate: bool) -> tuple[str, list[Any]]:
    unwrap = _unwrap_sql(field_path)
    present = _present_sql(field_path)
    placeholders = ", ".join("?" for _ in expected)
    params = [_bind_scalar(item) for item in expected]
    if negate:
        return f"(NOT {present} OR {unwrap} NOT IN ({placeholders}))", params
    return f"{present} AND {unwrap} IN ({placeholders})", params


def _encode_array_values(values: Any) -> list[str]:
    if not isinstance(values, (list, tuple)) or not values:
        raise ValueError("array-contains-any requires a non-empty list")
    encoded = []
    for item in values:
        value = encode_array_value(item)
        if value is None:
            raise ValueError("array membership queries only support scalar values")
        encoded.append(value)
    return encoded


def _array_contains_sql(field_path: str, values: list[Any]) -> tuple[str, list[Any]]:
    encoded = _encode_array_values(values)
    path = _json_path(field_path)
    if "." in field_path:
        placeholders = ", ".join("?" for _ in values)
        type_sql = _type_sql(field_path)
        clause = (
            f"{type_sql} = 'array' AND EXISTS (SELECT 1 FROM json_each(documents.data_json, "
            f"'{path}') WHERE json_each.value IN ({placeholders}))"
        )
        return clause, [_bind_scalar(item) for item in values]
    placeholders = ", ".join("?" for _ in encoded)
    clause = (
        "EXISTS (SELECT 1 FROM document_array_values AS array_values "
        "WHERE array_values.path = documents.path AND array_values.field = ? "
        f"AND array_values.value IN ({placeholders}))"
    )
    return clause, [field_path, *encoded]


def order_index_columns(field_path: str) -> str:
    """The two index columns that let SQLite serve ``ORDER BY field`` from an index.

    They are the exact expressions ``_order_sql`` sorts by (present first, then the
    unwrapped value), so an index on ``(parent_collection, <these>)`` lets
    ``WHERE parent_collection = ? ORDER BY field DESC LIMIT n`` walk n index entries
    instead of parsing and sorting every document in the collection.
    """

    return f"{_present_sql(field_path)}, {_unwrap_sql(field_path)}"


def _order_sql(orders: list[tuple[str, str]], ranged: set[str] | frozenset[str] = frozenset()) -> str:
    if not orders:
        return ""
    parts: list[str] = []
    for field_path, direction in orders:
        if not isinstance(field_path, str):
            raise ValueError("order field must be a string")
        reverse = descending_order(direction)
        suffix = "DESC" if reverse else "ASC"
        if field_path == "__name__":
            parts.append(f"document_id {suffix}")
            continue
        if field_path not in ranged:
            parts.append(f"{_present_sql(field_path)} {suffix}")
        parts.append(f"{_unwrap_sql(field_path)} {suffix}")
    return ", ".join(parts)


def decode_query_row(row: Any, selected: list[str] | None) -> dict[str, Any]:
    path = row["path"]
    document_id = path.rsplit("/", 1)[-1]
    if selected is None:
        data = denormalise_value(json.loads(row["data_json"]))
    else:
        data = decode_selected(row, selected)
    return {
        "path": path,
        "id": document_id,
        "data": data,
        "hash": row["document_hash"],
        "updated_at": row["updated_at"],
    }


def decode_selected(row: Any, selected: list[str]) -> dict[str, Any]:
    """The data of a row read with ``selection_columns``: only the fields that exist."""

    data: dict[str, Any] = {}
    for index, field_path in enumerate(selected):
        json_type = row[f"t{index}"]
        if json_type is None:
            continue
        value = _decode_extracted(json_type, row[f"s{index}"])
        _assign_field(data, field_path, value)
    return data


def _decode_extracted(json_type: str, value: Any) -> Any:
    if json_type == "null":
        return None
    if json_type == "true":
        return True
    if json_type == "false":
        return False
    if json_type in {"object", "array"}:
        if isinstance(value, (bytes, bytearray)):
            value = value.decode("utf-8")
        if isinstance(value, str):
            return denormalise_value(json.loads(value))
        return denormalise_value(value)
    if json_type == "integer":
        return int(value)
    if json_type == "real":
        return float(value)
    if isinstance(value, dict):
        return denormalise_value(value)
    return value


def _assign_field(data: dict[str, Any], field_path: str, value: Any) -> None:
    target = data
    parts = field_path.split(".")
    for part in parts[:-1]:
        child = target.get(part)
        if not isinstance(child, dict):
            child = {}
            target[part] = child
        target = child
    target[parts[-1]] = value
