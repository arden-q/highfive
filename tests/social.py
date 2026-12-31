"""Run after npm run preview. Uses only in-memory posts and a fake local model."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os

with sync_playwright() as p:
    browser = p.chromium.launch(**({"executable_path": os.environ["CHROME"]} if "CHROME" in os.environ else {}))
    page = browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(3500)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: d.accept())
    def btn(name):
        page.get_by_role("button",name=name,exact=True).first.click()
    def nav(name):
        page.get_by_role("navigation").get_by_text(name,exact=True).click()
    page.goto(Path("preview/index.html").resolve().as_uri()+"#/journal")
    btn("Write a thought")
    page.get_by_label("Journal entry").fill("Secret notebook text")
    btn("Done")
    nav("Feed")
    page.locator(".f-win").first.wait_for()
    for width in [320,375,393,430]:
        page.set_viewport_size({"width":width,"height":850})
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
        assert page.locator('nav').evaluate('n=>[...n.children].every(c=>c.scrollWidth<=c.offsetWidth && c.offsetWidth>=44)')
    assert "Secret notebook text" not in page.locator('body').inner_text()
    btn("Highfive 3")
    btn("Highfived 4")
    btn("Comment 1")
    page.get_by_label("Comment",exact=True).fill("Great work")
    btn("Send comment")
    page.get_by_text("Great work",exact=False).first.wait_for()
    btn("Delete comment")
    btn("Wins")
    assert page.locator(".social article").count()==2
    page.locator(".f-people button").first.click()
    assert page.locator(".social article").count()==1
    page.locator(".f-compose").click()
    assert not page.get_by_label("Post text").input_value()
    page.get_by_label("Post text").fill("I finished my first practice run.")
    btn("Post")
    btn("My posts")
    page.get_by_text("I finished my first practice run.",exact=True).wait_for()
    btn("Refresh feed")
    page.locator(".f-menu summary").first.click()
    btn("Delete post")
    page.get_by_text("No recent posts").wait_for()
    btn("Following")
    page.locator(".f-menu summary").first.click()
    btn("Block")
    assert page.locator(".social article").count()==3
    btn("Refresh feed")
    page.locator(".social article").first.wait_for()
    assert page.locator(".social article").count()==3
    nav("Goals")
    btn("Achievements")
    btn("Next plant")
    assert page.locator(".g-label strong").inner_text()=="Build my portfolio"
    btn("My goals")
    page.get_by_text("Plan with AI",exact=True).click()
    page.get_by_label("Goal idea").fill("Learn guitar")
    btn("Suggest with AI")
    page.get_by_text("AI unavailable.",exact=False).first.wait_for()
    page.get_by_text("Learn the chords",exact=False).first.wait_for()
    btn("Dismiss")
    page.evaluate("""window.LanguageModel={availability:async()=>'available',create:async()=>({destroy(){},prompt:async()=>JSON.stringify({milestones:['Play a song'],actions:['Practice a chord']})})}""")
    btn("Suggest with AI")
    page.get_by_text("AI draft · Review before using").wait_for()
    btn("Use this plan")
    btn("Continue")
    btn("Continue")
    page.get_by_text("Play a song",exact=False).first.wait_for()
    assert not errors,errors
    print("Social feed, navigation, journal separation, garden, starter and simulated on-device AI passed")
