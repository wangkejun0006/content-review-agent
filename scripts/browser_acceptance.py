"""Fresh browser task -> rework -> approval -> fictional registration -> feedback."""

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import uuid
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import urlsplit

from local_runtime import ROOT, configure
from playwright.sync_api import expect, sync_playwright

CASE_PATH = ROOT / "demo/notebook-review.json"


def api_response(page, method, path):
    return page.expect_response(
        lambda r: r.request.method == method and urlsplit(r.url).path == path
    )


def read_run_page(page, base, run_id, headers):
    """Reload the UI and obtain an independent API snapshot for the same run."""
    path = f"/v1/growth-runs/{run_id}"
    page.reload()
    snapshot = {}
    for name in ["", "candidates", "compliance-reports", "score-reports", "reviews"]:
        response = page.request.get(base + path + (f"/{name}" if name else ""), headers=headers)
        assert response.ok, (name, response.status)
        snapshot[name or "run"] = response.json()
    return snapshot


def candidate_snapshot(page, data, route):
    candidate = next(c for c in data["candidates"] if c["route_key"] == route)
    version_id = candidate["content_version_id"]
    check = next(r for r in data["compliance-reports"] if r["content_version_id"] == version_id)
    score = next((r for r in data["score-reports"] if r["content_version_id"] == version_id), None)
    assert score or check["has_blockers"] or not check["semantic_pass"]
    select = page.get_by_role("button", name=f"选择候选 {route}", exact=True)
    card = page.locator("section").filter(has=select)
    body = candidate["payload"]["body"]
    expect(card.get_by_text(body, exact=True)).to_be_visible()
    version_label = f"Content Version {candidate['current_version']}"
    expect(card.get_by_text(version_label, exact=True)).to_be_visible()
    return {
        "candidate_id": candidate["id"],
        "route_key": route,
        "title": candidate["payload"]["recommended_title"],
        "version_id": version_id,
        "version": candidate["current_version"],
        "body": body,
        "compliance": check,
        "score_report_id": score["id"] if score else None,
        "total_score": score["total_score"] if score else None,
        "score_passed": score["passed"] if score else None,
    }


def select_candidate(page, route):
    select = page.get_by_role("button", name=f"选择候选 {route}", exact=True)
    select.click(position={"x": 10, "y": 10})
    card = page.locator("section").filter(has=select)
    expect(card.get_by_text("已选择", exact=True)).to_be_visible()
    return card


def submit_review(page, run_id, button, decision, selected):
    with api_response(page, "POST", f"/v1/growth-runs/{run_id}/reviews") as response:
        page.get_by_role("button", name=button, exact=True).click()
    assert response.value.status == 202
    review = response.value.json()
    assert review["run_id"] == run_id and review["decision"] == decision
    assert review["selected_candidate_id"] == selected["candidate_id"]
    assert review["content_version_id"] == selected["version_id"]
    return review


def run(args, report):
    configure(args.instance, args.port, args.db_port)
    base = "http://127.0.0.1:" + str(args.port)
    marker = "fictional-browser-" + uuid.uuid4().hex[:10]
    case = json.loads(CASE_PATH.read_text(encoding="utf-8"))
    errors, http_errors, blocked = [], [], []
    report.update(
        case=CASE_PATH.relative_to(ROOT).as_posix(),
        case_sha256=hashlib.sha256(CASE_PATH.read_bytes()).hexdigest(),
        script_sha256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        instance=args.instance,
        marker=marker,
        page_errors=errors,
        http_errors=http_errors,
        blocked_external_requests=blocked,
        screenshots={},
    )

    def screenshot(page, name, region=None):
        path = str(args.output / name)
        if region is None:
            image = page.screenshot(path=path, full_page=True)
        else:
            image = region.screenshot(path=path)
        report["screenshots"][name] = hashlib.sha256(image).hexdigest()

    def worker(label):
        result = subprocess.run(
            [
                sys.executable,
                "scripts/local_runtime.py",
                "worker",
                "--instance",
                args.instance,
                "--port",
                str(args.port),
                "--db-port",
                str(args.db_port),
                "--once",
            ],
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=90,
        )
        text = result.stdout + result.stderr
        for key in ["SMART_GROWTH_DATABASE_URL", "SMART_GROWTH_JWT_SECRET"]:
            if os.environ.get(key):
                text = text.replace(os.environ[key], "[REDACTED]")
        (args.output / (label + "-worker.log")).write_text(text)
        if result.returncode:
            raise RuntimeError("worker_failed:" + label)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()

        def page_for(role):
            context = browser.new_context(viewport={"width": 1440, "height": 1000})
            page = context.new_page()

            def network(route):
                if urlsplit(route.request.url).hostname not in {"localhost", "127.0.0.1"}:
                    blocked.append(urlsplit(route.request.url).hostname)
                    route.abort()
                else:
                    route.continue_()

            page.route("**/*", network)
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on(
                "response",
                lambda response: (
                    http_errors.append(
                        {"status": response.status, "path": urlsplit(response.url).path}
                    )
                    if response.status >= 400
                    else None
                ),
            )
            page.goto(base + "/login")
            page.get_by_role("button", name="以" + role + "进入演示", exact=True).click()
            page.wait_for_url(base + "/")
            return page

        editor = page_for("编辑")
        editor.goto(base + "/briefs")
        editor.get_by_role("button", name="新建 Brief", exact=True).click()
        editor.get_by_role("combobox", name=re.compile("选择产品")).select_option(
            label=case["product"]
        )
        for label, value in case["brief"].items():
            editor.get_by_label(label, exact=True).fill(value)
        editor.get_by_label(re.compile("支持方案策略")).select_option(
            case["marketing_support_policy"]
        )
        with api_response(editor, "POST", "/v1/briefs") as saved:
            editor.get_by_role("button", name="保存 Brief", exact=True).click()
        assert saved.value.ok
        report["brief_id"] = saved.value.json()["id"]
        with editor.expect_response(
            lambda r: r.request.method == "POST" and urlsplit(r.url).path == "/v1/growth-runs"
        ) as response:
            editor.get_by_role("button", name="立即启动任务", exact=True).click()
        assert response.value.status == 202
        created_run = response.value.json()
        assert created_run["brief_id"] == report["brief_id"]
        run_id = created_run["id"]
        report["run_id"] = run_id
        editor.wait_for_url(base + "/runs/" + run_id)
        worker("generation")
        editor.reload()
        expect(editor.get_by_text("等待 Reviewer 操作", exact=True)).to_be_visible(timeout=20000)
        expect(editor.get_by_role("button", name="批准选中稿", exact=True)).to_have_count(0)
        reviewer = page_for("审核员")
        reviewer.goto(base + "/runs/" + run_id)
        expect(reviewer.get_by_role("button", name="要求修改", exact=True)).to_be_visible(
            timeout=20000
        )
        demo_session = reviewer.request.post(
            base + "/v1/auth/demo-session", data={"role": "reviewer"}
        )
        assert demo_session.ok
        reviewer_headers = {"Authorization": "Bearer " + demo_session.json()["access_token"]}
        initial = read_run_page(reviewer, base, run_id, reviewer_headers)
        assert initial["run"]["status"] == "waiting_human"
        report["web_assets"] = reviewer.locator("script[type=module][src]").evaluate_all(
            "(scripts) => scripts.map(script => new URL(script.src).pathname)"
        )
        routes = [c["route_key"] for c in initial["candidates"]]
        assert len(set(routes)) == len(routes) == 3
        expect(reviewer.get_by_role("button", name=re.compile("^选择候选 "))).to_have_count(3)
        report["candidates"] = {r: candidate_snapshot(reviewer, initial, r) for r in routes}
        assert len({c["body"] for c in report["candidates"].values()}) == 3
        reject_route = case["blocked_route_key"]
        bad = report["candidates"][reject_route]
        assert bad["compliance"]["has_blockers"]
        blocked_card = select_candidate(reviewer, reject_route)
        expect(blocked_card.get_by_text("存在阻断项", exact=True)).to_be_visible()
        cause = next(
            f for f in bad["compliance"]["findings"]
            if f["severity"] == "blocker" and case["blocked_claim"] in f["evidence_excerpt"]
        )
        expect(blocked_card.get_by_text(cause["message"], exact=False)).to_be_visible()
        approval = reviewer.get_by_role("button", name="批准选中稿", exact=True)
        expect(approval).to_be_disabled()
        panel = reviewer.get_by_role("region", name="人工审核决策", exact=True)
        expect(panel.get_by_text("当前版本未通过合规检查，无法直接批准。")).to_be_visible()
        rejection = reviewer.request.post(
            f"{base}/v1/growth-runs/{run_id}/reviews",
            headers={
                **reviewer_headers,
                "Idempotency-Key": marker + "-blocked",
            },
            data={
                "decision": "approved",
                "selected_candidate_id": bad["candidate_id"],
                "selected_content_version_id": bad["version_id"],
            },
        )
        assert rejection.status == 422
        assert rejection.json()["detail"] == "a blocked candidate cannot be approved"
        report["blocked_approval"] = {
            "version_id": bad["version_id"], "finding": cause, "api_status": rejection.status,
        }
        screenshot(reviewer, "blocked-candidate.png", blocked_card)

        route = case["rework_route_key"]
        before = report["candidates"][route]
        assert route != reject_route and not before["compliance"]["has_blockers"]
        select_candidate(reviewer, route)
        expect(approval).to_be_enabled()
        reviewer.get_by_role("button", name="要求修改", exact=True).click()
        field = reviewer.get_by_label("定向修改要求", exact=True)
        expect(field).to_have_value("")
        reviewer.get_by_role("button", name="填入离线示例", exact=True).click()
        instruction = field.input_value()
        assert instruction.strip()
        screenshot(reviewer, "before-rework.png", panel)
        request = submit_review(reviewer, run_id, "提交修改要求", "request_changes", before)
        assert request["payload"]["change_request"] == instruction
        worker("revision")
        rechecked = read_run_page(reviewer, base, run_id, reviewer_headers)
        assert rechecked["run"]["status"] == "waiting_human"
        after = candidate_snapshot(reviewer, rechecked, route)
        assert after["candidate_id"] == before["candidate_id"]
        assert after["version_id"] != before["version_id"] and after["version"] > before["version"]
        assert after["body"] != before["body"]
        for addition in ["【虚构演示】", "资料不足时暂停无依据结论", "请求补充证据"]:
            assert addition not in before["body"] and addition in after["body"]
        assert after["compliance"]["semantic_pass"] and not after["compliance"]["has_blockers"]
        revision = next(e for e in rechecked["reviews"] if e["id"] == request["id"])
        assert revision["outcome"] == "rechecked" and revision["change_request"] == instruction
        for key, observed in [("source_version", before), ("result_version", after)]:
            assert revision[key]["id"] == observed["version_id"]
            assert revision[key]["body"] == observed["body"]
        history = reviewer.get_by_role("region", name="审核记录", exact=True)
        comparison = history.get_by_role("article", name="要求修改", exact=True)
        expect(comparison.get_by_text(instruction, exact=True)).to_be_visible()
        expect(comparison.get_by_text("已完成复审", exact=True)).to_be_visible()
        for label, observed in [("返工前正文", before), ("返工后正文", after)]:
            column = comparison.get_by_role("region", name=label, exact=True)
            expect(column.get_by_text(f"V{observed['version']}", exact=True)).to_be_visible()
            expect(column.locator("p")).to_have_text(observed["body"])
            expect(column.locator("p")).to_be_visible()
        expect(comparison.locator("ins")).to_contain_text("请求补充证据")
        report["rework"] = {"instruction_from_page": instruction, "history": revision}
        screenshot(reviewer, "after-rework.png", history)
        select_candidate(reviewer, route)
        reason = case["selection_reason"]
        reviewer.get_by_label("选稿理由", exact=True).fill(reason)
        accepted = submit_review(reviewer, run_id, "批准选中稿", "approved", after)
        worker("approval")
        final = read_run_page(reviewer, base, run_id, reviewer_headers)
        assert final["run"]["status"] == "ready_for_manual_publish"
        assert final["run"]["selected_candidate_id"] == after["candidate_id"]
        approved = next(e for e in final["reviews"] if e["id"] == accepted["id"])
        assert approved["selection_reason"] == reason and approved["outcome"] == "approved"
        assert approved["result_version"]["id"] == after["version_id"]
        assert approved["result_version"]["body"] == after["body"]
        expect(reviewer.get_by_text("内容已完成审核", exact=True)).to_be_visible(timeout=20000)
        record = history.get_by_role("article", name="批准选中稿", exact=True)
        expect(record.get_by_text(reason, exact=True)).to_be_visible()
        expect(record.get_by_text("已批准", exact=True)).to_be_visible()
        version_label = f"V{after['version']} · {after['title']}"
        expect(record.get_by_text(version_label, exact=True)).to_be_visible()
        report["approval"] = approved
        screenshot(reviewer, "approved-history.png", history)
        editor.goto(base + "/publications")
        editor.get_by_role("button", name="登记 Publication", exact=True).click()
        editor.get_by_role("combobox", name=re.compile("已审核内容")).select_option(
            value=after["version_id"]
        )
        editor.get_by_label("小红书笔记 ID", exact=True).fill(marker)
        editor.get_by_label("笔记 URL", exact=True).fill(
            "https://example.com/fictional-publication"
        )
        with editor.expect_response(
            lambda r: r.request.method == "POST" and urlsplit(r.url).path == "/v1/publications"
        ) as response:
            editor.get_by_role("button", name="确认登记", exact=True).click()
        assert response.value.status == 201
        publication = response.value.json()
        assert publication["content_version_id"] == after["version_id"]
        report["publication_id"] = publication["id"]
        card = editor.locator(".glass-panel").filter(
            has=editor.get_by_text("笔记 " + marker, exact=True)
        )
        card.get_by_role("button", name="录入指标", exact=True).click()
        for label, value in [("阅读", "60"), ("点赞", "4"), ("收藏", "3"), ("评论", "1")]:
            editor.get_by_label(label, exact=True).fill(value)
        with editor.expect_response(
            lambda r: r.request.method == "POST" and r.url.endswith("/metric-snapshots")
        ) as response:
            editor.get_by_role("button", name="保存指标快照", exact=True).click()
        assert response.value.status == 201
        editor.goto(base + "/feedback")
        editor.get_by_role("button", name="Feedback 分析", exact=True).click()
        editor.locator("label").filter(has_text=marker).get_by_role("checkbox").check()
        with editor.expect_response(
            lambda r: r.request.method == "POST" and urlsplit(r.url).path == "/v1/feedback-runs"
        ) as response:
            editor.get_by_role("button", name="开始分析", exact=True).click()
        assert response.value.status == 202
        feedback_id = response.value.json()["id"]
        worker("feedback")
        editor.reload()
        heading = editor.get_by_text("Feedback " + feedback_id[:8], exact=True)
        expect(heading).to_be_visible(timeout=20000)
        feedback_card = editor.locator(".glass-panel").filter(has=heading)
        expect(
            feedback_card.get_by_text(
                "策略建议先以草稿保存，Reviewer 激活后才影响后续内容策略。", exact=True
            )
        ).to_be_visible(timeout=20000)
        screenshot(editor, "feedback.png")
        editor.set_viewport_size({"width": 390, "height": 844})
        editor.goto(base + "/products")
        editor.wait_for_load_state("networkidle")
        overflow = editor.evaluate("document.documentElement.scrollWidth > innerWidth")
        screenshot(editor, "mobile-products.png")
        report.update(
            {
                "mobile_overflow": overflow,
                "feedback_id": feedback_id,
                "checks": [
                    "UI-created brief and run",
                    "editor has no review action",
                    "three candidates and their current version reports",
                    "unsupported efficiency claim, disabled approval and API rejection (422)",
                    "page-supplied fixture instruction and substantive rechecked version",
                    "persisted approval reason and actual version after reload",
                    "UI fictional registration and metrics",
                    "UI feedback",
                ],
                "pass": not errors and not http_errors and not blocked and not overflow,
            }
        )
        browser.close()
        assert report["pass"], report


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--instance", default="demo")
    parser.add_argument("--port", type=int, default=8766)
    parser.add_argument("--db-port", type=int, default=55433)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.output.exists():
        parser.error("fresh output directory required")
    args.output.mkdir(parents=True)
    report = {
        "started_at": datetime.now(UTC).isoformat(),
        "evidence_type": "automated_browser_offline_fixtures",
        "real_model_calls": 0,
        "external_publication": False,
        "pass": False,
    }
    try:
        run(args, report)
    except Exception as exc:
        report["failure_type"] = type(exc).__name__
        raise
    finally:
        (args.output / "report.json").write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )


if __name__ == "__main__":
    main()
