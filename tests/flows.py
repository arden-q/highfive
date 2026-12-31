"""Build mobile bundle using https://placeholder.invalid and a dummy publishable key before running."""
import os,json,time
from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlparse
from base64 import urlsafe_b64encode
user={'id':'00000000-0000-4000-8000-000000000001','email':'tester@example.invalid','app_metadata':{},'user_metadata':{},'aud':'authenticated','role':'authenticated'}
state={'owner':user['id'],'plan':None,'revision':0,'notes':[]}
def encode(obj):return urlsafe_b64encode(json.dumps(obj).encode()).decode().rstrip('=')
expiry=int(time.time())+3600
session={'user':user,'expires_at':expiry,'access_token':encode({'alg':'HS256','typ':'JWT'})+'.'+encode({'sub':user['id'],'exp':expiry,'iat':expiry-3600})+'.ZmFrZQ','refresh_token':'fixture','token_type':'bearer'}
fixtures={'hf_contests':[],'hf_entries':[],'hf_evidence':[],'hf_choices':[],'profiles':[],'follows':[],'goal_checkins':[],'hf_pledges':[],'hf_ballots':[],'hf_rounds':[]}
fixtures.update(blocked_users=[],post_comments=[],post_highfives=[],feed_posts=[],goal_proofs=[])
def intercept(r):
 req=r.request
 path=urlparse(req.url).path
 body={}
 headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':req.headers.get('access-control-request-headers','*')}
 if req.method=='OPTIONS':r.fulfill(status=204,headers=headers);return
 if path=='/auth/v1/user':body=user
 elif path.endswith('/hf_read_daily'):body=state
 elif path.endswith('/goals'):body=[dict(id='g',title='Learn piano',goal_type='personal',weekly_commitment=2,user_id=user['id'],challenge_id='test-group')]
 elif path.split('/')[-1] in fixtures:
  table=path.split('/')[-1]
  body=fixtures[table]
  if req.method=='POST':
   data=req.post_data_json
   if table in ['feed_posts','post_comments','post_highfives']:
    assert data['user_id']==user['id']
    assert 'notes' not in data and 'keepsakes' not in data
    row=dict(id='social1',created_at='2026-12-30T00:00:00Z',**data)
    body.append(row)
    body=row
   elif table=='hf_contests':
    body.append(dict(id='round1',**data))
    body={'id':'round1'}
   elif table=='hf_entries':body.append(dict(member=user['id'],withdrawn=False,**data))
   elif table=='hf_evidence':body.extend(dict(member=user['id'],**x) for x in data)
   elif table=='hf_choices':body.append(dict(voter=user['id'],**data))
 elif path.endswith('/goal_milestones'):body=[dict(goal_id='g',title='Scales',status='completed')]
 elif path.endswith('/hf_save_daily'):
  data=req.post_data_json
  assert data['expected_owner']==user['id'] and data['expected_revision']==state['revision']
  state['revision']+=1
  state['plan']=data['plan_data']
  assert 'notes' not in state['plan']
  notes={n['id']:n for n in state['notes']+data['changed_entries']}
  state['notes']=[n for i,n in notes.items() if i not in data['removed_entries']]
  body=state['revision']
 else:raise AssertionError(path)
 r.fulfill(json=body,headers=headers)
with sync_playwright() as p:
 b=p.chromium.launch(**({'executable_path':os.environ['CHROME']} if 'CHROME' in os.environ else {}))
 page=b.new_page(viewport={'width':393,'height':852})
 errors=[]
 page.set_default_timeout(3500)
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('dialog',lambda d:d.accept())
 page.route('https://placeholder.invalid/**',intercept)
 page.add_init_script('localStorage.setItem("sb-placeholder-auth-token",'+json.dumps(json.dumps(session))+')')
 def btn(t):page.get_by_role('button',name=t,exact=True).first.click()
 def goto(t):page.get_by_role('link',name=t,exact=True).first.click()
 def txt(t):page.get_by_text(t,exact=True).first.click()
 def saved():page.get_by_text('Saving…',exact=True).first.wait_for(state='hidden')
 base=os.environ.get('NEXT_TEST_ORIGIN')
 if base:
  page.context.add_cookies([dict(name="sb-placeholder-auth-token",value="base64-"+encode(session),url=base)])
 page.goto(base+"/today" if base else Path('dist/index.html').resolve().as_uri())
 try:
  btn('Water')
  saved()
  btn('Customize Today')
  btn('Move Daily habits up')
  page.get_by_label('Daily focus target').select_option('90')
  btn('Save layout')
  saved()
  page.reload()
  assert page.get_by_role('button',name='Water',exact=True).get_attribute('aria-pressed')=='true'
  assert state['plan']['dashboard']['focusTarget']==90
  assert state['plan']['dashboard']['order'][3]=='habits'
  btn('Add task')
  page.get_by_placeholder('What needs doing?').fill('Play scales')
  txt('Goal, deadline & repeat')
  page.locator('dialog select').nth(2).select_option(label='Learn piano')
  btn('Save task')
  saved()
  btn('Complete Play scales')
  saved()
  btn('Review day')
  assert '1/1 milestones' in page.locator('dialog[open]').inner_text()
  btn('Reflect privately')
  page.locator('textarea').press_sequentially('Private thought',delay=10)
  page.get_by_text('Private · Saved').wait_for()
  btn('Done')
  goto('Journal')
  txt('Private thought')
  page.locator('textarea').fill('Second draft')
  page.get_by_text('Private · Saved').wait_for()
  btn('Done')
  page.reload()
  txt('Second draft')
  btn('Delete entry')
  saved()
  assert not state['notes']
  goto('Today')
  btn('Plan')
  btn('Event')
  page.get_by_placeholder('Event name').fill('Meet tutor')
  btn('Save event')
  saved()
  txt('Meet tutor')
  btn('Delete event')
  saved()
  assert not errors,errors
  assert state['plan']['items'][0]['done']
  assert state['plan']['items'][0]['goal']=='g'
  goto('Compete')
  btn('Set dates & create goals →')
  btn('＋ Add goal')
  page.get_by_label('Goal 1',exact=True).fill('Read')
  page.get_by_label('Goal 2',exact=True).fill('Write')
  btn('Review commitments →')
  btn('Lock my goals')
  page.get_by_label('Proof for goal 1',exact=True).fill('Read 10 pages')
  page.get_by_role('checkbox',name='I missed this goal').last.check()
  btn('Submit all proof')
  page.get_by_text('Your proof has been submitted.').wait_for()
  assert len(fixtures['hf_evidence'])==2 and fixtures['hf_evidence'][1]['missed']
  fixtures['hf_entries'].append(dict(member='friend',withdrawn=False,targets=['Practice piano']))
  fixtures['hf_evidence'].append(dict(member='friend',slot=1,note='played scales',missed=False))
  fixtures['hf_contests'][0]['ends']=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime(time.time()-60))
  btn('Refresh')
  btn('Met')
  page.get_by_text('Your vote · Met').wait_for()
  fixtures['hf_contests'][0]['ends']='2020-01-01T00:00:00Z'
  btn('Refresh')
  page.get_by_text('Group member · 1 of 1 goals met').wait_for()
  assert not errors,errors
  goto("Feed")
  page.locator(".f-compose").click()
  page.get_by_label("Post text").fill("Test update")
  btn("Post")
  page.get_by_text("Test update",exact=True).wait_for()
  btn("Highfive")
  btn("Comment")
  page.get_by_label("Comment",exact=True).fill("Test comment")
  btn("Send comment")
  page.get_by_text("Test comment",exact=False).first.wait_for()
  assert len(fixtures["feed_posts"])==1 and fixtures["feed_posts"][0]["goal_id"] is None
  assert len(fixtures["post_highfives"])==1 and len(fixtures["post_comments"])==1
  assert not errors,errors
  print('Authenticated flows passed with simulated Supabase',base or 'mobile')
 except Exception:
  print(errors,page.locator('body').inner_text()[:420])
  raise
