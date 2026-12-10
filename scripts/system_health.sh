#!/usr/bin/env bash
set -euo pipefail

# Default configuration
CPU_WARN=80
MEM_WARN=80
DISK_WARN=80
CPU_CRIT=95
MEM_CRIT=95
DISK_CRIT=90
LOG_FILE="health_log.txt"
MAX_LOG_BYTES=1048576 # 1 MiB
MAX_ROTATIONS=3
JSON_OUTPUT=false

usage() {
  cat <<'EOF'
Usage: system_health.sh [OPTIONS]

Collects host CPU, memory, disk usage (all mounted filesystems), load average,
and the top 5 processes by memory. Appends timestamped entries to health_log.txt
with automatic log rotation.

Options:
  --cpu <percent>       CPU warning threshold percentage (default: 80)
  --mem <percent>       Memory warning threshold percentage (default: 80)
  --disk <percent>      Disk warning threshold percentage (default: 80)
  --log-file <path>     Log file path (default: health_log.txt)
  --json                Emit structured JSON output to stdout
  -h, --help            Show this help message and exit

Exit codes:
  0  Healthy  (all metrics below warning thresholds)
  1  Warning  (one or more metrics >= warning threshold)
  2  Critical (one or more metrics >= critical threshold)
EOF
}

validate_percent() {
  local name="$1"
  local value="$2"
  if ! [[ "$value" =~ ^[0-9]+$ ]] || (( value < 1 || value > 100 )); then
    printf 'Error: %s threshold must be an integer between 1 and 100 (got "%s")\n' "$name" "$value" >&2
    exit 2
  fi
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --cpu)
      [[ $# -ge 2 ]] || { printf 'Error: --cpu requires a value\n' >&2; exit 2; }
      CPU_WARN="$2"
      validate_percent "--cpu" "$CPU_WARN"
      shift 2
      ;;
    --mem)
      [[ $# -ge 2 ]] || { printf 'Error: --mem requires a value\n' >&2; exit 2; }
      MEM_WARN="$2"
      validate_percent "--mem" "$MEM_WARN"
      shift 2
      ;;
    --disk)
      [[ $# -ge 2 ]] || { printf 'Error: --disk requires a value\n' >&2; exit 2; }
      DISK_WARN="$2"
      validate_percent "--disk" "$DISK_WARN"
      shift 2
      ;;
    --log-file)
      [[ $# -ge 2 ]] || { printf 'Error: --log-file requires a value\n' >&2; exit 2; }
      LOG_FILE="$2"
      shift 2
      ;;
    --json)
      JSON_OUTPUT=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      printf 'Error: Unknown option "%s"\n' "$1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

# Ensure critical thresholds remain >= warning thresholds
if (( CPU_WARN >= CPU_CRIT )); then
  CPU_CRIT=100
fi
if (( MEM_WARN >= MEM_CRIT )); then
  MEM_CRIT=100
fi
if (( DISK_WARN >= DISK_CRIT )); then
  DISK_CRIT=100
fi

rotate_log() {
  local file="$1"
  if [[ ! -f "$file" ]]; then
    return 0
  fi

  local size
  size="$(wc -c < "$file")"
  if (( size < MAX_LOG_BYTES )); then
    return 0
  fi

  local i
  for (( i = MAX_ROTATIONS; i >= 1; i-- )); do
    local prev=$(( i - 1 ))
    if (( prev == 0 )); then
      if [[ -f "$file" ]]; then
        mv -f "$file" "${file}.1"
      fi
    else
      if [[ -f "${file}.${prev}" ]]; then
        mv -f "${file}.${prev}" "${file}.${i}"
      fi
    fi
  done
}

get_cpu_usage() {
  if [[ -r /proc/stat ]]; then
    local line1 line2
    read -r line1 < /proc/stat
    sleep 0.2
    read -r line2 < /proc/stat

    awk -v l1="$line1" -v l2="$line2" 'BEGIN {
      split(l1, a, /[[:space:]]+/)
      split(l2, b, /[[:space:]]+/)
      idle1 = a[5] + a[6]
      idle2 = b[5] + b[6]
      total1 = 0; total2 = 0
      for (i = 2; i <= 9; i++) {
        total1 += a[i]
        total2 += b[i]
      }
      diff_total = total2 - total1
      diff_idle = idle2 - idle1
      if (diff_total <= 0) {
        printf "0.0"
      } else {
        printf "%.1f", ((diff_total - diff_idle) / diff_total) * 100
      }
    }'
    return 0
  fi

  printf '0.0'
}

get_memory_usage() {
  if [[ -r /proc/meminfo ]]; then
    awk '
      /^MemTotal:/     { total = $2 }
      /^MemAvailable:/ { avail = $2 }
      /^MemFree:/      { free = $2 }
      /^Buffers:/      { buffers = $2 }
      /^Cached:/       { cached = $2 }
      END {
        if (total <= 0) {
          printf "0.0 0 0"
          exit
        }
        if (avail == 0) {
          avail = free + buffers + cached
        }
        used = total - avail
        pct = (used / total) * 100
        printf "%.1f %d %d", pct, int(used / 1024), int(total / 1024)
      }
    ' /proc/meminfo
    return 0
  fi

  printf '0.0 0 0'
}

get_load_average() {
  if [[ -r /proc/loadavg ]]; then
    awk '{ printf "%s %s %s", $1, $2, $3 }' /proc/loadavg
    return 0
  fi
  uptime | awk -F'load average:' '{ gsub(/^[[:space:]]+/, "", $2); gsub(/,/, "", $2); print $2 }'
}

json_escape() {
  local s="$1"
  s="${s//\\/\\\\}"
  s="${s//\"/\\\"}"
  s="${s//$'\n'/\\n}"
  s="${s//$'\r'/}"
  s="${s//$'\t'/\\t}"
  printf '%s' "$s"
}

TIMESTAMP="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
HOSTNAME_VAL="$(hostname 2>/dev/null || printf 'unknown')"

CPU_PCT="$(get_cpu_usage)"
read -r MEM_PCT MEM_USED_MB MEM_TOTAL_MB <<< "$(get_memory_usage)"
read -r LOAD_1 LOAD_5 LOAD_15 <<< "$(get_load_average)"

# Collect all mounted local/non-virtual filesystems in POSIX format
DISK_RAW="$(df -P -x tmpfs -x devtmpfs -x squashfs -x overlay 2>/dev/null || true)"
if [[ -z "$DISK_RAW" ]]; then
  DISK_RAW="$(df -P 2>/dev/null || true)"
fi

DISK_ROWS=()
while IFS= read -r row; do
  if [[ -n "$row" ]]; then
    DISK_ROWS+=("$row")
  fi
done < <(printf '%s\n' "$DISK_RAW" | awk 'NR > 1 { gsub(/%/, "", $5); if ($5 ~ /^[0-9]+$/ && $3 ~ /^[0-9]+$/ && $2 ~ /^[0-9]+$/) printf "%s|%s|%s|%s|%s\n", $1, $6, $5, $3, $2 }')

MAX_DISK_PCT=0
if (( ${#DISK_ROWS[@]} > 0 )); then
  for row in "${DISK_ROWS[@]}"; do
    IFS='|' read -r _fs _mnt pct _used _total <<< "$row"
    if [[ "$pct" =~ ^[0-9]+$ ]] && (( pct > MAX_DISK_PCT )); then
      MAX_DISK_PCT="$pct"
    fi
  done
fi

# Collect top 5 processes by memory (comm placed last so spaces in process names are preserved)
TOP_PROCS=()
while IFS= read -r proc_line; do
  if [[ -n "$proc_line" ]]; then
    TOP_PROCS+=("$proc_line")
  fi
done < <(ps -eo pid=,%mem=,%cpu=,comm= --sort=-%mem 2>/dev/null | head -n 5 | awk '{ pid=$1; pmem=$2; pcpu=$3; $1=$2=$3=""; sub(/^[[:space:]]+/, ""); printf "%s|%s|%s|%s\n", pid, $0, pmem, pcpu }')

# Evaluate thresholds
CPU_INT="${CPU_PCT%.*}"
MEM_INT="${MEM_PCT%.*}"
CPU_INT="${CPU_INT:-0}"
MEM_INT="${MEM_INT:-0}"

EXIT_CODE=0
STATUS_LABEL="HEALTHY"
WARNINGS=()
CRITICALS=()

if (( CPU_INT >= CPU_CRIT )); then
  EXIT_CODE=2
  STATUS_LABEL="CRITICAL"
  CRITICALS+=("CPU usage ${CPU_PCT}% >= critical threshold ${CPU_CRIT}%")
elif (( CPU_INT >= CPU_WARN )); then
  if (( EXIT_CODE < 1 )); then EXIT_CODE=1; fi
  if [[ "$STATUS_LABEL" == "HEALTHY" ]]; then STATUS_LABEL="WARNING"; fi
  WARNINGS+=("CPU usage ${CPU_PCT}% >= warning threshold ${CPU_WARN}%")
fi

if (( MEM_INT >= MEM_CRIT )); then
  EXIT_CODE=2
  STATUS_LABEL="CRITICAL"
  CRITICALS+=("Memory usage ${MEM_PCT}% >= critical threshold ${MEM_CRIT}%")
elif (( MEM_INT >= MEM_WARN )); then
  if (( EXIT_CODE < 1 )); then EXIT_CODE=1; fi
  if [[ "$STATUS_LABEL" == "HEALTHY" ]]; then STATUS_LABEL="WARNING"; fi
  WARNINGS+=("Memory usage ${MEM_PCT}% >= warning threshold ${MEM_WARN}%")
fi

if (( MAX_DISK_PCT >= DISK_CRIT )); then
  EXIT_CODE=2
  STATUS_LABEL="CRITICAL"
  CRITICALS+=("Max disk usage ${MAX_DISK_PCT}% >= critical threshold ${DISK_CRIT}%")
elif (( MAX_DISK_PCT >= DISK_WARN )); then
  if (( EXIT_CODE < 1 )); then EXIT_CODE=1; fi
  if [[ "$STATUS_LABEL" == "HEALTHY" ]]; then STATUS_LABEL="WARNING"; fi
  WARNINGS+=("Max disk usage ${MAX_DISK_PCT}% >= warning threshold ${DISK_WARN}%")
fi

mkdir -p "$(dirname "$LOG_FILE")"

# Format human-readable log entry
{
  printf '====================================================================\n'
  printf '[%s] host=%s status=%s cpu=%s%% mem=%s%% (%s/%s MiB) max_disk=%s%% load=%s,%s,%s\n' \
    "$TIMESTAMP" "$HOSTNAME_VAL" "$STATUS_LABEL" "$CPU_PCT" "$MEM_PCT" "$MEM_USED_MB" "$MEM_TOTAL_MB" "$MAX_DISK_PCT" "$LOAD_1" "$LOAD_5" "$LOAD_15"

  if (( ${#CRITICALS[@]} > 0 )); then
    for msg in "${CRITICALS[@]}"; do
      printf '[CRITICAL] %s\n' "$msg"
    done
  fi
  if (( ${#WARNINGS[@]} > 0 )); then
    for msg in "${WARNINGS[@]}"; do
      printf '[WARNING] %s\n' "$msg"
    done
  fi

  printf 'Filesystems:\n'
  if (( ${#DISK_ROWS[@]} > 0 )); then
    for row in "${DISK_ROWS[@]}"; do
      IFS='|' read -r fs mnt pct used_kb total_kb <<< "$row"
      printf '  - mount=%s fs=%s used=%s%% (%s/%s KiB)\n' "$mnt" "$fs" "$pct" "$used_kb" "$total_kb"
    done
  fi

  printf 'Top 5 Processes by Memory:\n'
  if (( ${#TOP_PROCS[@]} > 0 )); then
    for proc_line in "${TOP_PROCS[@]}"; do
      IFS='|' read -r pid comm pmem pcpu <<< "$proc_line"
      printf '  - pid=%s cmd=%s mem=%s%% cpu=%s%%\n' "$pid" "$comm" "$pmem" "$pcpu"
    done
  fi
} > "${LOG_FILE}.tmp_entry"

rotate_log "$LOG_FILE"
cat "${LOG_FILE}.tmp_entry" >> "$LOG_FILE"

if [[ "$JSON_OUTPUT" == true ]]; then
  # Build JSON arrays cleanly without external jq dependency
  disk_json=""
  if (( ${#DISK_ROWS[@]} > 0 )); then
    for row in "${DISK_ROWS[@]}"; do
      IFS='|' read -r fs mnt pct used_kb total_kb <<< "$row"
      fs_esc="$(json_escape "$fs")"
      mnt_esc="$(json_escape "$mnt")"
      item="$(printf '{"filesystem":"%s","mountpoint":"%s","used_percent":%s,"used_kb":%s,"total_kb":%s}' "$fs_esc" "$mnt_esc" "$pct" "$used_kb" "$total_kb")"
      if [[ -n "$disk_json" ]]; then disk_json+=","; fi
      disk_json+="$item"
    done
  fi

  proc_json=""
  if (( ${#TOP_PROCS[@]} > 0 )); then
    for proc_line in "${TOP_PROCS[@]}"; do
      IFS='|' read -r pid comm pmem pcpu <<< "$proc_line"
      comm_esc="$(json_escape "$comm")"
      item="$(printf '{"pid":%s,"command":"%s","mem_percent":%s,"cpu_percent":%s}' "$pid" "$comm_esc" "$pmem" "$pcpu")"
      if [[ -n "$proc_json" ]]; then proc_json+=","; fi
      proc_json+="$item"
    done
  fi

  alerts_json=""
  if (( ${#CRITICALS[@]} > 0 )); then
    for msg in "${CRITICALS[@]}"; do
      msg_esc="$(json_escape "[CRITICAL] $msg")"
      if [[ -n "$alerts_json" ]]; then alerts_json+=","; fi
      alerts_json+="\"${msg_esc}\""
    done
  fi
  if (( ${#WARNINGS[@]} > 0 )); then
    for msg in "${WARNINGS[@]}"; do
      msg_esc="$(json_escape "[WARNING] $msg")"
      if [[ -n "$alerts_json" ]]; then alerts_json+=","; fi
      alerts_json+="\"${msg_esc}\""
    done
  fi

  printf '{"timestamp":"%s","hostname":"%s","status":"%s","exit_code":%d,"cpu_percent":%s,"memory":{"used_percent":%s,"used_mb":%s,"total_mb":%s},"max_disk_percent":%s,"load_average":{"1m":%s,"5m":%s,"15m":%s},"filesystems":[%s],"top_processes_by_memory":[%s],"alerts":[%s]}\n' \
    "$TIMESTAMP" \
    "$(json_escape "$HOSTNAME_VAL")" \
    "$STATUS_LABEL" \
    "$EXIT_CODE" \
    "$CPU_PCT" \
    "$MEM_PCT" \
    "$MEM_USED_MB" \
    "$MEM_TOTAL_MB" \
    "$MAX_DISK_PCT" \
    "$LOAD_1" \
    "$LOAD_5" \
    "$LOAD_15" \
    "$disk_json" \
    "$proc_json" \
    "$alerts_json"
else
  cat "${LOG_FILE}.tmp_entry"
fi

rm -f "${LOG_FILE}.tmp_entry"
exit "$EXIT_CODE"
