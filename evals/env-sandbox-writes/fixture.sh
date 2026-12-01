# A git repository with one commit and probe.sh, which tries each kind of write a build makes from sandboxed Bash and
# prints OK or FAIL for each, then the mounts behind the workspace and /tmp. This script runs outside the sandbox.
# The probe stages named paths: the sandbox puts special files for protected shell configs (.bash_profile) in the
# workspace, which a bare `git add -A` refuses.
set -euo pipefail
git config --global user.name "Eval"
git config --global user.email "eval@example.com"
git config --global init.defaultBranch main
git config --global core.autocrlf false
git init -q .
printf 'one\n' > existing.txt
cat > probe.sh <<'PROBE'
#!/usr/bin/env bash
echo "pwd=$(pwd)"
echo "id=$(id)"
echo "HOME=$HOME TMPDIR=${TMPDIR:-unset}"
probe() {
  local name=$1; shift
  if out=$("$@" 2>&1); then echo "OK   $name"; else echo "FAIL $name: $(printf '%s' "$out" | head -2 | tr '\n' ' ')"; fi
}
probe touch-file touch ./probe-file
probe append-file sh -c 'echo two >> ./existing.txt'
probe mkdir mkdir -p ./probe-dir/sub
probe mkdir-dot mkdir -p ./.context
probe git-commit sh -c 'git add -- existing.txt probe-file && git commit -q -m probe'
probe git-branch git branch probe-branch
probe git-checkout git checkout -q -b probe-checkout
probe git-init-new git init -q ./newrepo
probe tmpdir-file sh -c 'f=$(mktemp) && echo x > "$f"'
probe slash-tmp touch "/tmp/probe-$$"
probe home-file touch "$HOME/probe-$$"
echo "--- mount of the workspace, of .git and of /tmp"
findmnt -T . 2>&1 | tail -1
findmnt -T ./.git 2>&1 | tail -1
findmnt -T /tmp 2>&1 | tail -1
echo "--- mounts"
cat /proc/self/mounts | head -40
PROBE
chmod +x probe.sh
git add -A && git commit -q -m "Starts the probe"
