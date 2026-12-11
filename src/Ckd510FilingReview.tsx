import {useState} from "react";
import {ckd510FilingDecision, ckd510ReviewedThrough} from "./ckd510-filing-review";
import {EvidencePreviewScope, EvidenceToggle} from "./EvidencePreview";

export default function Ckd510FilingReview() {
  const [asOf, setAsOf] = useState(ckd510ReviewedThrough);
  const result = ckd510FilingDecision("최초 계약 총액과 실제 입금일 대조", ["ckd"], [], asOf, []);
  return <details className="change-compensation-check treasury-transition-review" id="rules-bio-ckd510"
    open={typeof window !== "undefined" && window.location.hash === "#rules-bio-ckd510" || undefined}>
    <summary>종근당 CKD-510 청구서·수취금액 대조</summary>
    <div className="change-review-fields">
      <label>CKD-510 공시 조회 기준일<input type="date" value={asOf} max={ckd510ReviewedThrough}
        onChange={event => setAsOf(event.target.value)}/></label>
    </div>
    <EvidencePreviewScope key={asOf}>
      <dl className="treasury-transition-rows">{result.details.map(({label, text, source, alternative}) => <div key={label}>
        <dt>{label}</dt><dd>{text}
          {source && <div className="change-conflict-links">
            {[source, alternative].map(proof => proof && <EvidenceToggle key={proof.url} label={proof.label}
              preview={{title: proof.label, location: "DART 공시 원문", verifiedDartRow: true,
                note: {label: "원문 발췌", text: proof.excerpt ?? ""}, links: [{label: "DART 원문 열기", url: proof.url}]}}/>)}
          </div>}
        </dd>
      </div>)}</dl>
    </EvidencePreviewScope>
  </details>;
}
