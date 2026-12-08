import assert from 'node:assert/strict';

async function signedIn(browser, base, username) {
  const page = await browser.newPage({ viewport: {width: 1280, height: 950} });
  await page.goto(base);
  await page.getByLabel('账号',{exact:true}).fill(username);
  await page.getByLabel('密码',{exact:true}).fill(process.env['SEED_'+username.toUpperCase()+'_PASSWORD']);
  await page.getByRole('button',{name:'登录',exact:true}).click();
  await page.getByRole('heading',{name:'工作台',exact:true}).waitFor();
  return page;
}

function press(page,name) {
  return page.getByRole('button',{name,exact:true}).click();
}

function navigation(page) {
  return page.getByRole('navigation',{name:'教学功能'});
}

function monitor(page) {
  return page.getByRole('region',{name:'监测面板',exact:true});
}

function metric(page,name) {
  return monitor(page).getByRole('region',{name,exact:true});
}

const worklistEndpoint = /\/api\/assignments\/worklist(?:\?|$)/;

function waitForWorklist(page) {
  return page.waitForResponse(response=>worklistEndpoint.test(response.url()));
}

async function readDashboard(page,open) {
  const [response] = await Promise.all([waitForWorklist(page),open()]);
  assert.equal(response.status(),200);
  const payload = await response.json();
  assert.equal(payload.code,'OK');
  return payload.data;
}

async function checkMetric(page,name,total) {
  await metric(page,name).locator('.monitor-value').filter({hasText:new RegExp('^\\s*'+total+'\\s*[份题]?\\s*$')}).waitFor();
}

async function checkQuestionMetric(page,name,total) {
  await metric(page,name).locator('.monitor-question-total')
    .filter({hasText:new RegExp('\\b'+total+'\\s*题')}).waitFor();
}

async function checkQuestionRow(page,category,title,description) {
  await metric(page,category).getByRole('listitem').filter({hasText:title}).getByText(description).waitFor();
}

function refreshDashboard(page) {
  return readDashboard(page,()=>monitor(page).getByRole('button',{name:'刷新监测',exact:true}).click());
}

function openDashboard(page) {
  return readDashboard(page,()=>navigation(page).getByRole('button',{name:'工作台',exact:true}).click());
}

async function checkDashboardRecovery(page) {
  const refresh = monitor(page).getByRole('button',{name:'刷新监测',exact:true});
  await page.route(worklistEndpoint,route=>route.fulfill({status:503,json:{code:'DEPENDENCY_UNAVAILABLE'}}));
  try {
    await refresh.click();
    await monitor(page).getByRole('alert').filter({hasText:'无法刷新待办'}).waitFor();
  } finally {
    await page.unroute(worklistEndpoint);
  }
  await page.route(worklistEndpoint,route=>route.fulfill({status:200,json:{code:'OK',data:{
    to_review:[],to_confirm:[],to_submit:[],to_review_total:0,to_confirm_total:0,to_submit_total:0,
    to_review_question_total:0,to_confirm_question_total:0,to_submit_question_total:0,
  }}}));
  try {
    await refreshDashboard(page);
    await checkMetric(page,'待批阅答卷',0);
    await metric(page,'待批阅答卷').getByText('暂无待批阅答卷',{exact:true}).waitFor();
    await checkMetric(page,'待批复订正',0);
    await checkQuestionMetric(page,'待批阅答卷',0);
    await checkQuestionMetric(page,'待批复订正',0);
    await monitor(page).getByRole('alert').waitFor({state:'hidden'});
  } finally {
    await page.unroute(worklistEndpoint);
  }
  const recovered = await refreshDashboard(page);
  await checkMetric(page,'待批阅答卷',recovered.to_review_total);
  await checkMetric(page,'待批复订正',recovered.to_confirm_total);
  await checkQuestionMetric(page,'待批阅答卷',recovered.to_review_question_total);
  await checkQuestionMetric(page,'待批复订正',recovered.to_confirm_question_total);
}

async function checkWidths(page) {
  for (const width of [320,768,1280]) {
    await page.setViewportSize({width,height:950});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,`${width}px layout must fit its viewport`);
  }
}

function mistakeTabs(page) {
  return page.getByRole('tablist',{name:'订正状态',exact:true});
}

function mistakeTab(page,name) {
  return mistakeTabs(page).getByRole('tab',{name,exact:true});
}

const mistakeCategories = {
  all:'全部错题',
  pending:'待首次订正',
  submitted:'待老师批复',
  returned_once:'首次退回',
  returned_again:'再次退回',
  confirmed:'订正通过',
};

async function checkMistakeCounts(counts,locator,selector) {
  for (const [state,name] of Object.entries(mistakeCategories)) {
    assert.ok(Number.isInteger(counts[state])&&counts[state]>=0);
    await locator(name).locator(selector)
      .filter({hasText:new RegExp('^\\s*'+counts[state]+'\\s*题?\\s*$')}).waitFor();
  }
}

async function selectMistakeTab(page,name) {
  const tab = mistakeTab(page,name);
  await tab.click();
  assert.equal(await tab.getAttribute('aria-selected'),'true');
  await page.getByRole('tabpanel',{name,exact:true}).waitFor();
}

function commentField(page) {
  return page.getByRole('textbox',{name:/^第 1 题评语/});
}

async function waitForGeneratedComment(page) {
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('textarea'))
    .some(field=>field.value.includes('再做一次验算')));
}

export async function checkAssignmentBrowser(browser, base, dir) {
  const teacher = await signedIn(browser,base,'teacher_a');
  const student = await signedIn(browser,base,'student_a');
  const title = '方程订正演示';
  const screenshots = ['assignment-published.png','assignment-review.png','mistake-book.png','correction-hint.png','correction-return.png'];
  const commentScreenshots = ['assignment-comment-draft.png','assignment-comment-published.png'];
  const regradeScreenshot = 'correction-auto-pass.png';
  try {
    await checkDashboardRecovery(teacher);
    await checkWidths(teacher);
    assert.equal(await navigation(teacher).getByRole('button',{name:'工作台',exact:true}).getAttribute('aria-current'),'page');
    assert.equal(await metric(teacher,'未提交作业').count(),0);
    await press(teacher,'班级作业');
    await press(teacher,'新建作业');
    // The Docker grader uses an ordinary HTTP hostname, unlike browser localhost.
    if (new URL(base).hostname==='web') assert.equal(await teacher.evaluate(()=>window.isSecureContext),false);
    await teacher.getByLabel('作业名称',{exact:true}).fill(title);
    const browserTime = await teacher.evaluate(()=>{
      const date = new Date(Date.now()+1800_000);
      date.setMinutes(date.getMinutes()-date.getTimezoneOffset());
      return date.toISOString().slice(0,16);
    });
    await teacher.getByLabel('截止时间（本机时间）',{exact:true}).fill(browserTime);
    await teacher.getByLabel('第 1 题题干',{exact:true}).fill('解方程 2(x+3)=10。');
    await teacher.getByLabel('第 1 题评分点',{exact:true}).fill('去括号时将括号内的每一项都乘以 2。');
    await press(teacher,'保存草稿');
    await teacher.getByText('草稿已保存',{exact:true}).waitFor();
    await press(teacher,'发布作业');
    await teacher.getByText('作业已发布',{exact:true}).waitFor();
    await teacher.screenshot({path:dir+'/'+screenshots[0],fullPage:true});
    const [beforeSubmit,mistakesResponse] = await Promise.all([
      refreshDashboard(student),
      student.waitForResponse(response=>new URL(response.url()).pathname==='/api/mistakes'),
    ]);
    const mistakes = await mistakesResponse.json();
    assert.equal(mistakes.code,'OK');
    await checkMetric(student,'未提交作业',beforeSubmit.to_submit_total);
    await checkQuestionMetric(student,'未提交作业',beforeSubmit.to_submit_question_total);
    await checkMetric(student,'待订正错题',mistakes.data.pending);
    await checkMistakeCounts(mistakes.data.counts,
      name=>metric(student,'待订正错题').getByRole('button',{name,exact:true}),'.monitor-status-count');
    assert.equal(beforeSubmit.to_submit.find(item=>item.title===title)?.question_count,1);
    await checkQuestionRow(student,'未提交作业',title,/还有 1 题未提交/);
    await checkWidths(student);
    assert.equal(await metric(student,'待批阅答卷').count(),0);
    assert.equal(await metric(student,'待批复订正').count(),0);
    await metric(student,'未提交作业').getByRole('button',{name:'去完成「'+title+'」',exact:true}).click();
    await student.getByLabel('第 1 题答案',{exact:true}).fill('2x+3=10');
    await press(student,'提交作业');
    await student.getByText('等待教师批阅',{exact:true}).waitFor();
    const afterSubmit = await readDashboard(student,()=>press(student,'返回工作台'));
    assert.equal(afterSubmit.to_submit_total,beforeSubmit.to_submit_total-1);
    assert.equal(afterSubmit.to_submit_question_total,beforeSubmit.to_submit_question_total-1);
    await checkMetric(student,'未提交作业',afterSubmit.to_submit_total);
    await checkQuestionMetric(student,'未提交作业',afterSubmit.to_submit_question_total);
    assert.equal(await metric(student,'未提交作业').getByRole('button',{name:'去完成「'+title+'」',exact:true}).count(),0);
    const teacherSubmitted = await openDashboard(teacher);
    await checkMetric(teacher,'待批阅答卷',teacherSubmitted.to_review_total);
    await checkQuestionMetric(teacher,'待批阅答卷',teacherSubmitted.to_review_question_total);
    assert.equal(teacherSubmitted.to_review.find(item=>item.title===title&&item.student==='student_a')?.question_count,1);
    await checkQuestionRow(teacher,'待批阅答卷',title,/1 题待批阅/);
    await metric(teacher,'待批阅答卷').getByRole('button',{name:'批阅 student_a 的「'+title+'」',exact:true}).click();
    await press(teacher,'生成本卷评语');
    await waitForGeneratedComment(teacher);
    await teacher.getByLabel('第 1 题分数',{exact:true}).fill('50');
    const pendingComment = '括号中的第二项也需要乘以 2。';
    await commentField(teacher).fill(pendingComment);
    assert.equal(await student.getByRole('button',{name:'生成本卷评语',exact:true}).count(),0);
    assert.equal(await student.getByText(pendingComment).count(),0);
    await teacher.screenshot({path:dir+'/'+commentScreenshots[0],fullPage:true});
    await teacher.getByLabel('第 1 题需订正',{exact:true}).check();
    await teacher.getByLabel('第 1 题错因',{exact:true}).fill('去括号漏乘');
    await teacher.getByText('关联本班讲义（可选）',{exact:true}).click();
    await teacher.getByLabel('讲义关键词',{exact:true}).fill('分配律');
    await press(teacher,'检索讲义');
    await teacher.locator('.feedback-source').filter({hasText:'分配律：括号内每一项'}).getByRole('button',{name:'选用此片段',exact:true}).click();
    await press(teacher,'发布批阅反馈');
    await teacher.getByText('反馈已发布',{exact:true}).waitFor();
    await teacher.screenshot({path:dir+'/'+screenshots[1],fullPage:true});

    await press(teacher,'生成本卷评语');
    await waitForGeneratedComment(teacher);
    const publishedComment = '再核对括号里每一项是否都乘了 2，并用代入法验算。';
    await commentField(teacher).fill(publishedComment);
    await teacher.route('**/comment-draft',route=>route.fulfill({
      status:503,json:{code:'DEPENDENCY_UNAVAILABLE',error:{message:'模型暂不可用'}},
    }));
    await press(teacher,'生成本卷评语');
    await teacher.getByRole('alert').filter({hasText:'生成评语失败'}).waitFor();
    assert.equal(await commentField(teacher).inputValue(),publishedComment);
    await teacher.unroute('**/comment-draft');
    await press(teacher,'发布评语');
    await teacher.getByText('评语已发布',{exact:true}).waitFor();
    await teacher.getByRole('heading',{name:'第 1 题 · 50 / 100',exact:true}).waitFor();
    await teacher.screenshot({path:dir+'/'+commentScreenshots[1],fullPage:true});

    await student.getByRole('button',{name:/^错题本/}).click();
    await selectMistakeTab(student,'待首次订正');
    const mistake = student.getByRole('article').filter({has:student.getByRole('heading',{name:title+' · 第 1 题',exact:true})});
    await mistake.getByText('待首次订正',{exact:true}).waitFor();
    await mistake.locator('p').filter({hasText:publishedComment}).waitFor();
    await mistake.getByRole('button',{name:'查看讲义引用',exact:true}).click();
    await mistake.getByText(/分配律：括号内每一项/).waitFor();
    await mistake.getByRole('button',{name:'给我一个订正提示',exact:true}).click();
    await mistake.getByText('订正提示（测试替身）',{exact:true}).waitFor();
    await mistake.getByText(/检查括号里的每一项/).waitFor();
    await mistake.getByText(/^依据：/).click();
    await student.screenshot({path:dir+'/'+screenshots[3],fullPage:true});
    await mistake.getByRole('button',{name:'去订正',exact:true}).click();
    await student.getByLabel('第 1 题订正',{exact:true}).fill('2x+6=10。');
    await press(student,'提交第 1 题订正');
    await student.getByText('订正已提交',{exact:true}).waitFor();
    const teacherCorrection = await openDashboard(teacher);
    await checkMetric(teacher,'待批复订正',teacherCorrection.to_confirm_total);
    await checkQuestionMetric(teacher,'待批复订正',teacherCorrection.to_confirm_question_total);
    assert.equal(teacherCorrection.to_confirm.find(item=>item.title===title&&item.correction_count===1)?.question_count,1);
    await checkQuestionRow(teacher,'待批复订正',title,/1 题待批复/);
    await metric(teacher,'待批复订正').getByRole('button',{name:'批复 student_a 的「'+title+'」',exact:true}).click();
    await teacher.locator('#feedback-1').waitFor();
    await teacher.waitForFunction(()=>document.activeElement?.id==='feedback-1');
    await teacher.getByText('退回第 1 题订正',{exact:true}).click();
    await teacher.getByLabel('第 1 题退回意见',{exact:true}).fill('等式已正确，请继续写出 x 的值。');
    await press(teacher,'提交第 1 题退回');
    await teacher.getByText('订正已退回',{exact:true}).waitFor();
    await student.getByRole('button',{name:/^错题本/}).click();
    await selectMistakeTab(student,'首次退回');
    await mistake.getByText('首次退回',{exact:true}).waitFor();
    await mistake.getByText('退回记录（1）',{exact:true}).click();
    await mistake.getByText('2x+6=10。',{exact:true}).waitFor();
    await mistake.screenshot({path:dir+'/'+screenshots[4]});
    await mistake.getByRole('button',{name:'去重新订正',exact:true}).click();
    await student.getByLabel('第 1 题订正',{exact:true}).fill('2x+6=10，所以 x=2。');
    await press(student,'提交第 1 题订正');
    await student.getByText('订正已提交',{exact:true}).waitFor();
    await press(teacher,'返回作业列表');
    await press(teacher,'批复 student_a 的「'+title+'」');
    await press(teacher,'确认第 1 题订正');
    await teacher.getByText('已确认订正',{exact:true}).waitFor();
    await student.getByRole('button',{name:/^错题本/}).click();
    await selectMistakeTab(student,'订正通过');
    await mistake.getByText('订正通过',{exact:true}).waitFor();
    assert.equal(await mistake.getByText('2x+3=10',{exact:true}).count(),1);
    assert.equal(await mistake.getByText('2x+6=10，所以 x=2。',{exact:true}).count(),1);
    await student.screenshot({path:dir+'/'+screenshots[2],fullPage:true});
    const mathTitle = '两位数退位减法订正';
    await press(teacher,'返回作业列表');
    await press(teacher,'新建作业');
    await teacher.getByLabel('作业名称',{exact:true}).fill(mathTitle);
    await teacher.getByLabel('截止时间（本机时间）',{exact:true}).fill(browserTime);
    await teacher.getByLabel('第 1 题题干',{exact:true}).fill('计算 52 − 27，只填得数。');
    await teacher.getByLabel('第 1 题批改方式',{exact:true}).selectOption('math_exact');
    await teacher.getByLabel('第 1 题标准答案',{exact:true}).fill('25');
    await press(teacher,'保存草稿');
    await teacher.getByText('草稿已保存',{exact:true}).waitFor();
    await press(teacher,'发布作业');
    await teacher.getByText('作业已发布',{exact:true}).waitFor();
    await press(student,'班级作业');
    await press(student,'去完成「'+mathTitle+'」');
    await student.getByLabel('第 1 题答案',{exact:true}).fill('34');
    await press(student,'提交作业');
    await student.getByText('作业已提交，系统判分完成',{exact:true}).waitFor();
    await student.getByRole('button',{name:/^错题本/}).click();
    await selectMistakeTab(student,'待首次订正');
    const mathMistake = student.getByRole('article').filter({has:student.getByRole('heading',{name:mathTitle+' · 第 1 题',exact:true})});
    await mathMistake.getByRole('button',{name:'去订正',exact:true}).click();
    for (const [answer, expected] of [['35','首次退回'],['15','再次退回'],['25','订正通过']]) {
      await student.getByLabel('第 1 题订正',{exact:true}).fill(answer);
      await press(student,'提交第 1 题订正');
      await student.locator('#feedback-1').getByText(expected,{exact:true}).waitFor();
      if (expected==='订正通过') break;
      await press(student,'返回错题本');
      await selectMistakeTab(student,expected);
      await mathMistake.getByText(expected,{exact:true}).waitFor();
      assert.equal(await mistake.count(),0,'confirmed manual correction must not appear in a returned-state tab');
      await mathMistake.getByRole('button',{name:'去重新订正',exact:true}).click();
    }
    await student.getByRole('heading',{name:'第 1 题 · 0 / 100',exact:true}).waitFor();
    await press(student,'返回错题本');
    assert.equal(await mistakeTab(student,'再次退回').getAttribute('aria-selected'),'true');
    await mathMistake.waitFor({state:'hidden'});
    await mistakeTab(student,'再次退回').focus();
    await student.keyboard.press('ArrowRight');
    assert.equal(await mistakeTab(student,'订正通过').getAttribute('aria-selected'),'true');
    await mathMistake.getByText('订正通过',{exact:true}).waitFor();
    await mathMistake.getByText('退回记录（2）',{exact:true}).click();
    await student.screenshot({path:dir+'/'+regradeScreenshot,fullPage:true});
    await checkWidths(student);
    await mistakeTab(student,'订正通过').focus();
    await student.keyboard.press('Home');
    assert.equal(await mistakeTab(student,'全部错题').getAttribute('aria-selected'),'true');
    const selectedAssignment = await student.getByRole('tabpanel',{name:'全部错题',exact:true})
      .getByRole('combobox',{name:'按作业',exact:true}).selectOption({label:mathTitle});
    const reason = '答案';
    await student.getByLabel('错因关键词',{exact:true}).fill(reason);
    const filtered = status=>student.waitForResponse(response=>{
      const url = new URL(response.url());
      const p = url.searchParams;
      return url.pathname==='/api/mistakes' && p.get('status')===status &&
        p.get('offset')==='0' && p.get('assignment_id')===selectedAssignment[0] && p.get('reason')===reason;
    });
    const [filteredResponse] = await Promise.all([filtered(null),press(student,'筛选错题')]);
    const {code:filteredCode,data:filteredBook} = await filteredResponse.json();
    assert.equal(filteredCode,'OK');
    assert.equal(filteredBook.counts.all,1);
    assert.equal(filteredBook.counts.confirmed,1);
    await checkMistakeCounts(filteredBook.counts,name=>mistakeTab(student,name),'.mistake-tab-count');
    const [confirmedResponse] = await Promise.all([filtered('confirmed'),selectMistakeTab(student,'订正通过')]);
    assert.deepEqual((await confirmedResponse.json()).data.counts,filteredBook.counts);
    await checkMistakeCounts(filteredBook.counts,name=>mistakeTab(student,name),'.mistake-tab-count');
    await checkWidths(student);
    await openDashboard(student);
    await metric(student,'待订正错题').getByRole('group',{name:'按订正状态查看错题',exact:true})
      .getByRole('button',{name:'再次退回',exact:true}).click();
    assert.equal(await mistakeTab(student,'再次退回').getAttribute('aria-selected'),'true');
    await student.getByRole('tabpanel',{name:'再次退回',exact:true}).waitFor();
    return [...screenshots,...commentScreenshots,regradeScreenshot];
  } catch (err) {
    await Promise.allSettled([
      teacher.screenshot({path:dir+'/assignment-teacher-failure.png',fullPage:true}),
      student.screenshot({path:dir+'/assignment-student-failure.png',fullPage:true}),
    ]);
    throw err;
  } finally {
    await Promise.all([teacher.close(),student.close()]);
  }
}
