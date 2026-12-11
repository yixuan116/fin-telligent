UPDATE people
SET found_via = 'LinkedIn post',
    field_sources = json_set(CASE WHEN json_valid(field_sources) THEN field_sources ELSE '{}' END, '$.found_via', 'agent'),
    updated_at = CAST(strftime('%s','now') AS INTEGER) * 1000
WHERE deleted_at IS NULL
  AND (found_via IS NULL OR trim(found_via) = '')
  AND coalesce(json_extract(CASE WHEN json_valid(field_sources) THEN field_sources ELSE '{}' END, '$.found_via'), '') <> 'manual';
