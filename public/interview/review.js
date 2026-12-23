const topics = {
  rule: {title: '적용 조문과 시행일', terms: /상법|시행|언제|시점|부칙|조건|대상|바뀌|바뀐|(?:2|이)\s*조\s*원|기준/u},
  prior: {title: '종근당 기존 공시', terms: /기존|종전|보고서|뭐라고|무엇이라고|제\s*27\s*조|원문|접수|하이라이트/u},
  draft: {title: '조건부 수정 초안', terms: /수정|초안|바꾸|고치|추가할|소집\s*공고|의결권\s*(?:행사\s*)?안내/u},
  pending: {title: '미확인 사항', terms: /미확인|실제|확정|청구|결산\s*자산|종근당(?:은|이|의)?[^?]{0,20}대상/u},
  peer: {title: '한세실업 공시와 가결 결과', terms: /한세실업|타사|가결|정관\s*변경안/u},
  registration: {title: '원문 확인과 DB 등록', terms: /등록|적재|색인|검색|\bdb\b|근거[^?]{0,12}찾|어떻게\s*찾/iu},
};

const otherTopics = /종근당\s*(?:홀딩스|바이오)|경보제약|자기주식|배당|품목\s*허가|전자\s*주총|감사위원|주가|실적/u;
const datedScope = /20\d{2}\s*(?:[-./]|년)\s*\d{1,2}\s*(?:[-./]|월)\s*\d{1,2}(?:\s*일)?\s*(?:기준|현재|까지|이전|이후)/u;

function caseTopics(question) {
  const text = question.normalize('NFKC').trim();
  if (otherTopics.test(text) || datedScope.test(text) ||
      [...text.matchAll(/\b\d{14}\b/g)].some(match => !['20260601000818', '20260305001871', '20260326003211'].includes(match[0]))) {
    return [];
  }
  if (/한세실업/u.test(text) && !/종근당|비교|대조|타사.+(?:수정|초안)/u.test(text)) return ['peer'];
  if (!/집중\s*투표/u.test(text)) return [];

  const selected = new Set(Object.keys(topics).filter(topic => topics[topic].terms.test(text)));
  if (/집중\s*투표/u.test(text) && !selected.size) {
    return ['rule', 'prior', 'draft', 'pending'];
  }
  if (selected.has('draft')) {
    selected.add('pending');
    if (/정관|종근당|소집\s*공고/u.test(text)) selected.add('prior');
  }
  return [...selected];
}

function renderAnswer(target, selected) {
  const sections = selected.map(topic => {
    const source = document.querySelector(`[data-review-answer="${topic}"]`);
    const section = document.createElement('section');
    const heading = document.createElement('h3');
    heading.textContent = topics[topic].title;
    section.append(heading, ...[...source.children].filter(node => node.tagName !== 'H2').map(node => node.cloneNode(true)));
    return section;
  });
  target.replaceChildren(...sections);
}

function addText(parent, tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
}

function addLinks(parent, sources) {
  if (!sources.length) return;
  const list = document.createElement('ul');
  list.className = 'sources';
  for (const {url, label} of sources) {
    const a = addText(list.appendChild(document.createElement('li')), 'a', label);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  parent.append(list);
}

function renderPublicAnswer(target, reply) {
  target.replaceChildren();
  addText(target, 'h3', reply.title);
  for (const row of reply.details) {
    const section = target.appendChild(document.createElement('section'));
    addText(section, 'h4', row.label);
    addText(section, 'p', row.text);
    addLinks(section, row.links);
  }
  addLinks(target, reply.sources);
}

if (typeof document !== 'undefined') {
  const form = document.querySelector('.question-form');
  const input = form.elements.question;
  const answer = document.getElementById('demo-answer');
  const progress = document.getElementById('question-progress');
  const status = document.getElementById('question-status');
  const stages = [...progress.querySelectorAll('li')];
  const scope = document.getElementById('question-scope');
  let worker;
  let current = 0;
  let lastStep = 0;

  function showStep(step, hint = '') {
    progress.hidden = false;
    stages.forEach((item, index) => {
      item.dataset.state = index < step ? 'complete' : index === step ? 'current' : '';
      if (index === step) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
    status.textContent = hint || stages[step]?.textContent || '검토 완료';
  }

  function showFailure() {
    progress.hidden = true;
    answer.removeAttribute('aria-busy');
    addText(answer, 'p', '공개 근거를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
  }

  function showCompleted() {
    stages.forEach((item, index) => {
      item.dataset.state = index <= lastStep ? 'complete' : 'skipped';
      item.removeAttribute('aria-current');
    });
    status.textContent = '검토 완료';
  }

  function getWorker() {
    if (worker) return worker;
    const engineUrl = new URL('./review-engine.js', import.meta.url);
    engineUrl.search = new URL(import.meta.url).search;
    const engine = new Worker(engineUrl, {type: 'module'});
    engine.addEventListener('message', ({data}) => {
      if (data.id !== current) return;
      if (data.failed) {
        showFailure();
        return;
      }
      if (typeof data.step === 'number') {
        lastStep = data.step;
        if (data.scope) scope.textContent = data.scope;
        showStep(data.step);
        return;
      }
      renderPublicAnswer(answer, data.answer);
      answer.removeAttribute('aria-busy');
      showCompleted();
    });
    engine.addEventListener('error', () => {
      if (worker !== engine) return;
      worker = undefined;
      engine.terminate();
      if (answer.hasAttribute('aria-busy')) showFailure();
    });
    worker = engine;
    return worker;
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const question = input.value.trim();
    if (!question) return;
    current += 1;
    scope.textContent = '';
    answer.replaceChildren();
    const selected = caseTopics(question);
    if (selected.length) {
      progress.hidden = true;
      answer.removeAttribute('aria-busy');
      renderAnswer(answer, selected);
      return;
    }
    answer.setAttribute('aria-busy', 'true');
    lastStep = 0;
    showStep(0);
    try {
      getWorker().postMessage({id: current, question});
    } catch {
      showFailure();
    }
  });
  for (const button of form.querySelectorAll('[data-demo-question]')) {
    button.addEventListener('click', () => {
      input.value = button.dataset.demoQuestion;
      form.requestSubmit();
    });
  }
  form.querySelector('fieldset').disabled = false;
}
