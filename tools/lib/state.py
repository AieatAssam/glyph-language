"""Replays the audit log into the state shape of CONTRACTS.md. Pure function of events."""
from tools.lib import audit

VOTES = ("approve", "reject", "abstain")


def rfc_key(n) -> str:
    return f"{int(n):04d}"


def empty_state() -> dict:
    return {
        "rfcs": {}, "prs": {}, "issues": {}, "cycles": [], "escalations": [], "noops": {}, "noop_size": {},
        "spec_version": "0.0.0", "head_hash": audit.GENESIS,
    }


def cycles_since(st, rec) -> int:
    return len(st["cycles"]) - rec["status_cycle"]


def nights_since(st, rec) -> int:
    return len({c.split("/")[0] for c in st["cycles"][rec["status_cycle"]:]})


def _clear_noop(st, key):
    """Forget the no-op counts of one subtask key (`<rfc>:<subtask>`), size refusals included."""
    for field in ("noops", "noop_pr", "noop_size"):
        st.get(field, {}).pop(key, None)


def _set_status(st, rec, status, ts):
    rec["status"] = status
    rec["status_cycle"] = len(st["cycles"])
    rec["status_date"] = ts[:10]


def apply_event(st: dict, ev: dict) -> dict:
    """Apply one event to `st` in place and return it. Mutates existing records, never replaces them."""
    t = ev["type"]
    subj = ev.get("subject") or {}
    data = ev.get("data") or {}
    actor = ev.get("actor")
    ts = ev.get("ts", "")
    rk = rfc_key(subj["rfc"]) if "rfc" in subj else None
    pk = str(subj["pr"]) if "pr" in subj else None
    rec = st["rfcs"].get(rk) if rk else None
    pr = st["prs"].get(pk) if pk else None

    if t == "rfc_opened":
        st["rfcs"][rk] = {
            "number": rk, "title": data.get("title"), "slug": data.get("slug"),
            "author": data.get("author"), "class": data.get("class"), "status": "discussion",
            "pr": data.get("pr"), "branch": data.get("branch"),
            "status_cycle": len(st["cycles"]), "status_date": ts[:10],
            "votes": {}, "accepted_super": False,
            "breaking": bool(data.get("breaking", False)),
            "alters_tests": bool(data.get("alters_tests", False)),
        }
    elif t == "rfc_status" and rec is not None:
        _set_status(st, rec, data["to"], ts)
    elif t == "vote_cast" and rec is not None:
        if rec["status"] == "voting" and data.get("vote") in VOTES and actor:
            rec["votes"][actor] = {"vote": data["vote"], "rationale": data.get("rationale", "")}
    elif t == "rfc_decided" and rec is not None:
        _set_status(st, rec, data["outcome"], ts)
        rec["accepted_super"] = bool(data.get("accepted_super", False))
    elif t in ("rfc_withdrawn", "rfc_lapsed", "rfc_superseded") and rec is not None:
        _set_status(st, rec, {"rfc_withdrawn": "withdrawn", "rfc_lapsed": "lapsed",
                              "rfc_superseded": "superseded"}[t], ts)
    elif t == "pr_opened" and pk is not None:
        st["prs"][pk] = {
            "number": int(pk), "branch": data.get("branch"), "class": data.get("class"),
            "rfc": rfc_key(data["rfc"]) if data.get("rfc") else None, "author": data.get("author"),
            "status": "open", "head_sha": data.get("head_sha"), "reviews": [],
            "subtask_failures": {}, "subtask": data.get("subtask"),
        }
    elif t == "rfc_revised" and rk is not None:
        # A designer's revision is new text: refusals counted against the old text must not keep the subtask
        # escalated forever (run 46239434082: 0011:6, 0104:13, 0109:4 and 0112:3 sat at the limit, so the planner
        # assigned no implementer and nothing could publish to clear them). A size refusal is not about the RFC's
        # text: the plan line is still too big after a revision (run 47213553858: RFC 0104 subtask 13 looped ~30
        # times), so its counts stay until a publish on that PR clears them.
        for key in [k for k in st.get("noops", {}) if k.startswith(f"{rk}:") and not st.get("noop_size", {}).get(k)]:
            _clear_noop(st, key)
    elif t == "pr_updated" and pr is not None:
        if data.get("head_sha"):
            pr["head_sha"] = data["head_sha"]
        # No-ops escalate only when they come in a row: a published update to the same subtask clears its counts.
        # An update to another subtask of the PR must not reset them (run 45342653347: a subtask 6 publish on PR 71
        # kept resetting the size refusals of subtasks 1, so the planner never split them).
        sub = data.get("subtask")
        for key in [k for k, n in st.get("noop_pr", {}).items() if n == pr["number"]
                    and (sub is None or k.endswith(f":{int(sub)}"))]:
            _clear_noop(st, key)
    elif t == "review_posted" and pr is not None:
        pr["reviews"].append({"agent": actor, "verdict": data.get("verdict"), "sha": data.get("sha")})
    elif t == "gate_blocked" and pr is not None and data.get("subtask") is not None:
        key = str(data["subtask"])
        pr["subtask_failures"][key] = pr["subtask_failures"].get(key, 0) + 1
    elif t == "pr_closed" and pr is not None:
        pr["status"] = "closed"
    elif t == "subtask_noop" and rk is not None and data.get("subtask") is not None and (
            not data.get("refused") or any("changed lines" in str(r) or "no files to change" in str(r)
                                           for r in data["refused"])):
        # A refusal for some other reason (bad path, malformed output) did not count: it may be a fluke. A refusal
        # for size does count: the subtask is too big as written, and only escalation makes the planner split it.
        # "no files to change" counts too: the same subtask came back empty six times in run 46451705217 and the
        # planner kept handing it out.
        key = f"{rk}:{int(data['subtask'])}"
        st.setdefault("noops", {})[key] = st.get("noops", {}).get(key, 0) + 1
        if any("changed lines" in str(r) for r in data.get("refused") or []):  # kept apart: see rfc_revised
            st.setdefault("noop_size", {})[key] = st.get("noop_size", {}).get(key, 0) + 1
        if data.get("pr"):
            st.setdefault("noop_pr", {})[key] = int(data["pr"])
    elif t == "merged" and pr is not None:
        pr["status"] = "merged"
        if data.get("spec_after"):
            st["spec_version"] = data["spec_after"]
        if data.get("rfc_implemented") and pr.get("rfc") in st["rfcs"]:
            _set_status(st, st["rfcs"][pr["rfc"]], "implemented", ts)
        for k in data.get("rfcs_implemented") or []:
            if str(k) in st["rfcs"]:
                _set_status(st, st["rfcs"][str(k)], "implemented", ts)
    elif t == "issue_opened" and "issue" in subj:
        st["issues"][str(subj["issue"])] = {
            "number": subj["issue"], "title": data.get("title"),
            "author": data.get("author"), "status": "open", "body": data.get("body"),
        }
    elif t == "issue_closed" and "issue" in subj:
        iss = st["issues"].get(str(subj["issue"]))
        if iss is not None:
            iss["status"] = "closed"
    elif t == "cycle_started":
        st["cycles"].append(data["cycle"])
    elif t == "escalation":
        st["escalations"].append({"seq": ev.get("seq"), "subject": subj, "data": data})

    st["head_hash"] = ev.get("hash", st["head_hash"])
    return st


def head_checked(events, pr: int, sha) -> bool:
    """True when the audit log already holds a check_run for PR `pr` at head `sha`."""
    return any(ev.get("type") == "check_run" and str((ev.get("subject") or {}).get("pr")) == str(pr)
               and (ev.get("data") or {}).get("sha") == sha for ev in events)


def replay(events) -> dict:
    st = empty_state()
    for ev in events:
        apply_event(st, ev)
    return st


def load_state(root) -> dict:
    return replay(audit.load_events(root))
