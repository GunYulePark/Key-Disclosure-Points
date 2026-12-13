import {EvidenceToggle} from "./EvidencePreview";
import gazette from "./kyongbo-coverage-gazette.json";
import {kyongboGazetteProduct,kyongboGazetteRule} from "./kyongbo-court-query.mjs";
import "./filing-revision-review.css";

export default function KyongboGazetteEvidence({asOf}: {asOf:string}) {
  if (asOf < gazette.publishedOn) return null;
  const rule = kyongboGazetteRule;
  const product = kyongboGazetteProduct;
  return <section className="revision-unavailable" aria-label="가스칸정 급여목록 삭제 고시">
    <h4>가스칸정 급여목록 삭제 고시</h4>
    <p>{rule.text}</p>
    <EvidenceToggle label={rule.label} preview={{title:rule.source.label,location:rule.source.xpath,
      note:{label:"원문 발췌",text:rule.source.excerpt},links:[{label:"부칙 제2조 원문 열기",url:rule.source.url},rule.alternative,
        {label:"건강보험심사평가원 2025-08-27 게시",url:gazette.article.hiraUrl}]}}/>
    {asOf >= gazette.attachment.publishedOn ? <>
      <p>{product.text}</p>
      <EvidenceToggle label={product.label} preview={{title:product.source.label,location:`${product.source.sheet}!${product.source.range}`,
        note:{label:"원문 발췌",text:product.source.excerpt},links:[{label:"공식 XLSX 열기",url:product.source.url},product.alternative]}}/>
    </> : <p>조회일까지 가스칸정의 별지 5 제품 행은 미확인입니다.</p>}
  </section>;
}
