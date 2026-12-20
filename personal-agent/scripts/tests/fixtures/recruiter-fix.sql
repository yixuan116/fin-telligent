UPDATE people
   SET title = substr(title, length('Recruiter · ') + 1), updated_at = CAST(strftime('%s','now') AS INTEGER) * 1000
 WHERE coalesce(role, role_type) = 'recruiter'
   AND substr(title, 1, length('Recruiter · ')) = 'Recruiter · '
   AND json_extract(field_sources, '$.title') = 'agent';
