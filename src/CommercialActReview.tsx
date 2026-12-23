import { useEffect, useRef } from "react";
import "./commercial-act-review.css";

export default function CommercialActReview() {
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    let observer: ResizeObserver | undefined;
    const fitReview = () => {
      observer?.disconnect();
      const page = frame.contentDocument;
      const content = page?.querySelector("main");
      if (!page || !content) return;

      page.body.classList.add("inside-desk");
      const fitHeight = () => {
        const bottom = content.getBoundingClientRect().bottom + (page.defaultView?.scrollY ?? 0);
        frame.style.height = `${Math.ceil(bottom + 2)}px`;
      };
      observer = new ResizeObserver(fitHeight);
      observer.observe(content);
      fitHeight();
    };

    frame.addEventListener("load", fitReview);
    fitReview();
    return () => {
      frame.removeEventListener("load", fitReview);
      observer?.disconnect();
    };
  }, []);

  return <iframe ref={frameRef} className="commercial-act-frame" src="./interview/index.html"
    title="종근당 집중투표 검토와 상법 개정 5문항"/>;
}
