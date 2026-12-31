from playwright.sync_api import sync_playwright
from pathlib import Path
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv("CHROME","/tmp/chromium"),args=["--no-sandbox"])
 page=b.new_page(viewport={"width":393,"height":852})
 page.set_default_timeout(3000)
 errors=[]
 page.on("pageerror",lambda e:errors.append(str(e)))
 def click(t):page.get_by_text(t,exact=True).first.click()
 def btn(t):page.get_by_role("button",name=t,exact=True).first.click()
 def nav(t):page.get_by_role("link",name=t,exact=True).first.click()
 page.goto(Path('preview/index.html').resolve().as_uri()+"#/goals")
 try:
  page.locator(".j-tabs").wait_for()
  assert page.locator(".j-tabs button").all_inner_texts()==["My goals","Discover","Achievements"]
  nav("Compete")
  page.wait_for_url("**#/challenges")
  nav("Goals")
  click("Discover")
  for w in [320,375,393,430]:
   page.set_viewport_size({"width":w,"height":852})
   assert len(set(page.locator(".j-tabs button").evaluate_all("buttons=>buttons.map(b=>b.offsetTop)")))==1
   assert page.evaluate("document.body.scrollWidth<=innerWidth")
  page.screenshot(path="../discover21.png")
  click("Score 1500 on the SAT")
  btn("Suggest with AI")
  page.get_by_text("AI unavailable.",exact=False).first.wait_for()
  btn("Dismiss")
  btn("Continue")
  page.get_by_placeholder("Where am I today?").fill("1400")
  for i in range(3):btn("Continue")
  page.get_by_placeholder("A day trip with friends").fill("Dinner with friends")
  page.get_by_placeholder("Reveal this when I finish…").fill("Secret future letter")
  page.get_by_role("checkbox").check()
  assert page.get_by_label("Action 1",exact=True).input_value()=="Complete 20 SAT math questions"
  btn("Create goal")
  page.get_by_text("Message waiting at the finish").wait_for()
  assert "Secret future letter" not in page.locator("body").inner_text()
  page.screenshot(path="../mygoals21.png")
  nav("Today")
  click("Complete 20 SAT math questions")
  btn("Close")
  nav("Goals")
  card=page.locator(".journey").filter(has_text="Score 1500")
  card.get_by_text("More",exact=True).click()
  btn("Adjust my plan")
  page.get_by_label("Smaller next action").fill("Review 2 answers")
  btn("Save plan")
  card.get_by_text("Add to Today").click()
  card.get_by_text("In Today").wait_for()
  card.get_by_text("More",exact=True).click()
  btn("Finish goal")
  btn("Confirm achievement")
  page.get_by_text("Secret future letter").wait_for()
  btn("I celebrated")
  page.get_by_text("Celebrated · Dinner with friends").wait_for()
  btn("Share")
  preview=page.locator(".j-sheet .j-letter").inner_text()
  with page.expect_download() as event:btn("Export achievement card")
  assert event.value.suggested_filename=="highfive-achievement.png"
  assert "Secret" not in preview and "1400" not in preview and "Dinner" not in preview
  page.on("dialog",lambda d:d.accept())
  btn("Post text to Feed")
  page.get_by_text("Posted to Feed",exact=True).wait_for()
  btn("Close")
  page.get_by_text("1 bloom · 2 growing").wait_for()
  nav("Feed")
  page.get_by_text("Personal win",exact=True).wait_for()
  assert not any(x in page.locator(".social").inner_text() for x in ["Secret future letter","1400","Dinner with friends"])
  nav("Today")
  page.get_by_text("Review 2 answers",exact=True).first.wait_for()
  assert not errors,errors
  print("Goal discovery, creation, action scheduling, adjustment, completion, reward and sharing privacy passed")
 except Exception:
  print(errors,page.locator("body").inner_text()[:850]);raise
