import re
import subprocess as sp
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

# Fresh emulators only. This walkthrough changes the display and grants test permissions.
out = Path("shots")
out.mkdir(exist_ok=True)


def adb(*args):
    return sp.check_output(["adb", *args], timeout=65)


def sh(cmd):
    return adb("shell", cmd).decode()


def snap(name):
    time.sleep(0.65)
    (out / (name + ".png")).write_bytes(adb("exec-out", "screencap", "-p"))


def tree():
    for _ in range(3):
        raw = sh("uiautomator dump /sdcard/view.xml >/dev/null && cat /sdcard/view.xml")
        if "<hierarchy" in raw:
            return list(ET.fromstring(raw).iter("node"))
    raise ValueError("no layout")


def tap(label, field=False):
    # The published APK and source builds use different place labels.
    aliases = {"Retailer": ("Store chain", "Retailer"), "Exact pin": ("One spot", "Exact pin")}.get(label, (label,))
    for i in range(4):
        nodes = tree()
        for n in nodes:
            a = n.attrib
            if (field and a["class"].endswith("EditText")) or (
                not field
                and any(
                    a[k].casefold().startswith(tuple(name.casefold() for name in aliases))
                    for k in ("text", "content-desc")
                )
            ):
                x, y, r, b = map(int, re.findall(r"\d+", a["bounds"]))
                print(label, a["bounds"], flush=True)
                if b <= y or r <= x:
                    continue
                if label == "Walmart" and b > h - int(125 * density / 160):
                    continue
                if label == "Save reminder" and y >= h - 90 and density == 240:
                    snap("05-covered")
                    sh("input keyevent KEYCODE_TAB")
                    for _ in range(22):
                        focus = next(
                            (m for m in tree() if m.get("focused") == "true"), None
                        )
                        if focus is not None and "Save reminder" in (
                            focus.get("content-desc") + focus.get("text")
                        ):
                            sh("input keyevent KEYCODE_ENTER")
                            return
                        sh("input keyevent KEYCODE_TAB")
                    raise ValueError("focus")
                if b > h - (90 if density == 240 else 65) and label not in (
                    "Add reminder",
                    "Save reminder",
                    "Navy",
                ):
                    continue
                if label == "Save reminder" and not (out / "05-save.png").exists():
                    snap("05-save")
                ty = min((y + b) // 2, h - (100 if density == 240 else 60))
                sh(f"input tap {(x + r) // 2} {ty}")
                time.sleep(0.55)
                return a["content-desc"] or a["text"]
        if label in ("Active", "Completed", "Enable nearby alerts", "Close", "Cancel"):
            sh(f"input swipe {w // 2} {int(h * 0.3)} {w // 2} {int(h * 0.8)} 400")
            continue
        if i == 0:
            print([n.get("text") or n.get("content-desc") for n in nodes], flush=True)
        swipe()
    raise ValueError(label)


def swipe():
    sh(f"input swipe {w // 2} {int(h * 0.78)} {w // 2} {int(h * 0.25)} 400")
    time.sleep(0.5)


def press_node(node):
    x, y, r, b = map(int, re.findall(r"\d+", node.get("bounds")))
    assert r > x and b > y, "Control not visible"
    sh(f"input tap {(x + r) // 2} {(y + b) // 2}")
    time.sleep(0.7)


def wait_node(predicate, error, scroll=False):
    for _ in range(5):
        for node in tree():
            if predicate(node):
                return node
        if scroll:
            swipe()
        else:
            time.sleep(0.5)
    raise AssertionError(error)


def label(node):
    return node.get("text") or node.get("content-desc", "")


def is_active_tab(node):
    # Android may expose the accessible value together with the tab label.
    return any(re.fullmatch(r"Active(?:,\s*\d+ reminders?|\s*·\s*\d+)?", node.get(key, ""))
               for key in ("text", "content-desc"))


def is_store_result(text):
    return text.startswith(("Watching ", "No matching places", "Location unavailable",
                            "Store search unavailable")) or bool(re.fullmatch(
        r"Tap Refresh(?: in \d+ seconds?)? to search for stores\.", text
    ))


def check_test_alert():
    # Do this before the location flow or any adb permission grants.
    tap("Send test alert")
    allow = wait_node(
        lambda n: n.get("resource-id", "").endswith("/permission_allow_button"),
        "Expected a fresh notification permission prompt",
    )
    snap("07-notification-permission")
    press_node(allow)
    wait_node(
        lambda n: n.get("text", "").startswith("Check your notifications"),
        "Test notification request did not finish", scroll=True,
    )
    snap("07-sent")
    tap("Close")
    wait_node(is_active_tab, "Detail was still open")
    sh("input keyevent KEYCODE_HOME")
    time.sleep(1)
    sh("cmd statusbar expand-notifications")
    time.sleep(1)
    for _ in range(3):
        match = next((n for n in tree() if n.get("package") == "com.android.systemui"
                      and n.get("text", "").startswith("PinMinder test alert")), None)
        if match is not None:
            break
        swipe()
    assert match is not None, "Android did not show the test alert in the notification shade"
    snap("07-notification")
    press_node(match)
    wait_node(lambda n: label(n) == "Close", "Tap did not reopen reminder details")
    titles = [label(n) for n in tree()]
    assert "Navy fleece pullover" in titles and any("Walmart" in title for title in titles), "Wrong reminder opened"
    snap("07-opened")
    print("Android displayed the test notification and tapping it reopened the saved item", flush=True)


def check_exact_pin():
    # Leave only the exact pin active. This flow must register a place even if
    # the store search above took the unavailable-location recovery path.
    tap("Cancel")
    tap("Navy")
    tap("Mark complete")
    tap("Add reminder")
    tap("", True)
    sh("input text Return%slibrary%sbook")
    time.sleep(0.5)
    if "mInputShown=true" in sh("dumpsys input_method"):
        sh("input keyevent 4")
    time.sleep(0.6)
    if tap("Exact pin") == "One spot":
        tap("Enter a spot manually")
    coordinate = wait_node(
        lambda n: n.get("class", "").endswith("EditText")
        and (n.get("content-desc") == "Latitude, longitude"
             or n.get("text", "").startswith("12.9716")),
        "Could not find the coordinates field", scroll=True,
    )
    press_node(coordinate)
    sh("input text 12.9716,77.5946")
    time.sleep(0.5)
    if "mInputShown=true" in sh("dumpsys input_method"):
        sh("input keyevent 4")
    time.sleep(0.6)
    snap("15-pin-entry")
    tap("Save reminder")
    wait_node(lambda n: n.get("content-desc", "").startswith("Return library book"),
              "Pin was not saved")
    tap("Enable nearby alerts")
    wait_node(lambda n: n.get("text") == "Watching 1 place.",
              "Exact pin registration did not finish")
    snap("16-pin-ready")
    print("PinMinder requested one exact-pin region from the OS", flush=True)
    tap("Turn off alerts")
    wait_node(lambda n: n.get("text", "").startswith("Nearby alerts are off"),
              "Pin monitoring did not switch off")


pkg = "io.github.amar402.pinminder"
upgrade = sys.argv[1] == "upgrade"
size = "412x892" if upgrade else sys.argv[1]
density = 240 if size.startswith("1280") else 320
w, h = [int(int(v) * density / 160) for v in size.split("x")]
try:
    sh(
        f"wm size {w}x{h}; wm density {density}; settings put system screen_off_timeout 600000; input keyevent 82"
    )
    print(sh("wm size; wm density"))
    assert b"Success" in adb("install", "old.apk" if upgrade else "app.apk")
    sh("logcat -c")
    print(sh("am start -W -n " + pkg + "/.MainActivity"), flush=True)
    time.sleep(3)
    snap("01-empty")
    tap("Add reminder")
    snap("02-new")
    tap("Store type")
    snap("03-category")
    tap("Exact pin")
    snap("04-pin")
    tap("Retailer")
    sh(f"input swipe {w // 2} {int(h * 0.3)} {w // 2} {int(h * 0.8)} 400")
    time.sleep(0.6)
    tap("", True)
    sh("input text Navy%sfleece%spullover")
    time.sleep(0.5)
    if "mInputShown=true" in sh("dumpsys input_method"):
        sh("input keyevent 4")
    time.sleep(0.55)
    if w == 640:
        sh("input swipe 320 838 320 542 650")
        time.sleep(0.7)
    tap("Walmart")
    assert any(
        n.get("text") == "Walmart" and n.get("class").endswith("EditText")
        for n in tree()
    ), "Retailer not selected"
    snap("05-entry")
    tap("Save reminder")
    snap("06-home")
    if upgrade:
        sh("am force-stop " + pkg)
        assert b"Success" in adb("install", "-r", "app.apk")
        print(sh("am start -W -n " + pkg + "/.MainActivity"))
        time.sleep(3)
        snap("06-updated")
    assert any(
        "Mark complete" not in n.get("text") and "Navy fleece" in n.get("content-desc")
        for n in tree()
    ), "Reminder not saved"
    tap("Navy")
    snap("07-detail")
    assert any(
        "Walmart" in (n.get("content-desc", "") + n.get("text", "")) for n in tree()
    )
    if upgrade:
        print("Saved reminder and retailer survived update")
        sys.exit(0)
    check_test_alert()
    tap("Mark complete")
    tap("Completed")
    snap("08-completed")
    tap("Navy")
    tap("Reopen")
    tap("Active")
    tap("Enable nearby alerts")
    if any("Allow nearby reminders?" in (n.get("text", "") + n.get("content-desc", "")) for n in tree()):
        snap("09-disclosure")
        tap("Continue")
    time.sleep(2)
    snap("09-permission")
    for i in range(3):
        if "permissioncontroller" not in sh("dumpsys window | grep mCurrentFocus"):
            break
        for n in tree():
            if n.get("resource-id", "").endswith(
                ("/permission_allow_button", "/permission_allow_foreground_only_button")
            ):
                x, y, r, b = map(int, re.findall(r"\d+", n.get("bounds")))
                sh(f"input tap {(x + r) // 2} {(y + b) // 2}")
                time.sleep(1.5)
                break
        else:
            break
        snap("10-location" + str(i))
    sh("am force-stop " + pkg)
    for perm in [
        "ACCESS_COARSE_LOCATION",
        "ACCESS_FINE_LOCATION",
        "ACCESS_BACKGROUND_LOCATION",
    ]:
        sh("pm grant " + pkg + " android.permission." + perm)
    adb("emu", "geo", "fix", "77.5946", "12.9716")
    sh("am start -W -n " + pkg + "/.MainActivity")
    time.sleep(2)
    if any(
        "Enable nearby alerts" in (n.get("content-desc", "") + n.get("text", ""))
        for n in tree()
    ):
        tap("Enable nearby alerts")
    start = time.monotonic()
    snap("11-updating")
    # Continue sending a simulated position while native location is active.
    while True:
        adb("emu", "geo", "fix", "77.5946", "12.9716")
        time.sleep(1)
        labels = [n.get("text", "") or n.get("content-desc", "") for n in tree()]
        elapsed = time.monotonic() - start
        print(round(elapsed, 1), labels, flush=True)
        if not any("Turn off alerts" in t for t in labels):
            assert elapsed < 10, "Alerts were not enabled"
            continue
        if not any("Updating alerts" in t for t in labels):
            break
        assert elapsed < 20, "Refresh still pending after 20 seconds"
    snap("12-result")
    print(f"Refresh finished by {elapsed:.1f} seconds", labels, flush=True)
    assert any(is_store_result(text) for text in labels), "Unexpected alert status"
    if any("Turn off alerts" in n.get("content-desc", "") for n in tree()):
        tap("Turn off alerts")
        snap("12-off")
        assert any(
            n.get("text", "").startswith("Nearby alerts are off") for n in tree()
        ), "Stale status after turning alerts off"
    tap("Navy")
    tap("Delete reminder")
    snap("13-delete")
    tap("Cancel")
    tap("Close")
    tap("Add reminder")
    tap("Save reminder")
    snap("14-validation")
    assert any(
        "title of 1" in (n.get("text", "") + n.get("content-desc", "")) for n in tree()
    )
    check_exact_pin()
except Exception:
    snap("failure")
    raise
finally:
    (out / "logs.txt").write_text(
        sh("logcat -d -s ReactNativeJS AndroidRuntime ActivityTaskManager | tail -120")
    )
