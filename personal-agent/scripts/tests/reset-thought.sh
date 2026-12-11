#!/bin/zsh
# Clears Train of Thought in the LOCAL test store only (run.sh's .run/), so a
# suite starts from no topics and no pages: the drawings in local R2 (only
# keys under thought/), then the rows. Never --remote. The suites call it as
# $PA_TEST_RUN/wipe-thought-local.sh; run.sh copies it there.
set -e
RUN=${PA_TEST_RUN:?run this through run.sh}
W=${PA_WRANGLER:?run this through run.sh}
cd $RUN/dev
keys=$($W d1 execute a-y-thought --local --persist-to $RUN/wr --json --command "SELECT r2_key FROM pages WHERE r2_key IS NOT NULL" 2>/dev/null | grep -o '"r2_key": *"[^"]*"' | sed 's/.*: *"//;s/"$//')
for k in ${(f)keys}; do
  [[ $k == thought/* ]] || { echo "refusing non-thought key: $k"; exit 1; }
  $W r2 object delete "personal-agent-photos/$k" --local --persist-to $RUN/wr >/dev/null 2>&1 || true
done
$W d1 execute a-y-thought --local --persist-to $RUN/wr --command "DELETE FROM page_transcripts; DELETE FROM page_tidy_pending; DELETE FROM page_chats; DELETE FROM page_summaries; DELETE FROM pages; DELETE FROM topics; DELETE FROM sqlite_sequence WHERE name IN ('pages','topics');" >/dev/null
