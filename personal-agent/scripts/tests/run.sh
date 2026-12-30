#!/bin/zsh
# The headless-Chrome test suite for personal-agent, run against a local copy
# of the app with the model stubbed. Nothing here touches the live site or
# its data: every database and bucket is local, and the reader and the
# model are stub/reader.js and stub/model.js.
#
#   zsh scripts/tests/run.sh            # every suite, in order
#   zsh scripts/tests/run.sh ui-test    # setup, then only the suites named
#
# Everything a run makes (the app copy, local databases, Chrome profiles,
# screenshots, logs) goes into scripts/tests/.run/, which is gitignored and
# deleted when the run ends. Chrome runs headless with its own profile under
# .run/, never the user's own Chrome. Needs port 8799 free.
emulate -L zsh
T=${0:A:h}
P=${T:h:h}
RUN=$T/.run
W=$P/node_modules/.bin/wrangler
export PA_TEST_RUN=$RUN PA_WRANGLER=$W
TEST_USER=u-test-0001

cleanup() {
  [[ -n $SERVER ]] && kill $SERVER 2>/dev/null
  pkill -f "persist-to $RUN/wr" 2>/dev/null
  sleep 1
  rm -rf $RUN
}
trap cleanup EXIT INT TERM

if curl -s -o /dev/null --max-time 2 http://127.0.0.1:8799/; then echo "port 8799 is in use: stop that server first"; exit 1; fi
rm -rf $RUN && mkdir -p $RUN/dev

# ---- the app, copied, with the stub reader and model and a local-only config ----
# The databases and buckets keep their production names, because the
# suites name them so; every command, here and in the suites, runs with --local against
# .run/wr, and the ids below are made up, so nothing can reach the live ones.
cp -R $P/.assetsignore $P/index.html $P/sw.js $P/cat.svg $P/raccoon.svg $P/icon-*.png $P/manifest.json $P/worker.js $P/search $P/pipeline $P/thought $P/targets $P/mcp $P/gesture $P/shared $P/holiday $RUN/dev/
cp $T/stub/reader.js $RUN/dev/thought/server/reader.js
cp $T/stub/model.js $RUN/dev/shared/model.js
print -r -- 'name = "personal-agent-test"
main = "worker.js"
compatibility_date = "2026-11-01"
[assets]
directory = "./"
binding = "ASSETS"
[[d1_databases]]
binding = "DB"
database_name = "personal-agent-db"
database_id = "00000000-0000-0000-0000-000000000001"
[[d1_databases]]
binding = "PIPELINE_DB"
database_name = "a-y-pipeline"
database_id = "00000000-0000-0000-0000-000000000002"
[[d1_databases]]
binding = "THOUGHT_DB"
database_name = "a-y-thought"
database_id = "00000000-0000-0000-0000-000000000003"
[[d1_databases]]
binding = "TARGETS_DB"
database_name = "a-y-targets"
database_id = "00000000-0000-0000-0000-000000000004"
[vars]
ADMIN_INVITES = "yixuan,yixuan-mac,yixuan-ipad"
[[r2_buckets]]
binding = "BACKUPS"
bucket_name = "personal-agent-backups"
[[r2_buckets]]
binding = "PHOTOS"
bucket_name = "personal-agent-photos"' > $RUN/dev/wrangler.toml

# ---- local databases: the schemas, and two test-only invites ----
# ADMINTOKEN opens the admin's link (label yixuan-mac), ALEXTOKEN Alex's
# (label alex-phone); both belong to one made-up account.
d1() { (cd $RUN/dev && $W d1 execute $1 --local --persist-to $RUN/wr "${@:2}" >/dev/null 2>&1) }
d1 personal-agent-db --file $P/schema.sql
d1 personal-agent-db --file $P/mcp/server/schema.sql
d1 a-y-pipeline --file $P/pipeline/server/schema.sql
d1 a-y-thought --file $P/thought/server/schema.sql
d1 a-y-targets --file $P/targets/server/schema.sql
# Targets' and Key Materials' write tokens and the MCP secret, for this local server only.
print -r -- 'TARGETS_WRITE_TOKEN=test-targets-token
MATERIALS_WRITE_TOKEN=test-materials-token
MCP_SECRET=test-mcp-secret' > $RUN/dev/.dev.vars
hash() { printf %s $1 | shasum -a 256 | cut -d' ' -f1 }
d1 personal-agent-db --command "INSERT INTO invites (token_hash, user_id, label, created_at) VALUES ('$(hash ADMINTOKEN)', '$TEST_USER', 'yixuan-mac', 1), ('$(hash ALEXTOKEN)', '$TEST_USER', 'alex-phone', 1)"
node $T/fixtures/state.mjs $TEST_USER > $RUN/state.sql
cp $T/fixtures/*.sql $RUN/

# The Thought reset the suites call between them, by this name.
cp $T/reset-thought.sh $RUN/wipe-thought-local.sh
reset_pipeline() { d1 a-y-pipeline --command "DELETE FROM status_options; DELETE FROM person_emails; DELETE FROM person_links; DELETE FROM custom_values; DELETE FROM custom_columns; DELETE FROM posts; UPDATE people SET reports_to = NULL; DELETE FROM people; DELETE FROM sqlite_sequence;" }
reset_states() { d1 personal-agent-db --command "DELETE FROM states" }
load_state() { d1 personal-agent-db --file $RUN/state.sql }

# ---- the server ----
(cd $RUN/dev && exec $W dev --local --ip 127.0.0.1 --port 8799 --persist-to $RUN/wr --test-scheduled --show-interactive-dev-session=false > $RUN/server.log 2>&1) &
SERVER=$!
for i in {1..90}; do grep -q "Ready on" $RUN/server.log 2>/dev/null && break; sleep 1; done
grep -q "Ready on" $RUN/server.log || { echo "the local server did not start:"; tail -20 $RUN/server.log; exit 1; }

# ---- the suites, setup suites first ----
typeset -a RESULTS
only=($@)
# ui-test reads the rows api-test writes: asking for it brings api-test along.
if (( ${#only} )) && (( ${only[(Ie)ui-test]} )) && ! (( ${only[(Ie)api-test]} )); then only+=(api-test); fi
TOTAL_OK=0; TOTAL_BAD=0
wanted() { (( ${#only} == 0 || ${only[(Ie)$1]} )) }
run() {
  wanted $1 || return 0
  local out ok bad
  out=$(cd $T && perl -e 'alarm 600; exec @ARGV' node $1.mjs 2>&1)
  print -r -- "$out" | grep -v "^PASS" | grep -v "^[0-9]* passed, [0-9]* failed$" | sed "s/^/  [$1] /" | cut -c1-400
  ok=$(print -r -- "$out" | grep -c "^PASS"); bad=$(print -r -- "$out" | grep -c "^FAIL")
  print -r -- "$out" | grep -q "^[0-9]* passed, [0-9]* failed$" || { bad=$((bad+1)); print "  [$1] did not finish"; }
  RESULTS+=("$(printf '%-24s %4d passed %3d failed' $1 $ok $bad)")
  TOTAL_OK=$((TOTAL_OK+ok)); TOTAL_BAD=$((TOTAL_BAD+bad))
  print "done: $1 ($ok passed, $bad failed)"
}
# What a deploy would publish, read from the real folder: no dump, backup, import, secret or log.
run upload-list-test
reset_pipeline; reset_states
# The shared page, Calendar and Sweet Spot: from empty data; each sets up its own.
for t in api-test email-api-test ui-test grow-test email-ui-test cos-test pin-test ticker-test; do run $t; done
# Every chat dock on the one shared model: from the fixture state.
load_state; run chat-dock-test; reset_states
# Train of Thought: from the fixture state; each suite clears the Thought tables itself.
load_state; zsh $RUN/wipe-thought-local.sh
for t in thought-api-test thought-ui-test thought-list-test thought-pull-test thought-toolbar-test thought-shape-test thought-pen-test thought-sync-test thought-photo-test thought-summary-test thought-chat-test thought-dock-test thought-flat-test thought-calendar-test thought-tidy-test thought-write-test thought-view-test; do run $t; done
# Sweet Spot table: 40 seeded people and the recruiter-title fix.
# targets-test names one of these people as a hiring manager, so asking for it alone seeds them too.
if wanted table-test || wanted targets-test; then (cd $T && node seed2.mjs >/dev/null 2>&1); d1 a-y-pipeline --file $RUN/recruiter-fix.sql; fi
run table-test
run found-test
# Sweet Spot's signal network: its own people, taken out again at the end.
run signal-test
# Sweet Spot by company, the role a tag: its own people, taken out again at the end.
run roles-test
# Work emails written through MCP: its own person, taken out again at the end.
run email-mcp-test
# A person's own links, on the page and through MCP: its own people, taken out again at the end.
run links-test
# Status per person: the page, a second session, MCP and the import; its own people, taken out again at the end.
run status-test
# Launch: the fixture state again.
load_state; run launch-test
# Links in page blocks: the fixture's Key Materials page.
load_state; run link-test
# Key Materials as a library: the fixture state, its page replaced by the suite.
load_state; run materials-test
# MCP: its tools, its log and its backup, from the fixture state.
load_state; run mcp-test
# MCP on Targets, Sweet Spot and Train of Thought: its own rows in their
# databases, taken out again at the end, because targets-test starts empty.
load_state; run mcp-pages-test
# MCP on a Train of Thought page's text boxes: its own topic and pages, taken out again at the end.
load_state; run mcp-texts-test
# Targets: its own database, from empty; Sweet Spot's seeded people for the HM name.
load_state; run targets-test
# 🪄 Gesture: recorded landmark frames, a canvas stream for the camera.
load_state; run gesture-test
# 🪄 offline: one online visit, then the same profile with no network.
load_state; run gesture-offline-test
# 📅 Calendar's seasonal effect: faked dates, the previews, offline; the fixture state.
load_state; run holiday-test

print "\n== results"
print -l $RESULTS
print "total: $TOTAL_OK passed, $TOTAL_BAD failed"
