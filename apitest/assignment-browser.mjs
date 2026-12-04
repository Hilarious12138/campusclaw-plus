import assert from 'node:assert/strict';

async function signedIn(browser, base, username) {
  const page = await browser.newPage({ viewport: {width: 1280, height: 950} });
  await page.goto(base);
  await page.getByLabel('账号',{exact:true}).fill(username);
  await page.getByLabel('密码',{exact:true}).fill(process.env['SEED_'+username.toUpperCase()+'_PASSWORD']);
  await page.getByRole('button',{name:'登录',exact:true}).click();
  await page.getByRole('button',{name:'班级作业',exact:true}).waitFor();
  return page;
}

function press(page,name) {
  return page.getByRole('button',{name,exact:true}).click();
}

export async function checkAssignmentBrowser(browser, base, dir) {
  const teacher = await signedIn(browser,base,'teacher_a');
  const student = await signedIn(browser,base,'student_a');
  const title = '方程订正演示';
  const detailButton = '查看作业「'+title+'」';
  const screenshots = ['assignment-published.png','assignment-review.png','mistake-book.png','correction-hint.png','correction-return.png'];
  try {
    await press(teacher,'班级作业');
    await press(teacher,'新建作业');
    // The Docker grader uses an ordinary HTTP hostname, unlike browser localhost.
    if (new URL(base).hostname==='web') assert.equal(await teacher.evaluate(()=>window.isSecureContext),false);
    await teacher.getByLabel('作业名称',{exact:true}).fill(title);
    const browserTime = await teacher.evaluate(()=>{
      const date = new Date(Date.now()+7200_000);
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
    await press(student,'班级作业');
    await press(student,detailButton);
    await student.getByLabel('第 1 题答案',{exact:true}).fill('2x+3=10');
    await press(student,'提交作业');
    await student.getByText('等待教师批阅',{exact:true}).waitFor();
    await press(teacher,'返回作业列表');
    await press(teacher,detailButton);
    await press(teacher,'查看 student_a 的提交');
    await teacher.getByLabel('第 1 题分数',{exact:true}).fill('50');
    await teacher.getByLabel('第 1 题评语',{exact:true}).fill('括号中的第二项也需要乘以 2。');
    await teacher.getByLabel('第 1 题需订正',{exact:true}).check();
    await teacher.getByLabel('第 1 题错因',{exact:true}).fill('去括号漏乘');
    await teacher.getByText('关联本班讲义（可选）',{exact:true}).click();
    await teacher.getByLabel('讲义关键词',{exact:true}).fill('分配律');
    await press(teacher,'检索讲义');
    await teacher.locator('.feedback-source').filter({hasText:'分配律：括号内每一项'}).getByRole('button',{name:'选用此片段',exact:true}).click();
    await press(teacher,'发布批阅反馈');
    await teacher.getByText('反馈已发布',{exact:true}).waitFor();
    await teacher.screenshot({path:dir+'/'+screenshots[1],fullPage:true});
    await student.getByRole('button',{name:/^错题本/}).click();
    const mistake = student.getByRole('article').filter({has:student.getByRole('heading',{name:title+' · 第 1 题',exact:true})});
    await mistake.getByText('待订正',{exact:true}).waitFor();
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
    await press(teacher,'返回提交列表');
    await press(teacher,'查看 student_a 的提交');
    await teacher.getByText('退回第 1 题订正',{exact:true}).click();
    await teacher.getByLabel('第 1 题退回意见',{exact:true}).fill('等式已正确，请继续写出 x 的值。');
    await press(teacher,'提交第 1 题退回');
    await teacher.getByText('订正已退回',{exact:true}).waitFor();
    await student.getByRole('button',{name:/^错题本/}).click();
    await mistake.getByText('需重新订正',{exact:true}).waitFor();
    await mistake.getByText('退回记录（1）',{exact:true}).click();
    await mistake.getByText('2x+6=10。',{exact:true}).waitFor();
    await mistake.screenshot({path:dir+'/'+screenshots[4]});
    await mistake.getByRole('button',{name:'去重新订正',exact:true}).click();
    await student.getByLabel('第 1 题订正',{exact:true}).fill('2x+6=10，所以 x=2。');
    await press(student,'提交第 1 题订正');
    await student.getByText('订正已提交',{exact:true}).waitFor();
    await press(teacher,'返回提交列表');
    await press(teacher,'查看 student_a 的提交');
    await press(teacher,'确认第 1 题订正');
    await teacher.getByText('已确认订正',{exact:true}).waitFor();
    await student.getByRole('button',{name:/^错题本/}).click();
    await mistake.getByText('已确认',{exact:true}).waitFor();
    assert.equal(await mistake.getByText('2x+3=10',{exact:true}).count(),1);
    assert.equal(await mistake.getByText('2x+6=10，所以 x=2。',{exact:true}).count(),1);
    await student.screenshot({path:dir+'/'+screenshots[2],fullPage:true});
    await student.setViewportSize({width:320,height:850});
    assert.equal(await student.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
    return screenshots;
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
