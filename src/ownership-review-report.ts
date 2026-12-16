import type {ChatDetail} from './disclosure-library';
import type {OwnershipCaseReview} from './ownership-review';
import {ownershipScenarioSummary} from './ownership-scenario-summary';

function writeDetails(details: ChatDetail[]) {
  return details.map(({label,text,source,alternative}) => {
    const lines = [`- **${label}** · ${text}`];
    for (const proof of [source, alternative]) {
      if (!proof) continue;
      lines.push(`  - 공식 근거 · [${proof.label}](<${proof.url}>)`);
      if (proof.xpath) lines.push(`  - 원문 위치 · \`${proof.xpath}\``);
      if (proof.sha256) lines.push(`  - 원문 SHA-256 · \`${proof.sha256}\``);
    }
    return lines.join('\n');
  }).join('\n');
}

export function ownershipReviewReport(review: OwnershipCaseReview, includeScenario = false) {
  const lines = [
    '# 종근당 주식 양수도 공시 검토표',
    '',
    `공개 근거 확인 기준일 ${review.asOf}`,
    '',
    '실무 검토용입니다. 실제 거래 의무와 제출 일정은 확인된 거래 조건 및 적용 규정으로 확정합니다.',
    '',
    '## 검토 범위와 미확인 조건',
    '',
    writeDetails([
      {label:'검토 대상', text:'종근당 보통주를 이주원에서 종근당홀딩스로 장외 양수도하는 경우입니다. 실제 거래와 예정일은 미확인입니다.'},
      ...review.scope.slice(1), review.missing,
    ]),
    '',
    '## 제출 주체·기한·적용 규정',
    '',
    writeDetails(review.procedures),
    '',
    '## 과거 공시 원문',
    '',
    writeDetails(review.publicFacts),
    '',
    '## 확인 후 채울 제출 문구',
    '',
    writeDetails(review.drafts),
  ];
  if (includeScenario && review.scenario) {
    const scenario = ownershipScenarioSummary(review.scenario);
    lines.push('', '## 가정값 검산과 서식 초안', '', writeDetails(scenario.overview),
      ...scenario.issues.map(issue => `- 입력 확인 · ${issue}`));
    for (const party of scenario.parties) {
      lines.push('', `### ${party.label}`, '', writeDetails([...party.checks, ...party.drafts]));
    }
    lines.push('', '### 회사 공시와 기한 계산 근거', '', writeDetails([...scenario.notes, ...scenario.companyDrafts]));
  }
  return lines.join('\n') + '\n';
}
