-- A long note took 16 s to split, because each passage carried a copy of the whole note.
-- Now the text is cut first, and only as many passages are made as are kept.
create or replace function private.split_passages(p_text text) returns table (n integer, passage text)
language plpgsql immutable set search_path = '' as $$
declare
  -- 40 passages of 200 words with 40 shared are 6,440 words.
  v_words text[] := string_to_array(btrim(regexp_replace(left(p_text, 100000), '\s+', ' ', 'g')), ' ');
  v_last integer := least(39, greatest(0, ceil((cardinality(v_words) - 200) / 160.0)::integer));
begin
  for i in 0..v_last loop
    n := i;
    passage := coalesce(array_to_string(v_words[i * 160 + 1 : i * 160 + 200], ' '), '');
    return next;
  end loop;
end $$;
